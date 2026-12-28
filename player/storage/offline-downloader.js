// storage/offline-downloader.js
(function (root) {
  const ZIP_BATCH_SIZE = 30;
  const DEFAULT_CONCURRENCY = 3;
  const MP3_PATTERN = /(?:^|\/)(\d{3})(\d{3})\.mp3$/i;

  class QuranOfflineDownloader {
    constructor() {
      this._activeJobs = new Map();
    }

    async downloadSurah(
      reciterId,
      surah,
      ayahCount,
      baseUrl,
      { concurrency = DEFAULT_CONCURRENCY, includeFallback = true, onProgress } = {}
    ) {
      const s = Number(surah);
      const total = Number(ayahCount);
      const cleanBase = baseUrl.replace(/\/+$/, '');
      const manifestId = `audio:${reciterId}:surah:${s}`;

      if (this._activeJobs.has(manifestId)) {
        throw new Error(`Download already running for ${manifestId}`);
      }

      const controller = new AbortController();
      this._activeJobs.set(manifestId, controller);
      const db = await root.QuranDB.openQuranDB();

      try {
        const alreadyPinned = await this._reconcileSurahCache(db, reciterId, s);
        const pendingAyahs = [];
        for (let a = 1; a <= total; a++) {
          if (!alreadyPinned.has(a)) pendingAyahs.push(a);
        }

        let completed = alreadyPinned.size;
        const missingAyahs = [];

        const baseManifest = {
          id: manifestId,
          kind: 'audio_surah',
          reciterId,
          surah: s,
          baseUrl: cleanBase,
          totalCount: total
        };

        await this._putManifest(db, Object.assign({}, baseManifest, {
          status: 'in_progress',
          completedCount: completed,
          missingAyahs,
          updatedAt: Date.now()
        }));

        this._emitProgress(onProgress, { manifestId, completed, total, currentAyah: null });

        if (pendingAyahs.length === 0) {
          return this._finalizeManifest(db, manifestId, Object.assign({}, baseManifest, {
            completedCount: total,
            missingAyahs: []
          }));
        }

        let cursor = 0;
        let fallbackFetched = false;
        const workerCount = Math.min(concurrency, pendingAyahs.length);

        const runWorker = async () => {
          while (cursor < pendingAyahs.length) {
            if (controller.signal.aborted) return;
            const ayah = pendingAyahs[cursor++];
            const fileName = `${String(s).padStart(3, '0')}${String(ayah).padStart(3, '0')}.mp3`;
            const resp = await fetch(`${cleanBase}/${fileName}`, { signal: controller.signal });

            if (resp.status === 404) {
              missingAyahs.push(ayah);
              if (includeFallback && !fallbackFetched) {
                fallbackFetched = true;
                await this._ensurePinnedFallback(db, reciterId, `${cleanBase}/000000.mp3`, controller.signal);
              }
              completed++;
            } else if (!resp.ok) {
              throw new Error(`HTTP ${resp.status} downloading ${fileName}`);
            } else {
              const blob = await resp.blob();
              await this._putAudioBatch(db, [{
                reciterId, surah: s, ayah, blob,
                byteSize: blob.size, lastAccessed: Date.now(), pinned: true
              }]);
              completed++;
            }

            if (completed % 5 === 0 || completed === total) {
              await this._putManifest(db, Object.assign({}, baseManifest, {
                status: 'in_progress',
                completedCount: completed,
                missingAyahs,
                updatedAt: Date.now()
              }));
            }

            this._emitProgress(onProgress, { manifestId, completed, total, currentAyah: ayah });
          }
        };

        await Promise.all(Array.from({ length: workerCount }, runWorker));

        if (controller.signal.aborted) {
          const pausedRec = Object.assign({}, baseManifest, {
            status: 'paused',
            completedCount: completed,
            missingAyahs,
            updatedAt: Date.now()
          });
          await this._putManifest(db, pausedRec);
          return pausedRec;
        }

        return this._finalizeManifest(db, manifestId, Object.assign({}, baseManifest, {
          completedCount: completed,
          missingAyahs
        }));
      } catch (err) {
        const isAbort = err && err.name === 'AbortError';
        await this._putManifest(db, {
          id: manifestId,
          kind: 'audio_surah',
          reciterId,
          surah: s,
          baseUrl: cleanBase,
          totalCount: total,
          status: isAbort ? 'paused' : 'error',
          errorMessage: isAbort ? undefined : (err.message || String(err)),
          updatedAt: Date.now()
        }).catch(() => {});

        if (isAbort) return { manifestId, status: 'paused' };
        throw err;
      } finally {
        this._activeJobs.delete(manifestId);
        db.close();
      }
    }

    async importAudioZip(reciterId, fileOrBuffer, { sourceName = 'archive.zip', onProgress } = {}) {
      const manifestId = `audio:${reciterId}:zip:${sourceName}`;
      if (this._activeJobs.has(manifestId)) {
        throw new Error(`ZIP import already running for ${manifestId}`);
      }

      const controller = new AbortController();
      this._activeJobs.set(manifestId, controller);
      const db = await root.QuranDB.openQuranDB();

      try {
        const buffer = fileOrBuffer instanceof ArrayBuffer
          ? fileOrBuffer
          : await fileOrBuffer.arrayBuffer();

        const zipEntries = this._parseZipEntries(buffer).filter((entry) => {
          const match = entry.name.match(MP3_PATTERN);
          if (!match) return false;
          entry.surah = Number(match[1]);
          entry.ayah = Number(match[2]);
          return (entry.surah >= 1 && entry.surah <= 114 && entry.ayah >= 1) ||
                 (entry.surah === 0 && entry.ayah === 0);
        });

        if (zipEntries.length === 0) {
          throw new Error('No SSSAAA.mp3 audio files found inside ZIP archive.');
        }

        const total = zipEntries.length;
        await this._putManifest(db, {
          id: manifestId, kind: 'audio_zip', reciterId, sourceName,
          status: 'in_progress', completedCount: 0, totalCount: total, updatedAt: Date.now()
        });

        let processed = 0, importedCount = 0, skippedCount = 0;
        let batch = [];
        const bytes = new Uint8Array(buffer);

        for (const entry of zipEntries) {
          if (controller.signal.aborted) break;

          if (await this._isPinned(db, reciterId, entry.surah, entry.ayah)) {
            skippedCount++;
            processed++;
          } else {
            const blob = await this._extractZipEntryBlob(bytes, entry);
            batch.push({
              reciterId, surah: entry.surah, ayah: entry.ayah, blob,
              byteSize: blob.size, lastAccessed: Date.now(), pinned: true
            });
            importedCount++;
            processed++;
          }

          if (batch.length >= ZIP_BATCH_SIZE) {
            await this._putAudioBatch(db, batch);
            batch = [];
            await this._putManifest(db, {
              id: manifestId, kind: 'audio_zip', reciterId, sourceName,
              status: 'in_progress', completedCount: processed, totalCount: total, updatedAt: Date.now()
            });
            this._emitProgress(onProgress, {
              manifestId, completed: processed, total, currentAyah: `${entry.surah}:${entry.ayah}`
            });
          }
        }

        if (batch.length > 0) await this._putAudioBatch(db, batch);

        if (controller.signal.aborted) {
          await this._putManifest(db, {
            id: manifestId, kind: 'audio_zip', reciterId, sourceName,
            status: 'paused', completedCount: processed, totalCount: total, updatedAt: Date.now()
          });
          return { manifestId, status: 'paused', importedCount, skippedCount, totalCount: total };
        }

        this._emitProgress(onProgress, { manifestId, completed: total, total, currentAyah: null });

        return this._finalizeManifest(db, manifestId, {
          kind: 'audio_zip', reciterId, sourceName,
          completedCount: total, totalCount: total, importedCount, skippedCount
        });
      } catch (err) {
        await this._putManifest(db, {
          id: manifestId, kind: 'audio_zip', reciterId, sourceName,
          status: 'error', errorMessage: err.message || String(err), updatedAt: Date.now()
        }).catch(() => {});
        throw err;
      } finally {
        this._activeJobs.delete(manifestId);
        db.close();
      }
    }

    cancel(manifestId) {
      const controller = this._activeJobs.get(manifestId);
      if (controller) controller.abort();
    }

    async deleteOfflineSurah(reciterId, surah) {
      const s = Number(surah);
      const manifestId = `audio:${reciterId}:surah:${s}`;
      const db = await root.QuranDB.openQuranDB();
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction(['audio_cache', 'manifests'], 'readwrite');
          const req = tx.objectStore('audio_cache').index('by_reciter_surah').openCursor(IDBKeyRange.only([reciterId, s]));
          req.onsuccess = (e) => {
            const c = e.target.result;
            if (!c) return;
            c.delete();
            c.continue();
          };
          tx.objectStore('manifests').delete(manifestId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    }

    async deleteManifest(manifestId) {
      const db = await root.QuranDB.openQuranDB();
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction(['manifests'], 'readwrite');
          tx.objectStore('manifests').delete(manifestId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    }

    async listAudioManifests() {
      const db = await root.QuranDB.openQuranDB();
      try {
        const all = await new Promise((resolve, reject) => {
          const tx = db.transaction(['manifests'], 'readonly');
          const req = tx.objectStore('manifests').getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
        return all.filter((r) => r.kind === 'audio_surah' || r.kind === 'audio_zip');
      } finally {
        db.close();
      }
    }

    async getIncompleteDownloads() {
      const all = await this.listAudioManifests();
      return all.filter((r) => r.status === 'in_progress' || r.status === 'paused' || r.status === 'error');
    }

    _parseZipEntries(buffer) {
      const view = new DataView(buffer);
      const len = view.byteLength;
      if (len < 22) throw new Error('File is too small to be a valid ZIP archive.');

      const minOffset = Math.max(0, len - 65557);
      let eocdOffset = -1;
      for (let i = len - 22; i >= minOffset; i--) {
        if (view.getUint32(i, true) === 0x06054b50) { eocdOffset = i; break; }
      }
      if (eocdOffset === -1) throw new Error('Invalid ZIP: EOCD record not found.');

      const entryCount = view.getUint16(eocdOffset + 10, true);
      const cdOffset = view.getUint32(eocdOffset + 16, true);
      const decoder = new TextDecoder('utf-8');
      const bytes = new Uint8Array(buffer);
      const entries = [];
      let ptr = cdOffset;

      for (let i = 0; i < entryCount; i++) {
        if (view.getUint32(ptr, true) !== 0x02014b50) throw new Error('Corrupt ZIP Central Directory header.');
        const method = view.getUint16(ptr + 10, true);
        const compSize = view.getUint32(ptr + 20, true);
        const uncompSize = view.getUint32(ptr + 24, true);
        const nameLen = view.getUint16(ptr + 28, true);
        const extraLen = view.getUint16(ptr + 30, true);
        const commentLen = view.getUint16(ptr + 32, true);
        const localHeaderOffset = view.getUint32(ptr + 42, true);
        const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
        ptr += 46 + nameLen + extraLen + commentLen;
        if (!name.endsWith('/') && compSize > 0) {
          entries.push({ name, method, compSize, uncompSize, localHeaderOffset });
        }
      }
      return entries;
    }

    async _extractZipEntryBlob(bytes, entry) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const lh = entry.localHeaderOffset;
      if (view.getUint32(lh, true) !== 0x04034b50) throw new Error(`Corrupt local header for ${entry.name}`);
      const nameLen = view.getUint16(lh + 26, true);
      const extraLen = view.getUint16(lh + 28, true);
      const dataStart = lh + 30 + nameLen + extraLen;
      const slice = bytes.subarray(dataStart, dataStart + entry.compSize);

      if (entry.method === 0) return new Blob([slice], { type: 'audio/mpeg' });
      if (entry.method === 8) {
        if (typeof DecompressionStream !== 'function') {
          throw new Error('This WebView lacks DecompressionStream; repackage MP3 ZIP using Store mode.');
        }
        const stream = new Blob([slice]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const buf = await new Response(stream).arrayBuffer();
        return new Blob([buf], { type: 'audio/mpeg' });
      }
      throw new Error(`Unsupported ZIP compression method ${entry.method} for ${entry.name}`);
    }

    async _reconcileSurahCache(db, reciterId, surah) {
      return new Promise((resolve, reject) => {
        const pinnedSet = new Set();
        const tx = db.transaction(['audio_cache'], 'readwrite');
        const req = tx.objectStore('audio_cache').index('by_reciter_surah').openCursor(IDBKeyRange.only([reciterId, surah]));
        req.onsuccess = (e) => {
          const c = e.target.result;
          if (!c) return;
          const rec = c.value;
          if (!rec.pinned) { rec.pinned = true; rec.lastAccessed = Date.now(); c.update(rec); }
          pinnedSet.add(rec.ayah);
          c.continue();
        };
        tx.oncomplete = () => resolve(pinnedSet);
        tx.onerror = () => reject(tx.error);
      });
    }

    async _isPinned(db, reciterId, surah, ayah) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['audio_cache'], 'readonly');
        const req = tx.objectStore('audio_cache').get([reciterId, surah, ayah]);
        req.onsuccess = () => resolve(Boolean(req.result && req.result.pinned));
        req.onerror = () => reject(req.error);
      });
    }

    async _ensurePinnedFallback(db, reciterId, fallbackUrl, signal) {
      if (await this._isPinned(db, reciterId, 0, 0)) return;
      try {
        const resp = await fetch(fallbackUrl, { signal });
        if (!resp.ok) return;
        const blob = await resp.blob();
        await this._putAudioBatch(db, [{
          reciterId, surah: 0, ayah: 0, blob, byteSize: blob.size, lastAccessed: Date.now(), pinned: true
        }]);
      } catch (_) {}
    }

    async _putAudioBatch(db, records) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['audio_cache'], 'readwrite');
        const store = tx.objectStore('audio_cache');
        for (const rec of records) store.put(rec);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Audio batch write aborted.'));
      });
    }

    async _putManifest(db, record) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['manifests'], 'readwrite');
        tx.objectStore('manifests').put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    async _finalizeManifest(db, manifestId, fields) {
      const rec = Object.assign({ id: manifestId, status: 'complete', updatedAt: Date.now() }, fields);
      await this._putManifest(db, rec);
      return rec;
    }

    _emitProgress(cb, info) {
      if (typeof cb !== 'function') return;
      const percent = info.total > 0 ? Math.round((info.completed / info.total) * 100) : 100;
      cb(Object.assign({ percent }, info));
    }
  }

  root.QuranOfflineDownloader = QuranOfflineDownloader;
})(typeof self !== 'undefined' ? self : window);