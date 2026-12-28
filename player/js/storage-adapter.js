(function (global) {
  'use strict';

  var MP3_FILENAME_REGEX = /^\d{6}\.mp3$/i;

  function sanitizeReciter(reciter) {
    var clean = String(reciter || '').trim();
    if (!clean || clean === '.' || clean === '..') return '';
    if (clean.indexOf('/') !== -1 || clean.indexOf('\\') !== -1 || clean.indexOf('..') !== -1) {
      return '';
    }
    return clean;
  }

  function sanitizeFilename(filename) {
    var clean = String(filename || '').trim();
    return MP3_FILENAME_REGEX.test(clean) ? clean : '';
  }

  function createEmitter() {
    var listeners = {
      timeUpdate: [],
      playbackEnded: [],
      playbackError: [],
      permissionRevoked: [],
      downloadProgress: []
    };
    return {
      on: function (evt, cb) {
        if (listeners[evt] && typeof cb === 'function') {
          listeners[evt].push(cb);
        }
      },
      emit: function (evt, payload) {
        var list = listeners[evt] || [];
        for (var i = 0; i < list.length; i++) {
          try {
            list[i](payload);
          } catch (e) {
            console.error('[StorageAdapter] Listener error for ' + evt + ':', e);
          }
        }
      }
    };
  }

  // DRIVER 1: Android Capacitor Plugin (SAF + Built-In + Media3 Online/Offline)
  function createAndroidDriver(emitter) {
    var plugin = (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.QuranSafAudio)
      ? global.Capacitor.Plugins.QuranSafAudio
      : null;

    var currentTime = 0;
    var duration = 0;
    var playbackRate = 1.0;
    var activeReciter = '';
    var activeFilename = '';
    var listenersBound = false;

    function bindNativeListeners() {
      if (!plugin || listenersBound || typeof plugin.addListener !== 'function') return;
      listenersBound = true;

      plugin.addListener('timeUpdate', function (data) {
        currentTime = Number(data && data.currentTime) || 0;
        duration = Number(data && data.duration) || 0;
        emitter.emit('timeUpdate', { currentTime: currentTime, duration: duration });
      });

      plugin.addListener('playbackEnded', function (data) {
        emitter.emit('playbackEnded', data || { reciter: activeReciter, filename: activeFilename });
      });

      plugin.addListener('playbackError', function (data) {
        emitter.emit('playbackError', data || {
          message: 'Android playback failed for ' + activeFilename,
          reciter: activeReciter,
          filename: activeFilename
        });
      });

      plugin.addListener('permissionRevoked', function (data) {
        emitter.emit('permissionRevoked', data || {
          message: 'Quran_Player_Data folder permission was revoked.'
        });
      });

      plugin.addListener('downloadProgress', function (data) {
        emitter.emit('downloadProgress', data || {});
      });
    }

    return {
      init: async function () {
        if (!plugin) return { ok: false, error: 'QuranSafAudio native plugin is not registered.' };
        bindNativeListeners();
        return await plugin.getSelectedRootFolder();
      },
      selectRootFolder: async function () {
        if (!plugin) return { ok: false, error: 'Android SAF plugin unavailable.' };
        return await plugin.selectRootFolder();
      },
      getSelectedRootFolder: async function () {
        if (!plugin) return { ok: false, hasPermission: false, path: '', displayName: '' };
        return await plugin.getSelectedRootFolder();
      },
      scanReciterFolders: async function () {
        if (!plugin) return { ok: false, folders: [], error: 'Android SAF plugin unavailable.' };
        return await plugin.scanReciterFolders();
      },
      checkAudioFile: async function (reciter, filename) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        if (!r || !f) return { exists: false, error: 'Invalid reciter or MP3 filename.' };
        if (!plugin) return { exists: false, error: 'Android SAF plugin unavailable.' };
        return await plugin.checkAudioFile({ reciter: r, filename: f });
      },
      getAudioFile: async function (reciter, filename) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        if (!r || !f) return { ok: false, error: 'Invalid reciter or MP3 filename.' };
        if (!plugin) return { ok: false, error: 'Android SAF plugin unavailable.' };
        return await plugin.getAudioFile({ reciter: r, filename: f });
      },
      preloadAudio: async function (reciter, filename) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        if (!r || !f || !plugin || typeof plugin.preloadAudio !== 'function') return { ok: false };
        return await plugin.preloadAudio({ reciter: r, filename: f });
      },
      loadAudio: async function (reciter, filename, rate, autoPlay, _explicitPath, onlineUrls) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        if (!r || !f) return { ok: false, exists: false, error: 'Invalid reciter or MP3 filename.' };
        if (!plugin) return { ok: false, exists: false, error: 'Android SAF plugin unavailable.' };

        activeReciter = r;
        activeFilename = f;
        currentTime = 0;
        duration = 0;
        if (typeof rate === 'number' && !isNaN(rate)) playbackRate = rate;

        return await plugin.loadAudio({
          reciter: r,
          filename: f,
          rate: playbackRate,
          autoPlay: Boolean(autoPlay),
          onlineUrls: Array.isArray(onlineUrls) ? onlineUrls : []
        });
      },
      playAudio: async function (reciter, filename, rate, explicitPath, onlineUrls) {
        return await this.loadAudio(reciter, filename, rate, true, explicitPath, onlineUrls);
      },
      resumeAudio: async function () {
        if (!plugin) return { ok: false, error: 'Android SAF plugin unavailable.' };
        return await plugin.resumeAudio();
      },
      pauseAudio: async function () {
        if (!plugin) return { ok: false };
        return await plugin.pauseAudio();
      },
      stopAudio: async function () {
        currentTime = 0;
        duration = 0;
        if (!plugin) return { ok: false };
        return await plugin.stopAudio();
      },
      seekAudio: async function (positionSec) {
        var pos = Math.max(0, Number(positionSec) || 0);
        currentTime = pos;
        if (!plugin) return { ok: false };
        return await plugin.seekAudio({ position: pos });
      },
      setPlaybackRate: async function (rate) {
        playbackRate = Math.max(0.5, Math.min(2.5, Number(rate) || 1.0));
        if (!plugin) return { ok: false };
        return await plugin.setPlaybackRate({ rate: playbackRate });
      },
      saveTextFile: async function (filename, content, mimeType) {
        if (!plugin || typeof plugin.saveTextFile !== 'function') {
          return { ok: false, fallbackBlob: true };
        }
        return await plugin.saveTextFile({
          filename: String(filename || 'export.txt'),
          content: String(content || ''),
          mimeType: String(mimeType || 'text/plain')
        });
      },
      downloadMp3Zip: async function (folderName, zipUrl) {
        if (!plugin || typeof plugin.downloadMp3Zip !== 'function') {
          return { ok: false, error: 'ZIP downloader unavailable on Android.' };
        }
        return await plugin.downloadMp3Zip({ folderName: folderName, zipUrl: zipUrl });
      },
      downloadIndividualMp3s: async function (folderName, items) {
        if (!plugin || typeof plugin.downloadIndividualMp3s !== 'function') {
          return { ok: false, error: 'MP3 downloader unavailable on Android.' };
        }
        return await plugin.downloadIndividualMp3s({ folderName: folderName, items: items });
      },
      cacheRollingBatch: async function (items) {
        if (!plugin || typeof plugin.cacheRollingBatch !== 'function') return { ok: false };
        return await plugin.cacheRollingBatch({ items: items });
      },
      saveDataTextFile: async function (subFolder, filename, content) {
        if (!plugin || typeof plugin.saveDataTextFile !== 'function') return { ok: false };
        return await plugin.saveDataTextFile({ subFolder: String(subFolder || 'Tafsir'), filename: String(filename || 'tafsir.txt'), content: String(content || '') });
      },
      fetchTextUrl: async function (url) {
        if (!plugin || typeof plugin.fetchTextUrl !== 'function') return { ok: false, error: 'fetchTextUrl unavailable.' };
        return await plugin.fetchTextUrl({ url: String(url || '') });
      },
      cancelDownload: async function () {
        if (!plugin || typeof plugin.cancelDownload !== 'function') return { ok: true };
        return await plugin.cancelDownload();
      },
      getCurrentTime: function () { return currentTime; },
      getAudioDuration: function () { return duration; }
    };
  }

  // SHARED HTML5 AUDIO ENGINE (Windows Electron & Web)
  function createHtml5AudioCore(audioEl, emitter) {
    var playbackRate = 1.0;
    var activeReciter = '';
    var activeFilename = '';
    var isLoaded = false;
    var activeBlobUrl = null;
    function releaseBlobUrl(urlToFree) {
      var target = urlToFree || activeBlobUrl;
      if (!target) return;
      if (global.quranStorage && global.quranStorage.audioCache) {
        global.quranStorage.audioCache.releaseObjectUrl(target);
      } else {
        try { URL.revokeObjectURL(target); } catch (_) {}
      }
      if (!urlToFree || urlToFree === activeBlobUrl) activeBlobUrl = null;
    }

    audioEl.addEventListener('timeupdate', function () {
      emitter.emit('timeUpdate', {
        currentTime: isNaN(audioEl.currentTime) ? 0 : audioEl.currentTime,
        duration: isNaN(audioEl.duration) ? 0 : audioEl.duration
      });
    });

    audioEl.addEventListener('loadedmetadata', function () {
      audioEl.playbackRate = playbackRate;
      emitter.emit('timeUpdate', {
        currentTime: isNaN(audioEl.currentTime) ? 0 : audioEl.currentTime,
        duration: isNaN(audioEl.duration) ? 0 : audioEl.duration
      });
    });

    audioEl.addEventListener('ended', function () {
      emitter.emit('playbackEnded', { reciter: activeReciter, filename: activeFilename });
    });

    audioEl.addEventListener('error', function () {
      if (!activeFilename) return;
      emitter.emit('playbackError', {
        reciter: activeReciter,
        filename: activeFilename,
        message: 'Failed to play ' + activeFilename + ' in "' + activeReciter + '". Check internet or download folder.'
      });
    });

    return {
      setSourceAndPrepare: async function (reciter, filename, url, rate, autoPlay) {
        activeReciter = reciter;
        activeFilename = filename;
        if (typeof rate === 'number' && !isNaN(rate)) playbackRate = rate;

        audioEl.pause();
        var prevBlobUrl = activeBlobUrl;
        activeBlobUrl = (typeof url === 'string' && url.indexOf('blob:') === 0) ? url : null;
        audioEl.src = url;
        if (prevBlobUrl && prevBlobUrl !== activeBlobUrl) releaseBlobUrl(prevBlobUrl);
        audioEl.playbackRate = playbackRate;
        audioEl.load();
        isLoaded = true;

        if (autoPlay) {
          try {
            await audioEl.play();
            audioEl.playbackRate = playbackRate;
            return { ok: true, exists: true, url: url };
          } catch (e) {
            return {
              ok: false,
              exists: true,
              error: 'Cannot play ' + filename + ' from "' + reciter + '" (' + (e.message || 'Playback blocked') + ').'
            };
          }
        }
        return { ok: true, exists: true, url: url };
      },
      resumeAudio: async function () {
        if (!isLoaded || !audioEl.src) return { ok: false, error: 'No audio loaded.' };
        try {
          audioEl.playbackRate = playbackRate;
          await audioEl.play();
          return { ok: true };
        } catch (e) {
          return { ok: false, error: e.message || 'Playback failed.' };
        }
      },
      pauseAudio: async function () { audioEl.pause(); return { ok: true }; },
      stopAudio: async function () {
        activeFilename = '';
        isLoaded = false;
        audioEl.pause();
        audioEl.removeAttribute('src');
        releaseBlobUrl();
        audioEl.load();
        return { ok: true };
      },
      seekAudio: async function (positionSec) {
        if (audioEl.duration && !isNaN(audioEl.duration)) {
          audioEl.currentTime = Math.max(0, Math.min(audioEl.duration, Number(positionSec) || 0));
        }
        return { ok: true };
      },
      setPlaybackRate: async function (rate) {
        playbackRate = Math.max(0.5, Math.min(2.5, Number(rate) || 1.0));
        audioEl.playbackRate = playbackRate;
        return { ok: true, rate: playbackRate };
      },
      getCurrentTime: function () { return isNaN(audioEl.currentTime) ? 0 : audioEl.currentTime; },
      getAudioDuration: function () { return isNaN(audioEl.duration) ? 0 : audioEl.duration; }
    };
  }

  // QURAN_IDB_AUDIO_WIRED: IndexedDB audio_cache helpers (Electron + Web)
  function parseTrackFilename(filename) {
    var m = /^(\d{3})(\d{3})\.mp3$/i.exec(String(filename || ''));
    if (!m) return null;
    return { surah: Number(m[1]), ayah: Number(m[2]) };
  }

  function pickFallbackUrl(onlineUrls) {
    if (!Array.isArray(onlineUrls) || onlineUrls.length === 0) return null;
    for (var i = 0; i < onlineUrls.length; i++) {
      if (/000000\.mp3$/i.test(String(onlineUrls[i]))) return onlineUrls[i];
    }
    return String(onlineUrls[0]).replace(/[^/]+$/, '000000.mp3');
  }

  async function tryLoadFromIdbCache(reciter, filename, onlineUrls) {
    if (!global.quranStorage || !global.quranStorage.audioCache) return null;
    var parsed = parseTrackFilename(filename);
    if (!parsed) return null;
    var cache = global.quranStorage.audioCache;

    try {
      if (await cache.hasAudio(reciter, parsed.surah, parsed.ayah)) {
        return await cache.getAudio(reciter, parsed.surah, parsed.ayah);
      }
    } catch (_) {}

    if (Array.isArray(onlineUrls) && onlineUrls.length > 0) {
      var fallbackUrl = pickFallbackUrl(onlineUrls);
      for (var i = 0; i < onlineUrls.length; i++) {
        var u = onlineUrls[i];
        if (!u || /000000\.mp3$/i.test(String(u))) continue;
        try {
          var fetched = await cache.getAudio(reciter, parsed.surah, parsed.ayah, {
            url: u,
            fallbackUrl: fallbackUrl
          });
          if (fetched && fetched.objectUrl) return fetched;
        } catch (_) {}
      }
    }
    return null;
  }

  async function cacheBatchInIdb(items) {
    if (!global.quranStorage || !global.quranStorage.audioCache || !Array.isArray(items) || items.length === 0) {
      return { ok: false };
    }
    var cache = global.quranStorage.audioCache;
    var grouped = new Map();

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || !it.reciter || !it.filename || !Array.isArray(it.urls) || it.urls.length === 0) continue;
      var parsed = parseTrackFilename(it.filename);
      if (!parsed) continue;
      var r = sanitizeReciter(it.reciter);
      if (!r) continue;
      var primaryUrl = null;
      for (var j = 0; j < it.urls.length; j++) {
        if (it.urls[j] && !/000000\.mp3$/i.test(String(it.urls[j]))) { primaryUrl = it.urls[j]; break; }
      }
      if (!primaryUrl) continue;
      if (!grouped.has(r)) grouped.set(r, []);
      grouped.get(r).push({
        surah: parsed.surah,
        ayah: parsed.ayah,
        url: primaryUrl,
        fallbackUrl: pickFallbackUrl(it.urls)
      });
    }

    grouped.forEach(function (list, reciterId) {
      cache.prefetchWindow(reciterId, list).catch(function () {});
    });
    return { ok: true, storage: 'indexeddb' };
  }

  // DRIVER 2: Windows Electron Desktop
  function createElectronDriver(audioEl, emitter) {
    var desktop = global.quranDesktop;
    var audioCore = createHtml5AudioCore(audioEl, emitter);

    if (typeof desktop.onDownloadProgress === 'function') {
      desktop.onDownloadProgress(function (data) {
        emitter.emit('downloadProgress', data || {});
      });
    }

    return {
      init: async function () { return await desktop.getSelectedRootFolder(); },
      selectRootFolder: async function () { return await desktop.selectRootFolder(); },
      getSelectedRootFolder: async function () { return await desktop.getSelectedRootFolder(); },
      scanReciterFolders: async function () { return await desktop.scanReciterFolders(); },
      checkAudioFile: async function (reciter, filename) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        if (!r || !f) return { exists: false, error: 'Invalid reciter or MP3 filename.' };
        return await desktop.checkAudioFile(r, f);
      },
      getAudioFile: async function (reciter, filename) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        if (!r || !f) return { ok: false, error: 'Invalid reciter or MP3 filename.' };
        return await desktop.getAudioFile(r, f);
      },
      preloadAudio: async function () { return { ok: true }; },
      loadAudio: async function (reciter, filename, rate, autoPlay, _explicitPath, onlineUrls) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        if (!r || !f) return { ok: false, exists: false, error: 'Invalid reciter or MP3 filename.' };

        // 1. Local file first
        var check = await desktop.checkAudioFile(r, f);
        if (check && check.exists && check.url) {
          return await audioCore.setSourceAndPrepare(r, f, check.url, rate, autoPlay);
        }

        // 1.5. IndexedDB audio_cache (pinned offline ZIP/Surahs + LRU streaming cache)
        var idbElectronHit = await tryLoadFromIdbCache(r, f, onlineUrls);
        if (idbElectronHit && idbElectronHit.objectUrl) {
          var idbElectronPlay = await audioCore.setSourceAndPrepare(r, f, idbElectronHit.objectUrl, rate, autoPlay);
          if (idbElectronPlay && idbElectronPlay.ok) return idbElectronPlay;
        }

        // 2. Online fallback (verify availability before streaming so missing/offline falls back cleanly)
        if (Array.isArray(onlineUrls) && onlineUrls.length > 0) {
          var streamUrl = null;
          if (typeof desktop.resolveWorkingUrl === 'function') {
            var resolved = await desktop.resolveWorkingUrl(onlineUrls);
            if (resolved && resolved.ok && resolved.url) {
              streamUrl = resolved.url;
            }
          } else {
            streamUrl = onlineUrls[0];
          }
          if (streamUrl) {
            return await audioCore.setSourceAndPrepare(r, f, streamUrl, rate, autoPlay);
          }
        }

        // 3. Silence fallback (000000.mp3 in reciter folder or Quran_Player_Data root)
        var silenceCheck = await desktop.checkAudioFile(r, '000000.mp3');
        if (silenceCheck && silenceCheck.exists && silenceCheck.url) {
          return await audioCore.setSourceAndPrepare(r, '000000.mp3', silenceCheck.url, rate, autoPlay);
        }

        await audioCore.stopAudio();
        return { ok: false, exists: false, error: (check && check.error) || ('Audio unavailable offline or online: ' + f + ' in "' + r + '"') };
      },
      playAudio: async function (reciter, filename, rate, explicitPath, onlineUrls) {
        return await this.loadAudio(reciter, filename, rate, true, explicitPath, onlineUrls);
      },
      downloadMp3Zip: async function (folderName, zipUrl) {
        if (typeof desktop.downloadMp3Zip !== 'function') return { ok: false, error: 'ZIP downloader unavailable.' };
        return await desktop.downloadMp3Zip(folderName, zipUrl);
      },
      downloadIndividualMp3s: async function (folderName, items) {
        if (typeof desktop.downloadIndividualMp3s !== 'function') return { ok: false, error: 'MP3 downloader unavailable.' };
        return await desktop.downloadIndividualMp3s(folderName, items);
      },
      cacheRollingBatch: async function (items) {
        if (typeof desktop.cacheRollingBatch === 'function') {
          return await desktop.cacheRollingBatch(items);
        }
        return await cacheBatchInIdb(items);
      },
      saveDataTextFile: async function (subFolder, filename, content) {
        if (typeof desktop.saveDataTextFile !== 'function') return { ok: false };
        return await desktop.saveDataTextFile(String(subFolder || 'Tafsir'), String(filename || 'tafsir.txt'), String(content || ''));
      },
      fetchTextUrl: async function (url) {
        if (typeof desktop.fetchTextUrl !== 'function') return { ok: false, error: 'fetchTextUrl unavailable.' };
        return await desktop.fetchTextUrl(String(url || ''));
      },
      cancelDownload: async function () {
        if (typeof desktop.cancelDownload === 'function') return await desktop.cancelDownload();
        return { ok: true };
      },
      resumeAudio: audioCore.resumeAudio,
      pauseAudio: audioCore.pauseAudio,
      stopAudio: audioCore.stopAudio,
      seekAudio: audioCore.seekAudio,
      setPlaybackRate: audioCore.setPlaybackRate,
      getCurrentTime: audioCore.getCurrentTime,
      getAudioDuration: audioCore.getAudioDuration
    };
  }

  // DRIVER 3: Web Fallback
  function createWebDriver(audioEl, emitter) {
    var audioCore = createHtml5AudioCore(audioEl, emitter);
    var webRootInfo = { ok: true, path: './Quran_Player_Data', displayName: 'Quran_Player_Data (Web)', hasPermission: true, permissionRevoked: false };

    function buildLocalUrl(reciter, filename, explicitPath) {
      var cleanPath = String(explicitPath || ('MP3/' + reciter)).trim().replace(/\\/g, '/');
      cleanPath = cleanPath.replace(/^\.\/+/, '').replace(/^\/+/, '').replace(/\/+$/, '');
      var segments = cleanPath.split('/').filter(Boolean).map(function (seg) { return encodeURIComponent(seg); }).join('/');
      return segments ? ('./' + segments + '/' + filename) : ('./' + filename);
    }

    return {
      init: async function () { return webRootInfo; },
      selectRootFolder: async function () { return { ok: false, cancelled: true }; },
      getSelectedRootFolder: async function () { return webRootInfo; },
      scanReciterFolders: async function () { return { ok: true, folders: [] }; },
      checkAudioFile: async function (reciter, filename, explicitPath) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        if (!r || !f) return { exists: false };
        var url = buildLocalUrl(r, f, explicitPath);
        try {
          var res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
          if (res.ok) return { exists: true, url: url };
        } catch (e) {}
        return { exists: false };
      },
      getAudioFile: async function (reciter, filename, explicitPath) {
        return { ok: true, url: buildLocalUrl(sanitizeReciter(reciter), sanitizeFilename(filename), explicitPath) };
      },
      preloadAudio: async function () { return { ok: true }; },
      loadAudio: async function (reciter, filename, rate, autoPlay, explicitPath, onlineUrls) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        var check = await this.checkAudioFile(r, f, explicitPath);
        if (check.exists) return await audioCore.setSourceAndPrepare(r, f, check.url, rate, autoPlay);
        var idbWebHit = await tryLoadFromIdbCache(r, f, onlineUrls);
        if (idbWebHit && idbWebHit.objectUrl) {
          var resIdb = await audioCore.setSourceAndPrepare(r, f, idbWebHit.objectUrl, rate, autoPlay);
          if (resIdb && resIdb.ok) return resIdb;
        }
        if (Array.isArray(onlineUrls) && onlineUrls.length > 0) {
          var resPlay = await audioCore.setSourceAndPrepare(r, f, onlineUrls[0], rate, autoPlay);
          if (resPlay && resPlay.ok) return resPlay;
        }
        var webSilence = await this.checkAudioFile(r, '000000.mp3', explicitPath);
        if (webSilence.exists) return await audioCore.setSourceAndPrepare(r, '000000.mp3', webSilence.url, rate, autoPlay);
        return { ok: false, exists: false, error: 'Missing MP3 file: ' + f + ' in "' + r + '"' };
      },
      playAudio: async function (reciter, filename, rate, explicitPath, onlineUrls) {
        return await this.loadAudio(reciter, filename, rate, true, explicitPath, onlineUrls);
      },
      downloadMp3Zip: async function () { return { ok: false, error: 'Available in Android APK & Windows EXE.' }; },
      downloadIndividualMp3s: async function () { return { ok: false, error: 'Available in Android APK & Windows EXE.' }; },
      cacheRollingBatch: async function (items) { return await cacheBatchInIdb(items); },
      saveDataTextFile: async function (subFolder, filename, content) {
        if (!plugin || typeof plugin.saveDataTextFile !== 'function') return { ok: false };
        return await plugin.saveDataTextFile({ subFolder: String(subFolder || 'Tafsir'), filename: String(filename || 'tafsir.txt'), content: String(content || '') });
      },
      saveDataTextFile: async function () { return { ok: false, webOnly: true }; },
      fetchTextUrl: async function (url) { try { var r = await fetch(url); return r.ok ? { ok: true, text: await r.text() } : { ok: false, error: 'HTTP ' + r.status }; } catch (e) { return { ok: false, error: e.message }; } },
      cancelDownload: async function () { return { ok: true }; },
      resumeAudio: audioCore.resumeAudio,
      pauseAudio: audioCore.pauseAudio,
      stopAudio: audioCore.stopAudio,
      seekAudio: audioCore.seekAudio,
      setPlaybackRate: audioCore.setPlaybackRate,
      getCurrentTime: audioCore.getCurrentTime,
      getAudioDuration: audioCore.getAudioDuration
    };
  }

  function createQuranStorageAdapter(audioElement) {
    var platform = global.QuranPlatform ? global.QuranPlatform.detect() : {
      id: 'web', label: 'Offline Web Server', isAndroid: false, isWindowsElectron: false, isWeb: true, supportsNativeFolderPicker: false
    };
    var emitter = createEmitter();
    var driver = platform.isAndroid
      ? createAndroidDriver(emitter)
      : (platform.isWindowsElectron ? createElectronDriver(audioElement, emitter) : createWebDriver(audioElement, emitter));

    return {
      platform: platform,
      init: function () { return driver.init(); },
      selectRootFolder: function () { return driver.selectRootFolder(); },
      getSelectedRootFolder: function () { return driver.getSelectedRootFolder(); },
      scanReciterFolders: function () { return driver.scanReciterFolders(); },
      checkAudioFile: function (reciter, filename, explicitPath) { return driver.checkAudioFile(reciter, filename, explicitPath); },
      getAudioFile: function (reciter, filename, explicitPath) { return driver.getAudioFile(reciter, filename, explicitPath); },
      preloadAudio: function (reciter, filename, explicitPath) { return driver.preloadAudio(reciter, filename, explicitPath); },
      loadAudio: function (reciter, filename, rate, autoPlay, explicitPath, onlineUrls) {
        return driver.loadAudio(reciter, filename, rate, autoPlay, explicitPath, onlineUrls);
      },
      playAudio: function (reciter, filename, rate, explicitPath, onlineUrls) {
        return driver.playAudio(reciter, filename, rate, explicitPath, onlineUrls);
      },
      resumeAudio: function () { return driver.resumeAudio(); },
      pauseAudio: function () { return driver.pauseAudio(); },
      stopAudio: function () { return driver.stopAudio(); },
      seekAudio: function (positionSec) { return driver.seekAudio(positionSec); },
      setPlaybackRate: function (rate) { return driver.setPlaybackRate(rate); },
      saveTextFile: function (filename, content, mimeType) {
        if (typeof driver.saveTextFile === 'function') return driver.saveTextFile(filename, content, mimeType);
        return Promise.resolve({ ok: false, fallbackBlob: true });
      },
      downloadMp3Zip: function (folderName, zipUrl) { return driver.downloadMp3Zip(folderName, zipUrl); },
      downloadIndividualMp3s: function (folderName, items) { return driver.downloadIndividualMp3s(folderName, items); },
      cacheRollingBatch: function (items) { return driver.cacheRollingBatch(items); },
      saveDataTextFile: function (subFolder, filename, content) { return typeof driver.saveDataTextFile === 'function' ? driver.saveDataTextFile(subFolder, filename, content) : Promise.resolve({ ok: false }); },
      fetchTextUrl: function (url) { return typeof driver.fetchTextUrl === 'function' ? driver.fetchTextUrl(url) : Promise.resolve({ ok: false, error: 'Unsupported' }); },
      cancelDownload: function () { return driver.cancelDownload(); },
      getCurrentTime: function () { return driver.getCurrentTime(); },
      getAudioDuration: function () { return driver.getAudioDuration(); },
      onTimeUpdate: function (cb) { emitter.on('timeUpdate', cb); },
      onPlaybackEnded: function (cb) { emitter.on('playbackEnded', cb); },
      onPlaybackError: function (cb) { emitter.on('playbackError', cb); },
      onPermissionRevoked: function (cb) { emitter.on('permissionRevoked', cb); },
      onDownloadProgress: function (cb) { emitter.on('downloadProgress', cb); }
    };
  }

  global.createQuranStorageAdapter = createQuranStorageAdapter;
})(window);