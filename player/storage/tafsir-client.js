// storage/tafsir-client.js
(function (root) {
  const SCRIPT_DIR = (function () {
    if (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) {
      return document.currentScript.src.replace(/[^/]+$/, '');
    }
    return 'storage/';
  })();

  async function importTafsirFile(fileOrBuffer, meta, onProgress) {
    if (!meta || !meta.tafsirId) throw new Error('meta.tafsirId is required.');
    const buffer = fileOrBuffer instanceof ArrayBuffer
      ? fileOrBuffer
      : await fileOrBuffer.arrayBuffer();

    return new Promise((resolve, reject) => {
      const workerUrl = new URL('tafsir-import.worker.js', new URL(SCRIPT_DIR, window.location.href)).href;
      const worker = new Worker(workerUrl);

      worker.onmessage = (event) => {
        const msg = event.data;
        if (msg.type === 'progress' && onProgress) onProgress(msg);
        else if (msg.type === 'complete') {
          worker.terminate();
          resolve(msg);
        } else if (msg.type === 'error') {
          worker.terminate();
          reject(new Error(msg.message));
        }
      };

      worker.onerror = (err) => {
        worker.terminate();
        reject(err);
      };

      worker.postMessage(
        {
          type: 'IMPORT_TAFSIR',
          payload: {
            tafsirId: meta.tafsirId,
            name: meta.name || meta.tafsirId,
            language: meta.language || 'ur',
            author: meta.author || '',
            buffer
          }
        },
        [buffer]
      );
    });
  }

  async function getTafseersForAyah(surah, ayah) {
    const db = await root.QuranDB.openQuranDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['tafsir_entries'], 'readonly');
      const req = tx.objectStore('tafsir_entries').index('by_ayah').getAll([Number(surah), Number(ayah)]);
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  }

  async function listInstalledTafseers() {
    const db = await root.QuranDB.openQuranDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['tafsir_meta'], 'readonly');
      const req = tx.objectStore('tafsir_meta').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  }

  async function deleteTafseer(tafsirId) {
    const db = await root.QuranDB.openQuranDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['tafsir_entries', 'tafsir_meta', 'manifests'], 'readwrite');
      const range = IDBKeyRange.bound([tafsirId, 0, 0], [tafsirId, 999, 9999]);
      tx.objectStore('tafsir_entries').delete(range);
      tx.objectStore('tafsir_meta').delete(tafsirId);
      tx.objectStore('manifests').delete(`tafsir:${tafsirId}`);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  root.QuranTafsir = {
    importTafsirFile,
    getTafseersForAyah,
    listInstalledTafseers,
    deleteTafseer
  };
})(typeof self !== 'undefined' ? self : window);