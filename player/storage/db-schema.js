// storage/db-schema.js
(function (root) {
  const DB_NAME = 'QuranPlayerDB';
  const DB_VERSION = 1;

  function openQuranDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains('quran_text')) {
          const store = db.createObjectStore('quran_text', { keyPath: ['surah', 'ayah'] });
          store.createIndex('by_surah', 'surah', { unique: false });
        }

        if (!db.objectStoreNames.contains('translations')) {
          const store = db.createObjectStore('translations', { keyPath: ['translationId', 'surah', 'ayah'] });
          store.createIndex('by_ayah', ['surah', 'ayah'], { unique: false });
          store.createIndex('by_translation', 'translationId', { unique: false });
        }

        if (!db.objectStoreNames.contains('tafsir_meta')) {
          const store = db.createObjectStore('tafsir_meta', { keyPath: 'tafsirId' });
          store.createIndex('by_language', 'language', { unique: false });
        }

        if (!db.objectStoreNames.contains('tafsir_entries')) {
          const store = db.createObjectStore('tafsir_entries', { keyPath: ['tafsirId', 'surah', 'ayah'] });
          store.createIndex('by_ayah', ['surah', 'ayah'], { unique: false });
          store.createIndex('by_tafsir_surah', ['tafsirId', 'surah'], { unique: false });
        }

        if (!db.objectStoreNames.contains('audio_cache')) {
          const store = db.createObjectStore('audio_cache', { keyPath: ['reciterId', 'surah', 'ayah'] });
          store.createIndex('by_last_accessed', 'lastAccessed', { unique: false });
          store.createIndex('by_reciter_surah', ['reciterId', 'surah'], { unique: false });
        }

        if (!db.objectStoreNames.contains('manifests')) {
          const store = db.createObjectStore('manifests', { keyPath: 'id' });
          store.createIndex('by_status', 'status', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => {
        reject(new Error('Database upgrade blocked by another open tab or window.'));
      };
    });
  }

  root.QuranDB = { DB_NAME, DB_VERSION, openQuranDB };
})(typeof self !== 'undefined' ? self : window);