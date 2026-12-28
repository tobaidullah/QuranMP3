// storage/player-bridge.js
(function (root) {
  const SURAH_AYAH_COUNTS = [
    7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128,
    111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73,
    54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60,
    49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52,
    44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19,
    26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3,
    6, 3, 5, 4, 5, 6
  ];

  function pad3(n) {
    return String(Number(n)).padStart(3, '0');
  }

  function buildTrackUrl(baseUrl, surah, ayah) {
    const clean = String(baseUrl || '').replace(/\/+$/, '');
    return `${clean}/${pad3(surah)}${pad3(ayah)}.mp3`;
  }

  function buildFallbackUrl(baseUrl) {
    const clean = String(baseUrl || '').replace(/\/+$/, '');
    return `${clean}/000000.mp3`;
  }

  function getUpcomingAyahs(surah, ayah, count = 3) {
    const list = [];
    let s = Number(surah);
    let a = Number(ayah);

    for (let i = 0; i < count; i++) {
      const maxInSurah = SURAH_AYAH_COUNTS[s - 1] || 0;
      if (a < maxInSurah) {
        a += 1;
      } else if (s < 114) {
        s += 1;
        a = 1;
      } else {
        break;
      }
      list.push({ surah: s, ayah: a });
    }
    return list;
  }

  class QuranPlayerBridge {
    constructor(audioEl, storage = root.quranStorage) {
      if (!audioEl) throw new Error('QuranPlayerBridge requires an HTMLAudioElement.');
      if (!storage) throw new Error('window.quranStorage is not initialized.');

      this.audioEl = audioEl;
      this.storage = storage;
      this._currentObjectUrl = null;
      this._playToken = 0;
      this._prefetchRunId = 0;

      window.addEventListener('beforeunload', () => {
        this.storage.audioCache.releaseAllObjectUrls();
      });
    }

    async playTrack({
      folderId,
      folderLabel = '',
      baseUrl = '',
      localUrl = null,
      surah,
      ayah,
      mainSpeed = 1.0,
      folderSpeedOffset = 0.0,
      surahTitle = ''
    }) {
      const token = ++this._playToken;
      let srcToPlay = localUrl;
      let newObjectUrl = null;
      let meta = { fromCache: false, isFallback: false, source: 'local' };

      if (!srcToPlay) {
        const url = baseUrl ? buildTrackUrl(baseUrl, surah, ayah) : null;
        const fallbackUrl = baseUrl ? buildFallbackUrl(baseUrl) : null;

        const result = await this.storage.audioCache.getAudio(folderId, surah, ayah, {
          url,
          fallbackUrl
        });

        if (token !== this._playToken) {
          this.storage.audioCache.releaseObjectUrl(result.objectUrl);
          return null;
        }

        srcToPlay = result.objectUrl;
        newObjectUrl = result.objectUrl;
        meta = {
          fromCache: result.fromCache,
          isFallback: result.isFallback,
          source: result.fromCache ? 'indexeddb' : 'stream'
        };
      }

      const previousObjectUrl = this._currentObjectUrl;
      this._currentObjectUrl = newObjectUrl;

      this.audioEl.src = srcToPlay;
      const combinedRate = Math.min(4.0, Math.max(0.5, Number(mainSpeed) + Number(folderSpeedOffset)));
      this.audioEl.playbackRate = combinedRate;

      try {
        await this.audioEl.play();
      } finally {
        if (previousObjectUrl) {
          this.storage.audioCache.releaseObjectUrl(previousObjectUrl);
        }
      }

      this._updateMediaSession({ surah, ayah, surahTitle, folderLabel: folderLabel || folderId });
      return meta;
    }

    async prefetchAround({ surah, ayah, activeFolders = [], currentFolderIndex = 0, lookaheadAyahs = 3 }) {
      const runId = ++this._prefetchRunId;
      const onlineFolders = activeFolders.filter((f) => f && f.isOnline && f.baseUrl);
      if (onlineFolders.length === 0) return;

      const upcoming = getUpcomingAyahs(surah, ayah, lookaheadAyahs);

      for (let idx = currentFolderIndex + 1; idx < activeFolders.length; idx++) {
        if (runId !== this._prefetchRunId) return;
        const f = activeFolders[idx];
        if (!f || !f.isOnline || !f.baseUrl) continue;

        await this.storage.audioCache.prefetchWindow(f.folderId, [{
          surah,
          ayah,
          url: buildTrackUrl(f.baseUrl, surah, ayah),
          fallbackUrl: buildFallbackUrl(f.baseUrl)
        }]);
      }

      for (const f of onlineFolders) {
        if (runId !== this._prefetchRunId) return;
        const items = upcoming.map((pos) => ({
          surah: pos.surah,
          ayah: pos.ayah,
          url: buildTrackUrl(f.baseUrl, pos.surah, pos.ayah),
          fallbackUrl: buildFallbackUrl(f.baseUrl)
        }));
        await this.storage.audioCache.prefetchWindow(f.folderId, items);
      }
    }

    async loadAyahText(surah, ayah, { translationIds = null, tafsirIds = null, fallbackArabicGetter = null } = {}) {
      const bundle = await this.storage.textStore.getAyahBundle(surah, ayah, {
        translationIds,
        tafsirIds
      });

      let arabicText = bundle.quran ? bundle.quran.text : '';
      if (!arabicText && typeof fallbackArabicGetter === 'function') {
        arabicText = fallbackArabicGetter(surah, ayah) || '';
      }

      return {
        surah: bundle.surah,
        ayah: bundle.ayah,
        arabicText,
        translations: bundle.translations,
        tafseers: bundle.tafseers
      };
    }

    _updateMediaSession({ surah, ayah, surahTitle, folderLabel }) {
      if (!('mediaSession' in navigator) || typeof MediaMetadata !== 'function') return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: surahTitle ? `${surahTitle} â€” Ayah ${ayah}` : `Surah ${surah}, Ayah ${ayah}`,
          artist: folderLabel || 'Quran Player',
          album: 'Quran Player'
        });
      } catch (_) {}
    }
  }

  root.QuranPlayerBridge = QuranPlayerBridge;
})(typeof self !== 'undefined' ? self : window);