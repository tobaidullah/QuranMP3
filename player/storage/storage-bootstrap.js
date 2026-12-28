// storage/storage-bootstrap.js
(function (root) {
  function initQuranStorage() {
    if (root.quranStorage) return root.quranStorage;

    const audioCache = new root.QuranAudioCache({
      maxCacheBytes: 150 * 1024 * 1024,
      prefetchConcurrency: 2
    });
    const downloader = new root.QuranOfflineDownloader();
    const textStore = new root.QuranTextStore();
    const ui = new root.QuranStorageManagerUI({
      audioCache,
      downloader,
      textStore,
      tafsir: root.QuranTafsir
    });

    root.quranStorage = {
      db: root.QuranDB,
      audioCache,
      downloader,
      textStore,
      tafsir: root.QuranTafsir,
      ui
    };

    const mountNow = () => {
      ui.mount({ showFloatingButton: true });
      window.dispatchEvent(new CustomEvent('quran-storage-updated'));
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountNow, { once: true });
    } else {
      mountNow();
    }

    return root.quranStorage;
  }

  initQuranStorage();
})(window);