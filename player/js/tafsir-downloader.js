/* ============================================================================
   Standalone Tafsir Downloader & JSON-to-TXT Converter (v1.0.8)
   Update ONLY this file in the future to add new Tafsir sources or JSON schemas.
   ============================================================================ */
(function (global) {
  'use strict';

  // --- Configurable Converter Options (matches Convert_format.py) ---
  var STRIP_HTML = true;
  var STRIP_BRACKETS = false;

  // --- Online Sources (matches dnld_tafseer.py + live QUL/GitHub catalog) ---
  var RAW_GITHUB_BASE = 'https://raw.githubusercontent.com/meibassam/Quran-Data-JSON/main/';
  var TAFSIR_INDEX_URL = RAW_GITHUB_BASE + 'tafsir/index.json';
  var LOCAL_TAFSIR_SUBFOLDER = 'Tafsir';

  // Preloaded Tafsirs from dnld_tafseer.py (always available even before live index loads)
  var DEFAULT_TAFSIR_CATALOG = [
    { id: 'tafseer-ibn-e-kaseer-urdu', name: 'Tafseer Ibn-e-Kaseer (Urdu)', language: 'Urdu', path: 'tafsir/ur/tafseer-ibn-e-kaseer-urdu/' },
    { id: 'tafsir-bayan-ul-quran', name: 'Tafsir Bayan-ul-Quran (Dr. Israr Ahmad)', language: 'Urdu', path: 'tafsir/ur/tafsir-bayan-ul-quran/' },
    { id: 'tafsir-fe-zalul-quran-syed-qatab', name: 'Tafsir Fi Zilal-il-Quran (Syed Qutb)', language: 'Urdu', path: 'tafsir/ur/tafsir-fe-zalul-quran-syed-qatab/' },
    { id: 'tazkiru-quran-ur', name: 'Tazkir-ul-Quran (Urdu)', language: 'Urdu', path: 'tafsir/ur/tazkiru-quran-ur/' },
    { id: 'ur-tafsir-as-saadi-urdu', name: 'Tafsir As-Saadi (Urdu)', language: 'Urdu', path: 'tafsir/ur/ur-tafsir-as-saadi-urdu/' },
    { id: 'hindi-mokhtasar', name: 'Al-Mukhtasar (Hindi)', language: 'Hindi', path: 'tafsir/hi/hindi-mokhtasar/' }
  ];

  var LANG_CODE_MAP = {
    ur: 'Urdu',
    en: 'English',
    ar: 'Arabic',
    hi: 'Hindi',
    bn: 'Bengali',
    id: 'Indonesian',
    tr: 'Turkish',
    fa: 'Persian',
    fr: 'French',
    de: 'German',
    ru: 'Russian',
    es: 'Spanish',
    ml: 'Malayalam',
    ta: 'Tamil',
    ku: 'Kurdish',
    ps: 'Pashto',
    sd: 'Sindhi',
    ms: 'Malay',
    uz: 'Uzbek',
    zh: 'Chinese'
  };

  var bridge = null;
  var tafsirCatalog = [];
  var catalogLoadedLive = false;
  var activeTafsirId = null;
  var cancelRequested = false;

  // ---------------------------------------------------------------------------
  // Text Cleaning (Exact logic from Convert_format.py & dnld_tafseer.py)
  // ---------------------------------------------------------------------------
  function cleanTafsirText(val) {
    if (val === null || val === undefined) return '';
    var text = String(val);

    if (STRIP_HTML) {
      text = text.replace(/<[^>]+>/g, ' ');
    }
    if (STRIP_BRACKETS) {
      text = text.replace(/\[\[/g, ' (').replace(/\]\]/g, ') ');
    }

    // Decode common HTML entities safely
    text = text
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'");

    // Flatten newlines and remove pipe characters so Surah|Ayat|Text stays intact
    text = text.replace(/\r\n|\n|\r/g, ' ');
    text = text.replace(/\|/g, ' ');
    text = text.replace(/\s+/g, ' ').trim();
    return text;
  }

  function extractTextValue(val, fullMap) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string') {
      var trimmed = val.trim();
      // Handle QUL grouped-ayah cross-reference (e.g. "2:2": "2:1")
      if (fullMap && /^\d+:\d+$/.test(trimmed) && fullMap[trimmed] && fullMap[trimmed] !== val) {
        return extractTextValue(fullMap[trimmed], null);
      }
      return val;
    }
    if (typeof val === 'object') {
      if (typeof val.t === 'string') return val.t;
      if (typeof val.text === 'string') return val.text;
      if (typeof val.tafsir === 'string') return val.tafsir;
      if (typeof val.body === 'string') return val.body;
    }
    return String(val);
  }

  // ---------------------------------------------------------------------------
  // Universal Pluggable JSON Parser (Add future JSON formats right here!)
  // Returns sorted array of [surah, ayah, cleanText] tuples.
  // ---------------------------------------------------------------------------
  function parseTafsirJsonToRows(data, fallbackSurah) {
    var rows = [];
    if (!data) return rows;

    // Format A: Array of ayah objects [{ surah, ayah, text/tafsir/t }]
    if (Array.isArray(data)) {
      for (var i = 0; i < data.length; i++) {
        var item = data[i];
        if (!item || typeof item !== 'object') continue;
        var sA = parseInt(item.surah || item.surah_number || item.sura || fallbackSurah, 10);
        var aA = parseInt(item.ayah || item.ayah_number || item.aya || item.verse || item.number, 10);
        var txtA = cleanTafsirText(extractTextValue(item, null));
        if (sA >= 1 && sA <= 114 && aA >= 1 && aA <= 286 && txtA) {
          rows.push([sA, aA, txtA]);
        }
      }
      rows.sort(function (x, y) { return (x[0] - y[0]) || (x[1] - y[1]); });
      return rows;
    }

    if (typeof data !== 'object') return rows;

    // Format B: Surah-by-surah JSON from dnld_tafseer.py: { surah: 4, ayahs: { "1": "..." } | [...] }
    if (data.ayahs) {
      var sNum = parseInt(data.surah || fallbackSurah, 10);
      if (Array.isArray(data.ayahs)) {
        for (var j = 0; j < data.ayahs.length; j++) {
          var aObj = data.ayahs[j];
          if (!aObj || typeof aObj !== 'object') continue;
          var aNumArr = parseInt(aObj.ayah || aObj.ayah_number || aObj.verse || aObj.number, 10);
          var txtArr = cleanTafsirText(extractTextValue(aObj, null));
          if (sNum >= 1 && sNum <= 114 && aNumArr >= 1 && aNumArr <= 286 && txtArr) {
            rows.push([sNum, aNumArr, txtArr]);
          }
        }
      } else if (typeof data.ayahs === 'object') {
        var ayahKeys = Object.keys(data.ayahs);
        for (var k = 0; k < ayahKeys.length; k++) {
          var ak = ayahKeys[k];
          if (!/^\d+$/.test(ak)) continue;
          var aNumObj = parseInt(ak, 10);
          var txtObj = cleanTafsirText(extractTextValue(data.ayahs[ak], data.ayahs));
          if (sNum >= 1 && sNum <= 114 && aNumObj >= 1 && aNumObj <= 286 && txtObj) {
            rows.push([sNum, aNumObj, txtObj]);
          }
        }
      }
      rows.sort(function (x, y) { return (x[0] - y[0]) || (x[1] - y[1]); });
      return rows;
    }

    // Format C: QUL / Usmani flat "surah:ayah" JSON (Convert_format.py)
    //           OR nested full-Quran object { "1": { surah: 1, ayahs: { ... } } }
    var topKeys = Object.keys(data);
    for (var m = 0; m < topKeys.length; m++) {
      var tk = topKeys[m];
      if (tk.indexOf(':') !== -1) {
        var parts = tk.split(':');
        if (parts.length >= 2 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
          var sC = parseInt(parts[0], 10);
          var aC = parseInt(parts[1], 10);
          var txtC = cleanTafsirText(extractTextValue(data[tk], data));
          if (sC >= 1 && sC <= 114 && aC >= 1 && aC <= 286 && txtC) {
            rows.push([sC, aC, txtC]);
          }
        }
      } else if (/^\d+$/.test(tk) && data[tk] && typeof data[tk] === 'object' && data[tk].ayahs) {
        var nested = parseTafsirJsonToRows(data[tk], parseInt(tk, 10));
        for (var n = 0; n < nested.length; n++) rows.push(nested[n]);
      }
    }

    rows.sort(function (x, y) { return (x[0] - y[0]) || (x[1] - y[1]); });
    return rows;
  }

  function rowsToParsedAndTxt(rows) {
    var linesMap = {};
    var txtLines = [];
    for (var i = 0; i < rows.length; i++) {
      var s = rows[i][0];
      var a = rows[i][1];
      var t = rows[i][2];
      if (!t) continue;
      linesMap[s + '|' + a] = t;
      txtLines.push(s + '|' + a + '|' + t);
    }
    return {
      parsed: { lines: linesMap, count: txtLines.length },
      txtContent: txtLines.join('\n')
    };
  }

  function formatTafsirDisplayName(item) {
    if (!item) return 'Tafsir';
    var cleanId = String(item.id || item.name || 'Tafsir').trim();
    return cleanId.replace(/[^A-Za-z0-9._-]+/g, '.').replace(/^\.+|\.+$/g, '') || 'Tafsir';
  }

  function normalizeLangLabel(codeOrName) {
    var raw = String(codeOrName || '').trim();
    if (!raw) return 'Other';
    var low = raw.toLowerCase();
    if (LANG_CODE_MAP[low]) return LANG_CODE_MAP[low];
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }

  function parseLiveCatalogIndex(rawText) {
    var result = [];
    var seen = {};
    function pushEntry(entry) {
      if (!entry || !entry.id || !entry.path) return;
      var key = String(entry.id).toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      var relPath = String(entry.path).replace(/^\/+/, '');
      if (relPath && !relPath.endsWith('/')) relPath += '/';
      result.push({
        id: String(entry.id).trim(),
        name: String(entry.name || entry.title || entry.id).trim(),
        language: normalizeLangLabel(entry.language || entry.lang || (relPath.split('/')[1] || '')),
        path: relPath
      });
    }

    // Always put the 6 dnld_tafseer.py Tafsirs first
    for (var d = 0; d < DEFAULT_TAFSIR_CATALOG.length; d++) {
      pushEntry(DEFAULT_TAFSIR_CATALOG[d]);
    }

    try {
      var parsed = JSON.parse(rawText);
      var arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.tafsirs) ? parsed.tafsirs : (Array.isArray(parsed.items) ? parsed.items : null));
      if (arr) {
        for (var i = 0; i < arr.length; i++) {
          var it = arr[i];
          if (!it || typeof it !== 'object') continue;
          var tid = it.id || it.slug || it.identifier || '';
          var lang = it.language_code || it.lang || it.language || '';
          var p = it.path || it.dir || (lang && tid ? ('tafsir/' + lang + '/' + tid + '/') : '');
          pushEntry({ id: tid, name: it.name || it.title || tid, language: lang, path: p });
        }
      } else if (parsed && typeof parsed === 'object') {
        Object.keys(parsed).forEach(function (k) {
          var v = parsed[k];
          if (Array.isArray(v)) {
            for (var x = 0; x < v.length; x++) {
              var sub = v[x];
              if (typeof sub === 'string') {
                pushEntry({ id: sub, name: sub, language: k, path: 'tafsir/' + k + '/' + sub + '/' });
              } else if (sub && typeof sub === 'object') {
                var sid = sub.id || sub.slug || '';
                var sp = sub.path || ('tafsir/' + k + '/' + sid + '/');
                pushEntry({ id: sid, name: sub.name || sub.title || sid, language: sub.language || k, path: sp });
              }
            }
          } else if (v && typeof v === 'object') {
            var oid = v.id || k;
            var olang = v.language || v.lang || '';
            var op = v.path || (olang ? ('tafsir/' + olang + '/' + oid + '/') : '');
            pushEntry({ id: oid, name: v.name || v.title || oid, language: olang, path: op });
          }
        });
      }
    } catch (e) {}

    return result;
  }

  // ---------------------------------------------------------------------------
  // Save Converted .txt Locally (Quran_Player_Data/Tafsir/) + Offline IndexedDB
  // ---------------------------------------------------------------------------
  async function saveConvertedTafsirEverywhere(displayName, rows, meta) {
    var built = rowsToParsedAndTxt(rows);
    if (built.parsed.count === 0) {
      throw new Error('No valid Surah/Ayah entries found in Tafsir JSON.');
    }

    // 1. Register in app's offline IndexedDB (immediate use in Display 1 & Display 2)
    if (global.CustomTranslations && typeof global.CustomTranslations.addOrUpdateTranslation === 'function') {
      await global.CustomTranslations.addOrUpdateTranslation(displayName, built.parsed, meta);
    }

    // 2. Save converted Surah|Ayat|Text .txt into local Quran_Player_Data/Tafsir/ folder
    var savedFilePath = '';
    var sa = bridge && bridge.storageAdapter;
    if (sa && typeof sa.saveDataTextFile === 'function') {
      try {
        var saveRes = await sa.saveDataTextFile(LOCAL_TAFSIR_SUBFOLDER, displayName + '.txt', built.txtContent);
        if (saveRes && saveRes.ok && saveRes.savedPath) {
          savedFilePath = saveRes.savedPath;
        }
      } catch (e) {}
    }

    return { count: built.parsed.count, savedPath: savedFilePath };
  }

  // ---------------------------------------------------------------------------
  // Local .json File Import (called from Add Trans/Tafsir button)
  // ---------------------------------------------------------------------------
  function importLocalJsonFile(file) {
    if (!file || !bridge) return;
    var baseName = String(file.name || 'Custom.Tafsir').replace(/\.json$/i, '').trim() || 'Custom.Tafsir';
    var reader = new FileReader();
    reader.onload = async function (ev) {
      try {
        var data = JSON.parse(String(ev.target.result || ''));
        var rows = parseTafsirJsonToRows(data, 1);
        if (rows.length === 0) {
          bridge.showQuranStatus('No valid Ayah entries found in "' + file.name + '".', true);
          return;
        }
        var res = await saveConvertedTafsirEverywhere(baseName, rows, { source: 'tafsir-json' });
        var loc = res.savedPath ? (' & saved ' + res.savedPath) : '';
        bridge.showQuranStatus('Converted "' + baseName + '" (' + res.count + ' ayahs)' + loc + '!', false);
      } catch (err) {
        bridge.showQuranStatus('Invalid Tafsir JSON: ' + (err && err.message ? err.message : String(err)), true);
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  // ---------------------------------------------------------------------------
  // Download Tafsir Modal UI & Surah 1..114 Fetcher
  // ---------------------------------------------------------------------------
  function setTafsirStatus(msg, isError) {
    var el = document.getElementById('tafsirStatusMsg');
    if (!el) return;
    if (!msg) {
      el.classList.add('hidden');
      return;
    }
    el.textContent = msg;
    el.classList.remove('hidden', 'text-emerald-400', 'text-rose-400');
    el.classList.add(isError ? 'text-rose-400' : 'text-emerald-400');
  }

  function setTafsirProgress(visible, label, pct) {
    var box = document.getElementById('tafsirProgressBox');
    var lbl = document.getElementById('tafsirProgressLabel');
    var pctEl = document.getElementById('tafsirProgressPct');
    var bar = document.getElementById('tafsirProgressBar');
    if (!box) return;
    if (!visible) {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    var clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    if (lbl) lbl.textContent = label || 'Downloading...';
    if (pctEl) pctEl.textContent = clamped + '%';
    if (bar) bar.style.width = clamped + '%';
  }

  function populateTafsirLangFilter() {
    var sel = document.getElementById('tafsirLangFilter');
    if (!sel || !bridge) return;
    var prev = sel.value || 'ALL';
    var langSet = {};
    var langs = [];
    for (var i = 0; i < tafsirCatalog.length; i++) {
      var l = tafsirCatalog[i].language || 'Other';
      if (!langSet[l]) { langSet[l] = true; langs.push(l); }
    }
    langs.sort(function (a, b) { return a.localeCompare(b); });

    var esc = bridge.escapeHtml;
    var html = '<option value="ALL">All Languages (' + tafsirCatalog.length + ')</option>';
    for (var j = 0; j < langs.length; j++) {
      html += '<option value="' + esc(langs[j]) + '">' + esc(langs[j]) + '</option>';
    }
    sel.innerHTML = html;
    sel.value = langSet[prev] ? prev : 'ALL';
  }

  function renderTafsirList() {
    var listEl = document.getElementById('tafsirListContainer');
    if (!listEl || !bridge) return;

    var langSel = document.getElementById('tafsirLangFilter');
    var searchInp = document.getElementById('tafsirSearchInput');
    var selectedLang = langSel ? langSel.value : 'ALL';
    var q = searchInp ? searchInp.value.trim().toLowerCase() : '';

    var filtered = tafsirCatalog.filter(function (item) {
      if (selectedLang !== 'ALL' && item.language !== selectedLang) return false;
      if (q) {
        var hay = (item.language + ' ' + item.name + ' ' + item.id).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="text-xs text-slate-400 p-3 text-center">No matching Tafsirs found.</div>';
      return;
    }

    var esc = bridge.escapeHtml;
    var isInstalledFn = (global.CustomTranslations && global.CustomTranslations.isInstalled)
      ? global.CustomTranslations.isInstalled
      : function () { return false; };

    var rows = [];
    for (var i = 0; i < filtered.length; i++) {
      var item = filtered[i];
      var dispName = formatTafsirDisplayName(item);
      var saved = isInstalledFn(dispName);
      var isBusy = activeTafsirId === item.id;

      var btnHtml;
      if (isBusy) {
        btnHtml = '<button type="button" disabled class="bg-amber-700/80 text-amber-100 px-2.5 py-1 rounded text-[11px] font-bold shrink-0">Downloading...</button>';
      } else if (saved) {
        btnHtml = '<button type="button" data-tafsir-idx="' + i + '" class="btn-tafsir-dl bg-slate-700 hover:bg-slate-600 text-emerald-300 border border-emerald-700/50 px-2.5 py-1 rounded text-[11px] font-bold shrink-0" title="Saved locally & offline (tap to re-download)">Saved</button>';
      } else {
        btnHtml = '<button type="button" data-tafsir-idx="' + i + '" class="btn-tafsir-dl bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded text-[11px] font-bold shrink-0">Download</button>';
      }

      rows.push(
        '<div class="flex items-center justify-between gap-2 p-2 bg-[#1e293b] border border-slate-700 rounded-lg">' +
        '<div class="min-w-0 flex-1">' +
        '<div class="flex items-center gap-1.5 min-w-0">' +
        '<span class="text-[10px] font-bold text-amber-300 bg-amber-900/30 px-1.5 py-0.5 rounded shrink-0">' + esc(item.language) + '</span>' +
        '<span class="text-xs font-bold text-white truncate">' + esc(item.name) + '</span>' +
        '</div>' +
        '<div class="text-[10px] font-mono text-slate-400 truncate mt-0.5">File: Tafsir/' + esc(dispName) + '.txt</div>' +
        '</div>' +
        btnHtml +
        '</div>'
      );
    }

    listEl.innerHTML = rows.join('');
    var btns = listEl.querySelectorAll('.btn-tafsir-dl');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        var idx = parseInt(this.getAttribute('data-tafsir-idx'), 10);
        if (!isNaN(idx) && filtered[idx]) {
          downloadTafsirItem(filtered[idx]);
        }
      });
    }
  }

  async function loadTafsirCatalog(forceRefresh) {
    if (catalogLoadedLive && !forceRefresh && tafsirCatalog.length > 0) {
      populateTafsirLangFilter();
      renderTafsirList();
      return;
    }

    if (tafsirCatalog.length === 0) {
      tafsirCatalog = DEFAULT_TAFSIR_CATALOG.slice();
    }
    populateTafsirLangFilter();
    renderTafsirList();

    var sa = bridge && bridge.storageAdapter;
    if (!sa || typeof sa.fetchTextUrl !== 'function') return;

    setTafsirStatus('Checking live Tafsir catalog...', false);
    try {
      var res = await sa.fetchTextUrl(TAFSIR_INDEX_URL);
      if (res && res.ok && res.text) {
        var parsed = parseLiveCatalogIndex(res.text);
        if (parsed.length > DEFAULT_TAFSIR_CATALOG.length) {
          tafsirCatalog = parsed;
          catalogLoadedLive = true;
          populateTafsirLangFilter();
          renderTafsirList();
          setTafsirStatus('Loaded ' + tafsirCatalog.length + ' Tafsirs (6 featured + live catalog).', false);
          return;
        }
      }
      setTafsirStatus('Ready: ' + tafsirCatalog.length + ' Tafsirs available.', false);
    } catch (e) {
      setTafsirStatus('Ready: ' + tafsirCatalog.length + ' Tafsirs available.', false);
    }
  }

  async function fetchSingleSurahJson(sa, relPath, surahNum) {
    var sPad = String(surahNum).padStart(3, '0');
    var names = [surahNum + '.json', sPad + '.json'];
    for (var i = 0; i < names.length; i++) {
      if (cancelRequested) return null;
      var url = RAW_GITHUB_BASE + relPath + names[i];
      try {
        var res = await sa.fetchTextUrl(url);
        if (res && res.ok && res.text) {
          return JSON.parse(res.text);
        }
      } catch (e) {}
    }
    return null;
  }

  async function downloadTafsirItem(item) {
    if (activeTafsirId) return;
    var sa = bridge && bridge.storageAdapter;
    if (!sa || typeof sa.fetchTextUrl !== 'function') {
      setTafsirStatus('Downloader unavailable on this platform.', true);
      return;
    }

    var dispName = formatTafsirDisplayName(item);
    activeTafsirId = item.id;
    cancelRequested = false;

    var btnCancel = document.getElementById('btnCancelTafsirDl');
    if (btnCancel) btnCancel.classList.remove('hidden');
    renderTafsirList();
    setTafsirProgress(true, dispName + ': Downloading Surah 0/114...', 0);
    setTafsirStatus('Downloading ' + item.name + ' (114 Surahs)...', false);

    try {
      var allRows = [];
      var okSurahs = 0;
      var batchSize = 6;

      for (var start = 1; start <= 114; start += batchSize) {
        if (cancelRequested) break;
        var batchNums = [];
        for (var s = start; s < start + batchSize && s <= 114; s++) {
          batchNums.push(s);
        }

        var batchResults = await Promise.all(batchNums.map(function (sNum) {
          return fetchSingleSurahJson(sa, item.path, sNum).then(function (jsonObj) {
            return { surah: sNum, data: jsonObj };
          });
        }));

        for (var r = 0; r < batchResults.length; r++) {
          if (batchResults[r] && batchResults[r].data) {
            okSurahs++;
            var sRows = parseTafsirJsonToRows(batchResults[r].data, batchResults[r].surah);
            for (var k = 0; k < sRows.length; k++) {
              allRows.push(sRows[k]);
            }
          }
        }

        var doneUpTo = Math.min(114, start + batchSize - 1);
        setTafsirProgress(true, dispName + ': Surah ' + doneUpTo + '/114 (' + allRows.length + ' ayahs)', Math.round((doneUpTo / 114) * 100));
      }

      if (cancelRequested) {
        setTafsirProgress(false);
        setTafsirStatus('Download cancelled.', true);
        return;
      }

      if (allRows.length === 0) {
        setTafsirProgress(false);
        setTafsirStatus('Could not download Tafsir JSON files for "' + item.id + '". Check internet connection.', true);
        return;
      }

      allRows.sort(function (x, y) { return (x[0] - y[0]) || (x[1] - y[1]); });
      setTafsirProgress(true, dispName + ': Converting & saving locally...', 99);

      var saved = await saveConvertedTafsirEverywhere(dispName, allRows, {
        language: item.language,
        translator: item.name,
        transID: 'tafsir.' + item.id,
        source: 'tafsir'
      });

      setTafsirProgress(true, dispName + ': Complete!', 100);
      var locMsg = saved.savedPath ? (' | Local file: ' + saved.savedPath) : '';
      setTafsirStatus('Saved "' + dispName + '" (' + saved.count + ' ayahs from ' + okSurahs + '/114 surahs)' + locMsg, false);
      if (bridge && typeof bridge.showQuranStatus === 'function') {
        bridge.showQuranStatus('Saved Tafsir "' + dispName + '" (' + saved.count + ' ayahs) offline.', false);
      }
    } catch (e) {
      setTafsirProgress(false);
      setTafsirStatus('Tafsir download error: ' + (e && e.message ? e.message : String(e)), true);
    } finally {
      activeTafsirId = null;
      if (btnCancel) btnCancel.classList.add('hidden');
      renderTafsirList();
    }
  }

  function bindUiEvents() {
    var btnOpen = document.getElementById('btnOpenTafsirModal');
    if (btnOpen && !btnOpen._boundV8) {
      btnOpen._boundV8 = true;
      btnOpen.addEventListener('click', function () {
        var modal = document.getElementById('tafsirModal');
        if (modal) modal.classList.remove('hidden');
        setTafsirProgress(false);
        loadTafsirCatalog(false);
      });
    }

    var btnClose = document.getElementById('btnCloseTafsirModal');
    if (btnClose && !btnClose._boundV8) {
      btnClose._boundV8 = true;
      btnClose.addEventListener('click', function () {
        if (activeTafsirId) {
          setTafsirStatus('Download is running. Tap Cancel first to stop.', true);
          return;
        }
        var modal = document.getElementById('tafsirModal');
        if (modal) modal.classList.add('hidden');
      });
    }

    var btnRefresh = document.getElementById('btnRefreshTafsirCatalog');
    if (btnRefresh && !btnRefresh._boundV8) {
      btnRefresh._boundV8 = true;
      btnRefresh.addEventListener('click', function () {
        loadTafsirCatalog(true);
      });
    }

    var btnCancel = document.getElementById('btnCancelTafsirDl');
    if (btnCancel && !btnCancel._boundV8) {
      btnCancel._boundV8 = true;
      btnCancel.addEventListener('click', function () {
        cancelRequested = true;
        setTafsirStatus('Cancelling download...', true);
      });
    }

    var langSel = document.getElementById('tafsirLangFilter');
    if (langSel && !langSel._boundV8) {
      langSel._boundV8 = true;
      langSel.addEventListener('change', renderTafsirList);
    }

    var searchInp = document.getElementById('tafsirSearchInput');
    if (searchInp && !searchInp._boundV8) {
      searchInp._boundV8 = true;
      searchInp.addEventListener('input', renderTafsirList);
    }
  }

  global.TafsirDownloader = {
    init: function (appBridge) {
      bridge = appBridge;
      bindUiEvents();
    },
    importLocalJsonFile: importLocalJsonFile,
    parseTafsirJsonToRows: parseTafsirJsonToRows,
    cleanTafsirText: cleanTafsirText,
    renderTafsirList: renderTafsirList
  };
})(window);