/* ============================================================================
   Website-Only Local PC HDD Audio, Translation & Tafsir Driver
   - Runs ONLY in Web Browser mode (never affects Android APK or Windows EXE)
   - Checks local PC HDD FIRST before streaming online (no re-downloading!)
   - Loads local .txt and .json Translations/Tafsirs from the chosen PC folder
   - Saves converted Tafsir .txt files directly to <LocalFolder>/Tafsir/
   - Remembers FileSystemDirectoryHandle in IndexedDB with 1-click Reconnect
   ============================================================================ */
(function (global) {
  'use strict';

  var HANDLE_DB_NAME = 'QuranPlayerDB';
  var HANDLE_DB_STORE = 'quranStore';
  var HANDLE_DB_KEY = 'webLocalDirHandleV1';
  var MP3_FILENAME_REGEX = /^\d{6}\.mp3$/i;

  var NON_AUDIO_DIRS = {
    'tafsir': true,
    'tafseer': true,
    'translations': true,
    'trans': true,
    'text': true,
    '.git': true,
    'node_modules': true
  };

  var TEXT_SUBDIRS = {
    'tafsir': true,
    'tafseer': true,
    'translations': true,
    'trans': true
  };

  var IGNORED_TXT_FILES = {
    'mp3.txt': true,
    'failed_downloads.txt': true,
    'readme.txt': true,
    'license.txt': true,
    'data-path.txt': true
  };

  var IGNORED_JSON_FILES = {
    'quran.json': true,
    'current_settings.json': true,
    'mp3.json': true,
    'package.json': true
  };

  function sanitizeReciter(reciter) {
    var clean = String(reciter || '').trim();
    if (!clean || clean === '.' || clean === '..') return '';
    if (clean.indexOf('/') !== -1 || clean.indexOf('\\') !== -1 || clean.indexOf('..') !== -1) return '';
    return clean;
  }

  function sanitizeFilename(filename) {
    var clean = String(filename || '').trim();
    return MP3_FILENAME_REGEX.test(clean) ? clean : '';
  }

  function isLocalhostOrLan() {
    var h = String((global.location && global.location.hostname) || '').toLowerCase();
    if (!h || h === 'localhost' || h === '127.0.0.1' || h === '::1') return true;
    if (/^192\.168\./.test(h) || /^10\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
    return false;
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
        if (listeners[evt] && typeof cb === 'function') listeners[evt].push(cb);
      },
      emit: function (evt, payload) {
        var list = listeners[evt] || [];
        for (var i = 0; i < list.length; i++) {
          try { list[i](payload); } catch (e) {}
        }
      }
    };
  }

  // --- IndexedDB helpers to persist FileSystemDirectoryHandle across reloads ---
  function openHandleDB() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) return reject(new Error('IndexedDB unavailable'));
      var req = global.indexedDB.open(HANDLE_DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(HANDLE_DB_STORE)) {
          db.createObjectStore(HANDLE_DB_STORE);
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('DB open failed')); };
    });
  }

  async function saveStoredDirHandle(handle) {
    try {
      var db = await openHandleDB();
      await new Promise(function (resolve, reject) {
        var tx = db.transaction(HANDLE_DB_STORE, 'readwrite');
        var req = tx.objectStore(HANDLE_DB_STORE).put(handle, HANDLE_DB_KEY);
        req.onsuccess = function () { resolve(true); };
        req.onerror = function () { reject(req.error); };
      });
    } catch (e) {}
  }

  async function loadStoredDirHandle() {
    try {
      var db = await openHandleDB();
      return await new Promise(function (resolve, reject) {
        var tx = db.transaction(HANDLE_DB_STORE, 'readonly');
        var req = tx.objectStore(HANDLE_DB_STORE).get(HANDLE_DB_KEY);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    } catch (e) {
      return null;
    }
  }

  // Fallback parser for Surah|Ayat|Text .txt files
  function parsePipeTxt(rawText) {
    var map = {};
    var count = 0;
    var lines = String(rawText || '').replace(/^\uFEFF/, '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line || line.charAt(0) === '#') continue;
      var p1 = line.indexOf('|');
      if (p1 <= 0) continue;
      var p2 = line.indexOf('|', p1 + 1);
      if (p2 <= p1) continue;
      var s = parseInt(line.slice(0, p1).trim(), 10);
      var a = parseInt(line.slice(p1 + 1, p2).trim(), 10);
      var body = line.slice(p2 + 1).trim();
      if (s >= 1 && s <= 114 && a >= 1 && a <= 286 && body.length > 0) {
        map[s + '|' + a] = body;
        count++;
      }
    }
    return { lines: map, count: count };
  }

  // --- Main Web Local-HDD Storage Adapter ---
  function createWebLocalHddAdapter(audioEl) {
    var emitter = createEmitter();
    var supportsFsa = typeof global.showDirectoryPicker === 'function';

    var platform = {
      id: 'web',
      label: supportsFsa ? 'Web (Local PC HDD + Online)' : 'Web Browser (Local Folder + Online)',
      isAndroid: false,
      isWindowsElectron: false,
      isWeb: true,
      supportsNativeFolderPicker: true
    };

    // Active local PC folder state (File System Access API)
    var rootDirHandle = null;
    var pendingSavedHandle = null;
    var canWriteLocal = false;
    var audioDirMap = {};     // reciterLower -> FileSystemDirectoryHandle
    var audioDirNames = {};   // reciterLower -> exact folder name
    var textDirHandles = [];  // [{ name, handle }]

    // Fallback state for browsers without showDirectoryPicker (Firefox / Safari)
    var legacyFolderName = '';
    var legacyAudioFiles = {}; // "reciterLower/fileLower" -> File
    var legacyReciters = {};   // reciterLower -> exact folder name
    var legacyTextFiles = [];  // [{ name, isTafsir, file }]

    // Playback state
    var playbackRate = 1.0;
    var activeReciter = '';
    var activeFilename = '';
    var isLoaded = false;
    var isProbingOnline = false;
    var currentBlobUrl = '';
    var cancelDownloadFlag = false;
    var lastLocalTextSyncKey = '';

    function revokeCurrentBlobUrl() {
      if (currentBlobUrl) {
        try { URL.revokeObjectURL(currentBlobUrl); } catch (e) {}
        currentBlobUrl = '';
      }
    }

    function hasLocalFolderActive() {
      return Boolean(rootDirHandle || legacyFolderName);
    }

    function getLocalDisplayPath() {
      if (rootDirHandle) {
        return 'Local PC: ' + rootDirHandle.name + (canWriteLocal ? ' (Read/Write)' : ' (Read-Only)');
      }
      if (legacyFolderName) {
        return 'Local PC: ' + legacyFolderName + ' (Read-Only)';
      }
      return 'Online Streaming (Tap "Select Quran_Player_Data" for PC Local HDD)';
    }

    // --- 1-Click Reconnect Banner for Previously Selected PC Folder ---
    function showReconnectBanner(folderName) {
      var topPanel = document.getElementById('topPanel');
      if (!topPanel) return;
      var existing = document.getElementById('webLocalReconnectBanner');
      if (existing) existing.remove();

      var banner = document.createElement('div');
      banner.id = 'webLocalReconnectBanner';
      banner.className = 'mb-2 p-2 rounded-lg bg-sky-900/30 border border-sky-300 text-sky-200 text-xs flex items-center justify-between gap-2 shrink-0';
      banner.innerHTML =
        '<span class="min-w-0 flex-1 truncate">Local PC folder <b>' + String(folderName || 'Quran_Player_Data').replace(/[<>&"]/g, '') + '</b> saved. Reconnect for offline HDD playback.</span>' +
        '<div class="flex items-center gap-1 shrink-0">' +
        '<button type="button" id="btnWebReconnectLocal" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 rounded text-white font-bold text-xs">Reconnect Local HDD</button>' +
        '<button type="button" id="btnWebDismissReconnect" class="px-2 py-1 bg-slate-700 hover:bg-slate-600 rounded text-white font-bold text-xs">X</button>' +
        '</div>';

      var errBanner = document.getElementById('audioErrorBanner');
      if (errBanner && errBanner.parentNode === topPanel) {
        topPanel.insertBefore(banner, errBanner);
      } else {
        topPanel.appendChild(banner);
      }

      var btnRec = document.getElementById('btnWebReconnectLocal');
      if (btnRec) {
        btnRec.addEventListener('click', async function () {
          if (!pendingSavedHandle) return;
          try {
            var perm = 'denied';
            try {
              perm = await pendingSavedHandle.requestPermission({ mode: 'readwrite' });
              canWriteLocal = (perm === 'granted');
            } catch (e) {}
            if (perm !== 'granted') {
              perm = await pendingSavedHandle.requestPermission({ mode: 'read' });
              canWriteLocal = false;
            }
            if (perm === 'granted') {
              rootDirHandle = pendingSavedHandle;
              pendingSavedHandle = null;
              banner.remove();
              await indexRootDirectoryHandle();
              await syncLocalTranslationsFromDisk(true);
              var statusEl = document.getElementById('mp3RootStatusText');
              if (statusEl) statusEl.textContent = getLocalDisplayPath();
              var btnRescan = document.getElementById('btnRescanRootFolders');
              if (btnRescan) btnRescan.click();
            }
          } catch (e) {}
        });
      }

      var btnDis = document.getElementById('btnWebDismissReconnect');
      if (btnDis) {
        btnDis.addEventListener('click', function () { banner.remove(); });
      }
    }

    function hideReconnectBanner() {
      var el = document.getElementById('webLocalReconnectBanner');
      if (el) el.remove();
    }

    // --- Directory Indexing (Immediate Subfolders Only - Zero Full-MP3 Scan!) ---
    async function indexRootDirectoryHandle() {
      audioDirMap = {};
      audioDirNames = {};
      textDirHandles = [];
      if (!rootDirHandle) return;

      async function collectSubdirs(parentHandle, isMp3Child) {
        try {
          for await (var entry of parentHandle.values()) {
            if (!entry) continue;
            var name = String(entry.name || '').trim();
            if (!name || name.charAt(0) === '.') continue;
            var low = name.toLowerCase();

            if (entry.kind === 'directory') {
              if (!isMp3Child && low === 'mp3') {
                await collectSubdirs(entry, true);
                continue;
              }
              if (!isMp3Child && TEXT_SUBDIRS[low]) {
                textDirHandles.push({ name: name, low: low, handle: entry });
                continue;
              }
              if (NON_AUDIO_DIRS[low]) continue;

              if (!audioDirMap[low]) {
                audioDirMap[low] = entry;
                audioDirNames[low] = name;
              }
            }
          }
        } catch (e) {
          console.warn('[WebLocalHDD] Directory enumeration warning:', e);
        }
      }

      await collectSubdirs(rootDirHandle, false);
    }

    // --- Auto-Import Local Translations & Tafsirs (.txt & .json) from Linked PC Folder ---
    async function registerLocalTextFile(filename, rawText, isTafsirDir) {
      if (!global.CustomTranslations || typeof global.CustomTranslations.addOrUpdateTranslation !== 'function') {
        return false;
      }
      var lower = String(filename || '').toLowerCase();
      if (lower.endsWith('.txt')) {
        if (IGNORED_TXT_FILES[lower]) return false;
        var baseName = filename.replace(/\.txt$/i, '').trim();
        if (!baseName) return false;
        var parsed = parsePipeTxt(rawText);
        if (parsed.count < 5) return false;
        await global.CustomTranslations.addOrUpdateTranslation(baseName, parsed, {
          source: isTafsirDir ? 'tafsir' : 'local'
        });
        return true;
      }
      if (lower.endsWith('.json') && isTafsirDir) {
        if (IGNORED_JSON_FILES[lower]) return false;
        if (!global.TafsirDownloader || typeof global.TafsirDownloader.parseTafsirJsonToRows !== 'function') return false;
        try {
          var obj = JSON.parse(rawText);
          var rows = global.TafsirDownloader.parseTafsirJsonToRows(obj, 1);
          if (!rows || rows.length < 5) return false;
          var map = {};
          for (var i = 0; i < rows.length; i++) {
            map[rows[i][0] + '|' + rows[i][1]] = rows[i][2];
          }
          var jName = filename.replace(/\.json$/i, '').trim();
          await global.CustomTranslations.addOrUpdateTranslation(jName, { lines: map, count: rows.length }, {
            source: 'tafsir-json'
          });
          return true;
        } catch (e) {
          return false;
        }
      }
      return false;
    }

    async function syncLocalTranslationsFromDisk(force) {
      if (!global.CustomTranslations || typeof global.CustomTranslations.addOrUpdateTranslation !== 'function') {
        return 0;
      }
      var syncKey = rootDirHandle ? ('fsa:' + rootDirHandle.name) : (legacyFolderName ? ('legacy:' + legacyFolderName) : '');
      if (!syncKey) return 0;
      if (!force && lastLocalTextSyncKey === syncKey) return 0;
      lastLocalTextSyncKey = syncKey;

      var importedCount = 0;

      if (rootDirHandle) {
        // 1. Check Tafsir / Tafseer / Translations / Trans subfolders
        for (var d = 0; d < textDirHandles.length; d++) {
          var td = textDirHandles[d];
          var isTafsirDir = (td.low === 'tafsir' || td.low === 'tafseer');
          try {
            for await (var entry of td.handle.values()) {
              if (!entry || entry.kind !== 'file') continue;
              var fname = String(entry.name || '');
              var fl = fname.toLowerCase();
              if (!fl.endsWith('.txt') && !(isTafsirDir && fl.endsWith('.json'))) continue;
              try {
                var fObj = await entry.getFile();
                if (fObj.size > 0 && fObj.size < 35 * 1024 * 1024) {
                  var txt = await fObj.text();
                  if (await registerLocalTextFile(fname, txt, isTafsirDir)) importedCount++;
                }
              } catch (e) {}
            }
          } catch (e) {}
        }

        // 2. Also check root-level .txt translation files (excluding MP3.txt, README.txt, etc.)
        try {
          for await (var rootEntry of rootDirHandle.values()) {
            if (!rootEntry || rootEntry.kind !== 'file') continue;
            var rName = String(rootEntry.name || '');
            var rLow = rName.toLowerCase();
            if (!rLow.endsWith('.txt') || IGNORED_TXT_FILES[rLow]) continue;
            try {
              var rf = await rootEntry.getFile();
              if (rf.size > 0 && rf.size < 20 * 1024 * 1024) {
                var rTxt = await rf.text();
                if (await registerLocalTextFile(rName, rTxt, false)) importedCount++;
              }
            } catch (e) {}
          }
        } catch (e) {}
      } else if (legacyTextFiles.length > 0) {
        for (var k = 0; k < legacyTextFiles.length; k++) {
          var lt = legacyTextFiles[k];
          try {
            if (lt.file && lt.file.size > 0 && lt.file.size < 35 * 1024 * 1024) {
              var lTxt = await lt.file.text();
              if (await registerLocalTextFile(lt.name, lTxt, lt.isTafsir)) importedCount++;
            }
          } catch (e) {}
        }
      }

      return importedCount;
    }

    // --- Fast Local HDD File Lookup (Zero Network Traffic!) ---
    async function getFileFromHandleCaseInsensitive(dirHandle, filename) {
      if (!dirHandle || !filename) return null;
      var tries = [filename, filename.toLowerCase(), filename.toUpperCase()];
      for (var i = 0; i < tries.length; i++) {
        try {
          var fh = await dirHandle.getFileHandle(tries[i]);
          var file = await fh.getFile();
          if (file && file.size > 0) return file;
        } catch (e) {}
      }
      return null;
    }

    async function findLocalHddAudioFile(reciter, filename) {
      var rLow = String(reciter || '').trim().toLowerCase();
      var fClean = String(filename || '').trim();
      var fLow = fClean.toLowerCase();

      // 1. File System Access API (Chrome / Edge / Brave / Opera)
      if (rootDirHandle) {
        var recHandle = audioDirMap[rLow];
        if (recHandle) {
          var found = await getFileFromHandleCaseInsensitive(recHandle, fClean);
          if (found) return found;
        }
        // Special root silence fallback (Quran_Player_Data/000000.mp3)
        if (fLow === '000000.mp3') {
          var rootSil = await getFileFromHandleCaseInsensitive(rootDirHandle, '000000.mp3');
          if (rootSil) return rootSil;
        }
      }

      // 2. Legacy webkitdirectory fallback (Firefox / Safari)
      if (legacyFolderName) {
        var direct = legacyAudioFiles[rLow + '/' + fLow];
        if (direct && direct.size > 0) return direct;
        if (fLow === '000000.mp3' && legacyAudioFiles['__root__/000000.mp3']) {
          return legacyAudioFiles['__root__/000000.mp3'];
        }
      }

      return null;
    }

    // --- Fallback Picker for Non-Chromium Browsers (webkitdirectory) ---
    function pickFolderLegacyFallback() {
      return new Promise(function (resolve) {
        var inp = document.createElement('input');
        inp.type = 'file';
        inp.multiple = true;
        inp.setAttribute('webkitdirectory', '');
        inp.setAttribute('directory', '');
        inp.style.display = 'none';
        document.body.appendChild(inp);

        var finished = false;
        function done(res) {
          if (finished) return;
          finished = true;
          try { document.body.removeChild(inp); } catch (e) {}
          resolve(res);
        }

        inp.addEventListener('change', async function () {
          var files = inp.files;
          if (!files || files.length === 0) {
            return done({ ok: false, cancelled: true });
          }

          rootDirHandle = null;
          canWriteLocal = false;
          legacyAudioFiles = {};
          legacyReciters = {};
          legacyTextFiles = [];
          legacyFolderName = '';

          for (var i = 0; i < files.length; i++) {
            var file = files[i];
            var rel = String(file.webkitRelativePath || file.name || '').replace(/\\/g, '/');
            var parts = rel.split('/').filter(Boolean);
            if (parts.length < 2) continue;

            if (!legacyFolderName) legacyFolderName = parts[0];
            var fname = parts[parts.length - 1];
            var fLow = fname.toLowerCase();

            // Root file inside chosen folder
            if (parts.length === 2) {
              if (fLow === '000000.mp3') {
                legacyAudioFiles['__root__/000000.mp3'] = file;
              } else if (fLow.endsWith('.txt') && !IGNORED_TXT_FILES[fLow]) {
                legacyTextFiles.push({ name: fname, isTafsir: false, file: file });
              }
              continue;
            }

            // Subfolder file: <Root>/<Sub>/<File> or <Root>/MP3/<Sub>/<File>
            var subIdx = (parts.length >= 4 && parts[1].toLowerCase() === 'mp3') ? 2 : 1;
            var subName = parts[subIdx];
            var subLow = subName.toLowerCase();

            if (TEXT_SUBDIRS[subLow]) {
              var isTaf = (subLow === 'tafsir' || subLow === 'tafseer');
              if (fLow.endsWith('.txt') || (isTaf && fLow.endsWith('.json'))) {
                legacyTextFiles.push({ name: fname, isTafsir: isTaf, file: file });
              }
            } else if (!NON_AUDIO_DIRS[subLow] && MP3_FILENAME_REGEX.test(fname)) {
              legacyReciters[subLow] = subName;
              legacyAudioFiles[subLow + '/' + fLow] = file;
            }
          }

          var transAdded = await syncLocalTranslationsFromDisk(true);
          done({
            ok: true,
            cancelled: false,
            path: getLocalDisplayPath(),
            displayName: legacyFolderName + (transAdded > 0 ? (' (+' + transAdded + ' trans/tafsir)') : ''),
            hasPermission: true,
            canWrite: false
          });
        });

        inp.addEventListener('cancel', function () {
          done({ ok: false, cancelled: true });
        });

        inp.click();
      });
    }

    // --- HTML5 <audio> Event Wiring ---
    audioEl.addEventListener('timeupdate', function () {
      if (isProbingOnline) return;
      emitter.emit('timeUpdate', {
        currentTime: isNaN(audioEl.currentTime) ? 0 : audioEl.currentTime,
        duration: isNaN(audioEl.duration) ? 0 : audioEl.duration
      });
    });

    audioEl.addEventListener('loadedmetadata', function () {
      if (isProbingOnline) return;
      audioEl.playbackRate = playbackRate;
      emitter.emit('timeUpdate', {
        currentTime: isNaN(audioEl.currentTime) ? 0 : audioEl.currentTime,
        duration: isNaN(audioEl.duration) ? 0 : audioEl.duration
      });
    });

    audioEl.addEventListener('ended', function () {
      if (isProbingOnline) return;
      emitter.emit('playbackEnded', { reciter: activeReciter, filename: activeFilename });
    });

    audioEl.addEventListener('error', function () {
      if (isProbingOnline || !activeFilename) return;
      emitter.emit('playbackError', {
        reciter: activeReciter,
        filename: activeFilename,
        message: 'Failed to play ' + activeFilename + ' in "' + activeReciter + '".'
      });
    });

    async function prepareAndPlayUrl(reciter, filename, url, rate, autoPlay, isBlob) {
      if (!isBlob) revokeCurrentBlobUrl();
      activeReciter = reciter;
      activeFilename = filename;
      if (typeof rate === 'number' && !isNaN(rate)) playbackRate = rate;

      audioEl.pause();
      audioEl.src = url;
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
            error: 'Cannot play ' + filename + ' in "' + reciter + '" (' + (e.message || 'Playback blocked') + ').'
          };
        }
      }
      return { ok: true, exists: true, url: url };
    }

    // Tests online URL candidates sequentially without triggering premature UI errors
    function probeAndLoadOnlineUrl(url) {
      return new Promise(function (resolve) {
        var settled = false;
        var timer = setTimeout(function () { finish(false); }, 8000);

        function cleanup() {
          clearTimeout(timer);
          audioEl.removeEventListener('loadedmetadata', onOk);
          audioEl.removeEventListener('canplay', onOk);
          audioEl.removeEventListener('error', onErr);
        }
        function finish(ok) {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(ok);
        }
        function onOk() { finish(true); }
        function onErr() { finish(false); }

        audioEl.addEventListener('loadedmetadata', onOk);
        audioEl.addEventListener('canplay', onOk);
        audioEl.addEventListener('error', onErr);

        audioEl.pause();
        audioEl.src = url;
        audioEl.playbackRate = playbackRate;
        audioEl.load();
      });
    }

    function buildServerUrl(reciter, filename, explicitPath) {
      var cleanPath = String(explicitPath || ('MP3/' + reciter)).trim().replace(/\\/g, '/');
      cleanPath = cleanPath.replace(/^\.\/+/, '').replace(/^\/+/, '').replace(/\/+$/, '');
      var segments = cleanPath.split('/').filter(Boolean).map(function (seg) {
        return encodeURIComponent(seg);
      }).join('/');
      return segments ? ('./' + segments + '/' + filename) : ('./' + filename);
    }

    async function checkServerAudioFile(reciter, filename, explicitPath) {
      if (!isLocalhostOrLan()) return { exists: false };
      var url = buildServerUrl(reciter, filename, explicitPath);
      try {
        var res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
        if (res.ok) return { exists: true, url: url };
      } catch (e) {}
      return { exists: false };
    }

    // --- Public Adapter Interface ---
    return {
      platform: platform,

      init: async function () {
        if (supportsFsa) {
          var saved = await loadStoredDirHandle();
          if (saved && typeof saved.queryPermission === 'function') {
            try {
              var rw = await saved.queryPermission({ mode: 'readwrite' });
              if (rw === 'granted') {
                rootDirHandle = saved;
                canWriteLocal = true;
                await indexRootDirectoryHandle();
              } else {
                var ro = await saved.queryPermission({ mode: 'read' });
                if (ro === 'granted') {
                  rootDirHandle = saved;
                  canWriteLocal = false;
                  await indexRootDirectoryHandle();
                } else {
                  pendingSavedHandle = saved;
                  showReconnectBanner(saved.name || 'Quran_Player_Data');
                }
              }
            } catch (e) {}
          }
        }
        return {
          ok: true,
          path: getLocalDisplayPath(),
          displayName: rootDirHandle ? rootDirHandle.name : (legacyFolderName || 'Online'),
          hasPermission: true,
          canWrite: canWriteLocal
        };
      },

      selectRootFolder: async function () {
        if (supportsFsa) {
          try {
            var handle = await global.showDirectoryPicker({
              id: 'quran-player-data',
              mode: 'readwrite'
            });
            rootDirHandle = handle;
            pendingSavedHandle = null;
            legacyFolderName = '';
            legacyAudioFiles = {};
            legacyReciters = {};
            legacyTextFiles = [];
            hideReconnectBanner();

            try {
              var perm = await handle.queryPermission({ mode: 'readwrite' });
              canWriteLocal = (perm === 'granted');
            } catch (e) {
              canWriteLocal = false;
            }

            await saveStoredDirHandle(handle);
            await indexRootDirectoryHandle();
            var transAdded = await syncLocalTranslationsFromDisk(true);
            var audioCount = Object.keys(audioDirMap).length;
            var extraInfo = ' (' + audioCount + ' audio folders' + (transAdded > 0 ? (', ' + transAdded + ' local trans/tafsir') : '') + ')';

            return {
              ok: true,
              cancelled: false,
              path: getLocalDisplayPath(),
              displayName: handle.name + extraInfo,
              hasPermission: true,
              canWrite: canWriteLocal
            };
          } catch (e) {
            if (e && e.name === 'AbortError') return { ok: false, cancelled: true };
            return { ok: false, error: 'Could not open local PC folder: ' + (e && e.message ? e.message : String(e)) };
          }
        }
        return await pickFolderLegacyFallback();
      },

      getSelectedRootFolder: async function () {
        return {
          ok: true,
          path: getLocalDisplayPath(),
          displayName: rootDirHandle ? rootDirHandle.name : (legacyFolderName || 'Online'),
          hasPermission: true,
          canWrite: canWriteLocal,
          permissionRevoked: false
        };
      },

      scanReciterFolders: async function () {
        if (rootDirHandle) {
          await indexRootDirectoryHandle();
        }
        // Also auto-load any local translations/tafsirs once CustomTranslations is ready
        if (hasLocalFolderActive()) {
          syncLocalTranslationsFromDisk(false).catch(function () {});
        }

        var folders = [];
        var seen = {};

        Object.keys(audioDirNames).forEach(function (k) {
          if (!seen[k]) {
            seen[k] = true;
            var name = audioDirNames[k];
            folders.push({ reciter: name, name: name, path: 'MP3/' + name, label: name });
          }
        });

        Object.keys(legacyReciters).forEach(function (k) {
          if (!seen[k]) {
            seen[k] = true;
            var name = legacyReciters[k];
            folders.push({ reciter: name, name: name, path: 'MP3/' + name, label: name });
          }
        });

        folders.sort(function (a, b) { return a.name.localeCompare(b.name); });
        return { ok: true, folders: folders };
      },

      checkAudioFile: async function (reciter, filename, explicitPath) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        if (!r || !f) return { exists: false };

        var localFile = await findLocalHddAudioFile(r, f);
        if (localFile) return { exists: true, localHdd: true };

        return await checkServerAudioFile(r, f, explicitPath);
      },

      getAudioFile: async function (reciter, filename, explicitPath) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        if (!r || !f) return { ok: false };
        return { ok: true, url: buildServerUrl(r, f, explicitPath) };
      },

      preloadAudio: async function () { return { ok: true }; },

      // Playback priority:
      // 1. Local PC HDD (<LocalFolder>/<Reciter>/SSSAAA.mp3) -> ZERO network download!
      // 2. Local LAN server (only on localhost/LAN)
      // 3. Online streaming fallback (supports all 5 EveryAyah + 7 Tafseer 8-variation URLs)
      // 4. Local PC HDD silence fallback (000000.mp3)
      loadAudio: async function (reciter, filename, rate, autoPlay, explicitPath, onlineUrls) {
        var r = sanitizeReciter(reciter);
        var f = sanitizeFilename(filename);
        if (!r || !f) return { ok: false, exists: false, error: 'Invalid reciter or MP3 filename.' };

        if (typeof rate === 'number' && !isNaN(rate)) playbackRate = rate;

        // 1. LOCAL PC HDD FIRST (no internet request at all if file exists locally!)
        var localFile = await findLocalHddAudioFile(r, f);
        if (localFile) {
          revokeCurrentBlobUrl();
          currentBlobUrl = URL.createObjectURL(localFile);
          return await prepareAndPlayUrl(r, f, currentBlobUrl, playbackRate, autoPlay, true);
        }

        // 2. Local LAN server check (skipped automatically on GitHub Pages)
        var srvCheck = await checkServerAudioFile(r, f, explicitPath);
        if (srvCheck && srvCheck.exists && srvCheck.url) {
          return await prepareAndPlayUrl(r, f, srvCheck.url, playbackRate, autoPlay, false);
        }

        // 3. Online streaming fallback (handles single URL and multi-variation Tafseer URLs)
        if (Array.isArray(onlineUrls) && onlineUrls.length > 0) {
          revokeCurrentBlobUrl();
          activeReciter = r;
          activeFilename = f;
          isProbingOnline = true;
          var matchedUrl = null;
          try {
            for (var i = 0; i < onlineUrls.length; i++) {
              var ok = await probeAndLoadOnlineUrl(onlineUrls[i]);
              if (ok) {
                matchedUrl = onlineUrls[i];
                break;
              }
            }
          } finally {
            isProbingOnline = false;
          }

          if (matchedUrl) {
            isLoaded = true;
            audioEl.playbackRate = playbackRate;
            emitter.emit('timeUpdate', {
              currentTime: isNaN(audioEl.currentTime) ? 0 : audioEl.currentTime,
              duration: isNaN(audioEl.duration) ? 0 : audioEl.duration
            });
            if (autoPlay) {
              try {
                await audioEl.play();
                audioEl.playbackRate = playbackRate;
                return { ok: true, exists: true, url: matchedUrl };
              } catch (e) {
                return { ok: false, exists: true, error: 'Cannot play ' + f + ': ' + (e.message || 'Blocked') };
              }
            }
            return { ok: true, exists: true, url: matchedUrl };
          }
        }

        // 4. Local silence fallback (000000.mp3 on local PC HDD or LAN server)
        var silenceFile = await findLocalHddAudioFile(r, '000000.mp3');
        if (silenceFile) {
          revokeCurrentBlobUrl();
          currentBlobUrl = URL.createObjectURL(silenceFile);
          return await prepareAndPlayUrl(r, '000000.mp3', currentBlobUrl, playbackRate, autoPlay, true);
        }
        var srvSil = await checkServerAudioFile(r, '000000.mp3', explicitPath);
        if (srvSil && srvSil.exists && srvSil.url) {
          return await prepareAndPlayUrl(r, '000000.mp3', srvSil.url, playbackRate, autoPlay, false);
        }

        activeFilename = '';
        isLoaded = false;
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
        return { ok: false, exists: false, error: 'Audio unavailable locally or online: ' + f + ' in "' + r + '"' };
      },

      playAudio: async function (reciter, filename, rate, explicitPath, onlineUrls) {
        return await this.loadAudio(reciter, filename, rate, true, explicitPath, onlineUrls);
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
        revokeCurrentBlobUrl();
        activeFilename = '';
        isLoaded = false;
        audioEl.pause();
        audioEl.removeAttribute('src');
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

      saveTextFile: async function () {
        return { ok: false, fallbackBlob: true };
      },

      // Saves converted Tafsir .txt directly into <LocalFolder>/Tafsir/<filename> on PC HDD!
      saveDataTextFile: async function (subFolder, filename, content) {
        if (!rootDirHandle || !canWriteLocal) {
          return { ok: false, webOnly: true };
        }
        try {
          var sub = sanitizeReciter(subFolder || 'Tafsir') || 'Tafsir';
          var subHandle = await rootDirHandle.getDirectoryHandle(sub, { create: true });
          var fileHandle = await subHandle.getFileHandle(String(filename || 'tafsir.txt'), { create: true });
          var writable = await fileHandle.createWritable();
          await writable.write(String(content || ''));
          await writable.close();
          return { ok: true, savedPath: rootDirHandle.name + '/' + sub + '/' + filename };
        } catch (e) {
          return { ok: false, error: e && e.message ? e.message : String(e) };
        }
      },

      fetchTextUrl: async function (url) {
        try {
          var r = await fetch(url);
          return r.ok ? { ok: true, text: await r.text() } : { ok: false, error: 'HTTP ' + r.status };
        } catch (e) {
          return { ok: false, error: e && e.message ? e.message : String(e) };
        }
      },

      // Triggers direct PC browser download of the ZIP file so user can extract it into local HDD folder
      downloadMp3Zip: async function (folderName, zipUrl) {
        if (!zipUrl) return { ok: false, error: 'No ZIP URL for ' + folderName };
        var a = document.createElement('a');
        a.href = zipUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.setAttribute('download', folderName + '_000_versebyverse.zip');
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        var rootLabel = rootDirHandle ? rootDirHandle.name : (legacyFolderName || 'Quran_Player_Data');
        emitter.emit('downloadProgress', {
          status: folderName + ': ZIP Download Started',
          percent: 100,
          detail: 'Extract ZIP into ' + rootLabel + '/' + folderName + '/'
        });

        return {
          ok: true,
          savedPath: 'PC Downloads (extract into ' + rootLabel + '/' + folderName + '/)'
        };
      },

      // Attempts direct saving to linked local PC folder (falls back with clear message if CORS blocks fetch)
      downloadIndividualMp3s: async function (folderName, items) {
        if (!rootDirHandle || !canWriteLocal) {
          return {
            ok: false,
            error: 'Please click "Select Quran_Player_Data" first to link a writable PC folder, or choose ZIP File download mode.'
          };
        }

        cancelDownloadFlag = false;
        var cleanFolder = sanitizeReciter(folderName);
        if (!cleanFolder || !Array.isArray(items)) return { ok: false, error: 'Invalid folder or items.' };

        try {
          var subHandle = await rootDirHandle.getDirectoryHandle(cleanFolder, { create: true });
          audioDirMap[cleanFolder.toLowerCase()] = subHandle;
          audioDirNames[cleanFolder.toLowerCase()] = cleanFolder;

          var total = items.length;
          var saved = 0;
          var skipped = 0;
          var corsBlocked = false;

          for (var i = 0; i < total; i++) {
            if (cancelDownloadFlag) return { ok: false, cancelled: true };
            var it = items[i];
            var fn = sanitizeFilename(it && it.filename);
            var urls = (it && Array.isArray(it.urls)) ? it.urls : [];
            if (!fn || urls.length === 0) continue;

            var exists = await getFileFromHandleCaseInsensitive(subHandle, fn);
            if (exists) {
              skipped++;
              continue;
            }

            var wroteThis = false;
            for (var u = 0; u < urls.length; u++) {
              try {
                var resp = await fetch(urls[u]);
                if (resp.ok) {
                  var buf = await resp.arrayBuffer();
                  if (buf && buf.byteLength > 0) {
                    var fh = await subHandle.getFileHandle(fn, { create: true });
                    var w = await fh.createWritable();
                    await w.write(buf);
                    await w.close();
                    saved++;
                    wroteThis = true;
                    break;
                  }
                }
              } catch (e) {
                corsBlocked = true;
              }
            }

            if (!wroteThis && corsBlocked && saved === 0 && i >= 2) {
              return {
                ok: false,
                error: 'Browser security (CORS) blocked individual MP3 fetch from this host. Please use ZIP File mode (downloads ZIP to your PC) or the Windows EXE app.'
              };
            }

            var pct = total > 0 ? Math.round(((i + 1) * 100) / total) : 100;
            emitter.emit('downloadProgress', {
              status: cleanFolder + ': ' + (i + 1) + '/' + total,
              percent: pct,
              detail: fn + ' (saved: ' + saved + ', skipped: ' + skipped + ')'
            });
          }

          return {
            ok: saved > 0 || skipped > 0,
            savedPath: rootDirHandle.name + '/' + cleanFolder
          };
        } catch (e) {
          return { ok: false, error: 'Failed writing to local PC folder: ' + (e && e.message ? e.message : String(e)) };
        }
      },

      cacheRollingBatch: async function () {
        // On GitHub Pages web mode, local HDD files play directly without re-downloading;
        // full offline audio is saved by downloading ZIPs into the linked PC folder.
        return { ok: false };
      },

      cancelDownload: async function () {
        cancelDownloadFlag = true;
        return { ok: true };
      },

      getCurrentTime: function () { return isNaN(audioEl.currentTime) ? 0 : audioEl.currentTime; },
      getAudioDuration: function () { return isNaN(audioEl.duration) ? 0 : audioEl.duration; },
      onTimeUpdate: function (cb) { emitter.on('timeUpdate', cb); },
      onPlaybackEnded: function (cb) { emitter.on('playbackEnded', cb); },
      onPlaybackError: function (cb) { emitter.on('playbackError', cb); },
      onPermissionRevoked: function (cb) { emitter.on('permissionRevoked', cb); },
      onDownloadProgress: function (cb) { emitter.on('downloadProgress', cb); }
    };
  }

  // Intercept createQuranStorageAdapter ONLY when running in Web Browser mode
  var origCreate = global.createQuranStorageAdapter;
  if (typeof origCreate === 'function') {
    global.createQuranStorageAdapter = function (audioElement) {
      var p = (global.QuranPlatform && typeof global.QuranPlatform.detect === 'function')
        ? global.QuranPlatform.detect()
        : { isWeb: true, isAndroid: false, isWindowsElectron: false };
      if (p && p.isWeb && !p.isAndroid && !p.isWindowsElectron) {
        return createWebLocalHddAdapter(audioElement);
      }
      return origCreate(audioElement);
    };
  }
})(window);