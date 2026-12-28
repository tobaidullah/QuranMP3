// storage/audio-cache.js
(function (root) {
  const DEFAULTS = {
    maxCacheBytes: 150 * 1024 * 1024,
    evictTargetRatio: 0.8,
    minFreeQuotaBytes: 50 * 1024 * 1024,
    prefetchConcurrency: 2
  };

  function makeKeyString(reciterId, surah, ayah) {
    return `${reciterId}:${surah}:${ayah}`;
  }

  class QuranAudioCache {
    constructor(options = {}) {
      this.config = Object.assign({}, DEFAULTS, options);
      this._dbPromise = null;
      this._inFlight = new Map();
      this._activeKeyStr = null;
      this._evictionPromise = null;
      this._activeObjectUrls = new Set();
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

    async getAudio(reciterId, surah, ayah, { url, fallbackUrl = null, pinned = false } = {}) {
      const s = Number(surah);
      const a = Number(ayah);
      const keyStr = makeKeyString(reciterId, s, a);
      this._activeKeyStr = keyStr;

      const cached = await this._getRecord(reciterId, s, a);
      if (cached && cached.blob) {
        this._touchLastAccessed(reciterId, s, a).catch(() => {});
        return this._wrapResult(cached.blob, true, false);
      }

      if (!url) {
        throw new Error(`Audio [${keyStr}] is not cached and no stream URL was provided.`);
      }

      const fetched = await this._fetchAndStore(reciterId, s, a, url, {
        fallbackUrl,
        pinned,
        isForeground: true
      });
      return this._wrapResult(fetched.blob, fetched.fromCache, fetched.isFallback);
    }

    async prefetchWindow(reciterId, items = []) {
      const normalized = items.map((item) => ({
        surah: Number(item.surah),
        ayah: Number(item.ayah),
        url: item.url,
        fallbackUrl: item.fallbackUrl || null,
        keyStr: makeKeyString(reciterId, Number(item.surah), Number(item.ayah))
      }));

      const wantedKeys = new Set(normalized.map((item) => item.keyStr));

      for (const [keyStr, job] of this._inFlight.entries()) {
        if (!job.isForeground && !wantedKeys.has(keyStr)) {
          job.controller.abort();
          this._inFlight.delete(keyStr);
        }
      }

      const missing = [];
      for (const item of normalized) {
        if (!item.url) continue;
        if (!(await this.hasAudio(reciterId, item.surah, item.ayah))) missing.push(item);
      }
      if (missing.length === 0) return;

      let cursor = 0;
      const workerCount = Math.min(this.config.prefetchConcurrency, missing.length);
      const runWorker = async () => {
        while (cursor < missing.length) {
          const item = missing[cursor++];
          try {
            await this._fetchAndStore(reciterId, item.surah, item.ayah, item.url, {
              fallbackUrl: item.fallbackUrl,
              pinned: false,
              isForeground: false
            });
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
      };

      await Promise.all(Array.from({ length: workerCount }, runWorker));
    }

    async hasAudio(reciterId, surah, ayah) {
      const db = await this._getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['audio_cache'], 'readonly');
        const req = tx.objectStore('audio_cache').getKey([reciterId, Number(surah), Number(ayah)]);
        req.onsuccess = () => resolve(req.result !== undefined);
        req.onerror = () => reject(req.error);
      });
    }

    async putAudioBlob(reciterId, surah, ayah, blob, { pinned = false } = {}) {
      await this._putRecord({
        reciterId,
        surah: Number(surah),
        ayah: Number(ayah),
        blob,
        byteSize: blob.size || 0,
        lastAccessed: Date.now(),
        pinned: Boolean(pinned)
      });
      if (!pinned) this._scheduleEviction();
    }

    async evictIfNeeded() {
      if (this._evictionPromise) return this._evictionPromise;
      this._evictionPromise = this._runEviction().finally(() => {
        this._evictionPromise = null;
      });
      return this._evictionPromise;
    }

    async _runEviction() {
      let quotaDeficit = 0;
      if (navigator.storage && typeof navigator.storage.estimate === 'function') {
        try {
          const { quota, usage } = await navigator.storage.estimate();
          if (typeof quota === 'number' && typeof usage === 'number') {
            const freeBytes = Math.max(0, quota - usage);
            if (freeBytes < this.config.minFreeQuotaBytes) {
              quotaDeficit = this.config.minFreeQuotaBytes - freeBytes;
            }
          }
        } catch (_) {}
      }

      const db = await this._getDB();
      const { unpinnedEntries, totalUnpinnedBytes } = await new Promise((resolve, reject) => {
        const tx = db.transaction(['audio_cache'], 'readonly');
        const index = tx.objectStore('audio_cache').index('by_last_accessed');
        const req = index.openCursor(null, 'next');
        const entries = [];
        let totalBytes = 0;

        req.onsuccess = (event) => {
          const cursor = event.target.result;
          if (!cursor) return;
          const val = cursor.value;
          if (!val.pinned) {
            const size = typeof val.byteSize === 'number' ? val.byteSize : (val.blob ? val.blob.size : 0);
            totalBytes += size;
            entries.push({
              key: cursor.primaryKey,
              keyStr: makeKeyString(val.reciterId, val.surah, val.ayah),
              byteSize: size
            });
          }
          cursor.continue();
        };

        tx.oncomplete = () => resolve({ unpinnedEntries: entries, totalUnpinnedBytes: totalBytes });
        tx.onerror = () => reject(tx.error);
      });

      let capDeficit = 0;
      if (totalUnpinnedBytes > this.config.maxCacheBytes) {
        capDeficit = totalUnpinnedBytes - Math.floor(this.config.maxCacheBytes * this.config.evictTargetRatio);
      }

      const bytesToFree = Math.max(capDeficit, quotaDeficit);
      if (bytesToFree <= 0 || unpinnedEntries.length === 0) {
        return { evictedCount: 0, evictedBytes: 0 };
      }

      const keysToDelete = [];
      let freedBytes = 0;
      for (const entry of unpinnedEntries) {
        if (freedBytes >= bytesToFree) break;
        if (entry.keyStr === this._activeKeyStr) continue;
        keysToDelete.push(entry.key);
        freedBytes += entry.byteSize;
      }

      if (keysToDelete.length === 0) return { evictedCount: 0, evictedBytes: 0 };

      await new Promise((resolve, reject) => {
        const tx = db.transaction(['audio_cache'], 'readwrite');
        const store = tx.objectStore('audio_cache');
        for (const key of keysToDelete) store.delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      return { evictedCount: keysToDelete.length, evictedBytes: freedBytes };
    }

    async getCacheStats() {
      const db = await this._getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['audio_cache'], 'readonly');
        const req = tx.objectStore('audio_cache').openCursor();
        let pinnedCount = 0, pinnedBytes = 0, cachedCount = 0, cachedBytes = 0;

        req.onsuccess = (event) => {
          const cursor = event.target.result;
          if (!cursor) return;
          const val = cursor.value;
          const size = val.byteSize || (val.blob ? val.blob.size : 0);
          if (val.pinned) { pinnedCount++; pinnedBytes += size; }
          else { cachedCount++; cachedBytes += size; }
          cursor.continue();
        };

        tx.oncomplete = () => resolve({
          pinnedCount, pinnedBytes, cachedCount, cachedBytes,
          totalBytes: pinnedBytes + cachedBytes
        });
        tx.onerror = () => reject(tx.error);
      });
    }

    async clearUnpinnedCache() {
      const db = await this._getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['audio_cache'], 'readwrite');
        const req = tx.objectStore('audio_cache').openCursor();
        let removed = 0;

        req.onsuccess = (event) => {
          const cursor = event.target.result;
          if (!cursor) return;
          if (!cursor.value.pinned) { cursor.delete(); removed++; }
          cursor.continue();
        };

        tx.oncomplete = () => resolve(removed);
        tx.onerror = () => reject(tx.error);
      });
    }

    releaseObjectUrl(url) {
      if (url && this._activeObjectUrls.has(url)) {
        URL.revokeObjectURL(url);
        this._activeObjectUrls.delete(url);
      }
    }

    releaseAllObjectUrls() {
      for (const url of this._activeObjectUrls) URL.revokeObjectURL(url);
      this._activeObjectUrls.clear();
    }

    async _fetchAndStore(reciterId, surah, ayah, url, { fallbackUrl, pinned, isForeground }) {
      const keyStr = makeKeyString(reciterId, surah, ayah);
      const existing = this._inFlight.get(keyStr);
      if (existing) {
        if (isForeground) existing.isForeground = true;
        return existing.promise;
      }

      const controller = new AbortController();
      const job = { controller, isForeground, promise: null };

      job.promise = (async () => {
        const response = await fetch(url, { signal: controller.signal });
        if (response.status === 404 && fallbackUrl) {
          return this._getOrFetchFallback(reciterId, fallbackUrl, controller.signal);
        }
        if (!response.ok) throw new Error(`HTTP ${response.status} fetching ${url}`);
        const blob = await response.blob();
        await this.putAudioBlob(reciterId, surah, ayah, blob, { pinned });
        return { blob, fromCache: false, isFallback: false };
      })().finally(() => {
        if (this._inFlight.get(keyStr) === job) this._inFlight.delete(keyStr);
      });

      this._inFlight.set(keyStr, job);
      return job.promise;
    }

    async _getOrFetchFallback(reciterId, fallbackUrl, signal) {
      const cachedFallback = await this._getRecord(reciterId, 0, 0);
      if (cachedFallback && cachedFallback.blob) {
        return { blob: cachedFallback.blob, fromCache: true, isFallback: true };
      }
      const resp = await fetch(fallbackUrl, { signal });
      if (!resp.ok) throw new Error(`Fallback audio failed with HTTP ${resp.status}`);
      const blob = await resp.blob();
      await this.putAudioBlob(reciterId, 0, 0, blob, { pinned: false });
      return { blob, fromCache: false, isFallback: true };
    }

    _wrapResult(blob, fromCache, isFallback) {
      const objectUrl = URL.createObjectURL(blob);
      this._activeObjectUrls.add(objectUrl);
      return { blob, objectUrl, fromCache, isFallback };
    }

    async _getRecord(reciterId, surah, ayah) {
      const db = await this._getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['audio_cache'], 'readonly');
        const req = tx.objectStore('audio_cache').get([reciterId, surah, ayah]);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    }

    async _putRecord(record) {
      const db = await this._getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['audio_cache'], 'readwrite');
        tx.objectStore('audio_cache').put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    async _touchLastAccessed(reciterId, surah, ayah) {
      const db = await this._getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['audio_cache'], 'readwrite');
        const store = tx.objectStore('audio_cache');
        const req = store.get([reciterId, surah, ayah]);
        req.onsuccess = () => {
          const rec = req.result;
          if (rec) { rec.lastAccessed = Date.now(); store.put(rec); }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    _scheduleEviction() {
      setTimeout(() => { this.evictIfNeeded().catch(() => {}); }, 250);
    }
  }

  root.QuranAudioCache = QuranAudioCache;
})(typeof self !== 'undefined' ? self : window);