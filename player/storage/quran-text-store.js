// storage/quran-text-store.js
(function (root) {
  const SCRIPT_DIR = (function () {
    if (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) {
      return document.currentScript.src.replace(/[^/]+$/, '');
    }
    return 'storage/';
  })();

  class QuranTextStore {
    constructor({ workerPath = null } = {}) {
      this.workerPath = workerPath || new URL('text-import.worker.js', new URL(SCRIPT_DIR, window.location.href)).href;
      this._dbPromise = null;
    }

    async _getDB() {
      if (!this._dbPromise) {
        this._dbPromise = root.QuranDB.openQuranDB().then((db) => {
          db.onversionchange = () => { db.close(); this._dbPromise = null; };
          db.onclose = () => { this._dbPromise = null; };
          return db;
        }).catch((err) => {
          this._dbPromise = null;
          throw err;
        });
      }
      return this._dbPromise;
    }

    async importQuranText(source, { name = 'Quran Arabic', clearFirst = false, format = 'auto', onProgress } = {}) {
      const buffer = await this._toArrayBuffer(source);
      return this._runWorker('IMPORT_QURAN_TEXT', { name, language: 'ar', direction: 'rtl', clearFirst, format, buffer }, onProgress);
    }

    async resetQuranTextFromUrl(bundledUrl, onProgress) {
      const resp = await fetch(bundledUrl);
      if (!resp.ok) throw new Error(`Failed to load bundled Quran asset (${resp.status})`);
      const buffer = await resp.arrayBuffer();
      return this.importQuranText(buffer, { name: 'Bundled Quran.json', clearFirst: true, format: 'json', onProgress });
    }

    async importTranslation(source, meta, onProgress) {
      if (!meta || !meta.translationId) throw new Error('meta.translationId is required.');
      const buffer = await this._toArrayBuffer(source);
      return this._runWorker(
        'IMPORT_TRANSLATION',
        {
          translationId: meta.translationId,
          name: meta.name || meta.translationId,
          language: meta.language || 'en',
          translator: meta.translator || '',
          direction: meta.direction,
          format: meta.format || 'auto',
          buffer
        },
        onProgress
      );
    }

    async getQuranTextStatus() {
      const db = await this._getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['manifests'], 'readonly');
        const req = tx.objectStore('manifests').get('quran_text:primary');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    }

    async getAyahBundle(surah, ayah, { translationIds = null, tafsirIds = null } = {}) {
      const s = Number(surah);
      const a = Number(ayah);
      const db = await this._getDB();

      return new Promise((resolve, reject) => {
        const tx = db.transaction(['quran_text', 'translations', 'tafsir_entries'], 'readonly');
        const quranReq = tx.objectStore('quran_text').get([s, a]);
        const transReq = tx.objectStore('translations').index('by_ayah').getAll([s, a]);
        const tafsirReq = tx.objectStore('tafsir_entries').index('by_ayah').getAll([s, a]);

        let quran = null, translations = [], tafseers = [];
        quranReq.onsuccess = () => { quran = quranReq.result || null; };
        transReq.onsuccess = () => {
          const all = transReq.result || [];
          translations = Array.isArray(translationIds) ? all.filter((x) => translationIds.includes(x.translationId)) : all;
        };
        tafsirReq.onsuccess = () => {
          const all = tafsirReq.result || [];
          tafseers = Array.isArray(tafsirIds) ? all.filter((x) => tafsirIds.includes(x.tafsirId)) : all;
        };

        tx.oncomplete = () => resolve({ surah: s, ayah: a, quran, translations, tafseers });
        tx.onerror = () => reject(tx.error);
      });
    }

    async getSurahBundle(surah, translationIds = []) {
      const s = Number(surah);
      const db = await this._getDB();

      return new Promise((resolve, reject) => {
        const tx = db.transaction(['quran_text', 'translations'], 'readonly');
        const quranReq = tx.objectStore('quran_text').index('by_surah').getAll(s);
        const transStore = tx.objectStore('translations');

        let quranRows = [];
        const transById = new Map();
        quranReq.onsuccess = () => { quranRows = (quranReq.result || []).sort((x, y) => x.ayah - y.ayah); };

        for (const tid of translationIds) {
          const req = transStore.getAll(IDBKeyRange.bound([tid, s, 0], [tid, s, Number.MAX_SAFE_INTEGER]));
          req.onsuccess = () => {
            const map = new Map();
            for (const row of req.result || []) map.set(row.ayah, row.text);
            transById.set(tid, map);
          };
        }

        tx.oncomplete = () => {
          resolve(quranRows.map((row) => {
            const translations = {};
            for (const tid of translationIds) {
              const map = transById.get(tid);
              if (map && map.has(row.ayah)) translations[tid] = map.get(row.ayah);
            }
            return Object.assign({}, row, { translations });
          }));
        };
        tx.onerror = () => reject(tx.error);
      });
    }

    async listInstalledTranslations() {
      const db = await this._getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['manifests'], 'readonly');
        const req = tx.objectStore('manifests').index('by_status').getAll('complete');
        req.onsuccess = () => resolve((req.result || []).filter((r) => r.kind === 'translation'));
        req.onerror = () => reject(req.error);
      });
    }

    async deleteTranslation(translationId) {
      const db = await this._getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['translations', 'manifests'], 'readwrite');
        const req = tx.objectStore('translations').index('by_translation').openCursor(IDBKeyRange.only(translationId));
        req.onsuccess = (e) => {
          const c = e.target.result;
          if (!c) return;
          c.delete();
          c.continue();
        };
        tx.objectStore('manifests').delete(`translation:${translationId}`);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    async _toArrayBuffer(source) {
      if (source instanceof ArrayBuffer) return source;
      if (source && typeof source.arrayBuffer === 'function') return source.arrayBuffer();
      if (typeof source === 'string') return new TextEncoder().encode(source).buffer;
      throw new Error('Unsupported input; pass File, Blob, ArrayBuffer, or string.');
    }

    _runWorker(type, payload, onProgress) {
      return new Promise((resolve, reject) => {
        const worker = new Worker(this.workerPath);
        worker.onmessage = (event) => {
          const msg = event.data;
          if (msg.type === 'progress' && onProgress) onProgress(msg);
          else if (msg.type === 'complete') { worker.terminate(); resolve(msg); }
          else if (msg.type === 'error') { worker.terminate(); reject(new Error(msg.message)); }
        };
        worker.onerror = (err) => { worker.terminate(); reject(err); };
        worker.postMessage({ type, payload }, [payload.buffer]);
      });
    }
  }

  root.QuranTextStore = QuranTextStore;
})(typeof self !== 'undefined' ? self : window);