(function (global) {
  'use strict';

  var CUSTOM_TRANS_DB_KEY = 'customTranslationsV1';
  var TANZIL_PAGE_URL = 'https://tanzil.net/trans/';

  // Curated fallback Tanzil.net catalog (used automatically if live page parsing is unavailable)
  var FALLBACK_TANZIL_CATALOG = [
    { language: 'Urdu', name: 'Maududi', translator: 'Abul A\'ala Maududi', id: 'ur.maududi' },
    { language: 'Urdu', name: 'Ahmed Raza Khan', translator: 'Ahmed Raza Khan', id: 'ur.kanzuliman' },
    { language: 'Urdu', name: 'Ahmed Ali', translator: 'Ahmed Ali', id: 'ur.ahmedali' },
    { language: 'Urdu', name: 'Jalandhry', translator: 'Fateh Muhammad Jalandhry', id: 'ur.jalandhry' },
    { language: 'Urdu', name: 'Tahir ul Qadri', translator: 'Tahir ul Qadri', id: 'ur.qadri' },
    { language: 'Urdu', name: 'Jawadi', translator: 'Syed Zeeshan Haider Jawadi', id: 'ur.jawadi' },
    { language: 'Urdu', name: 'Junagarhi', translator: 'Muhammad Junagarhi', id: 'ur.junagarhi' },
    { language: 'Urdu', name: 'Najafi', translator: 'Muhammad Hussain Najafi', id: 'ur.najafi' },
    { language: 'English', name: 'Saheeh International', translator: 'Saheeh International', id: 'en.sahih' },
    { language: 'English', name: 'Pickthall', translator: 'Mohammed Marmaduke William Pickthall', id: 'en.pickthall' },
    { language: 'English', name: 'Yusuf Ali', translator: 'Abdullah Yusuf Ali', id: 'en.yusufali' },
    { language: 'English', name: 'Hilali & Khan', translator: 'Muhammad Taqi-ud-Din al-Hilali and Muhammad Muhsin Khan', id: 'en.hilali' },
    { language: 'English', name: 'Maududi', translator: 'Abul Ala Maududi', id: 'en.maududi' },
    { language: 'English', name: 'Mubarakpuri', translator: 'Safi-ur-Rahman al-Mubarakpuri', id: 'en.mubarakpuri' },
    { language: 'English', name: 'Ahmed Ali', translator: 'Ahmed Ali', id: 'en.ahmedali' },
    { language: 'English', name: 'Ahmed Raza Khan', translator: 'Ahmed Raza Khan', id: 'en.ahmedraza' },
    { language: 'English', name: 'Arberry', translator: 'A. J. Arberry', id: 'en.arberry' },
    { language: 'English', name: 'Daryabadi', translator: 'Abdul Majid Daryabadi', id: 'en.daryabadi' },
    { language: 'English', name: 'Itani', translator: 'Talal Itani', id: 'en.itani' },
    { language: 'English', name: 'Qarai', translator: 'Ali Quli Qarai', id: 'en.qarai' },
    { language: 'English', name: 'Qaribullah & Darwish', translator: 'Hasan al-Fatih Qaribullah and Ahmad Darwish', id: 'en.qaribullah' },
    { language: 'English', name: 'Sarwar', translator: 'Muhammad Sarwar', id: 'en.sarwar' },
    { language: 'English', name: 'Shakir', translator: 'Mohammad Habib Shakir', id: 'en.shakir' },
    { language: 'English', name: 'Wahiduddin Khan', translator: 'Wahiduddin Khan', id: 'en.wahiduddin' },
    { language: 'English', name: 'Transliteration', translator: 'English Transliteration', id: 'en.transliteration' },
    { language: 'Hindi', name: 'Farooq Khan & Ahmed', translator: 'Muhammad Farooq Khan and Muhammad Ahmed', id: 'hi.hindi' },
    { language: 'Hindi', name: 'Farooq Khan & Nadwi', translator: 'Suhel Farooq Khan and Saifur Rahman Nadwi', id: 'hi.farooq' },
    { language: 'Arabic', name: 'Tafsir al-Jalalayn', translator: 'Jalal ad-Din al-Mahalli and Jalal ad-Din as-Suyuti', id: 'ar.jalalayn' },
    { language: 'Arabic', name: 'Tafsir al-Muyassar', translator: 'King Fahad Quran Complex', id: 'ar.muyassar' },
    { language: 'Bengali', name: 'Zohurul Hoque', translator: 'Zohurul Hoque', id: 'bn.hoque' },
    { language: 'Bengali', name: 'Muhiuddin Khan', translator: 'Muhiuddin Khan', id: 'bn.bengali' },
    { language: 'Indonesian', name: 'Bahasa Indonesia', translator: 'Indonesian Ministry of Religious Affairs', id: 'id.indonesian' },
    { language: 'Indonesian', name: 'Quraish Shihab', translator: 'Muhammad Quraish Shihab et al.', id: 'id.muntakhab' },
    { language: 'Indonesian', name: 'Tafsir Jalalayn', translator: 'Jalal ad-Din al-Mahalli and Jalal ad-Din as-Suyuti', id: 'id.jalalayn' },
    { language: 'Malay', name: 'Basmeih', translator: 'Abdullah Muhammad Basmeih', id: 'ms.basmeih' },
    { language: 'Malayalam', name: 'Abdul Hameed & Parappoor', translator: 'Cheriyamundam Abdul Hameed and Kunhi Mohammed Parappoor', id: 'ml.abdulhameed' },
    { language: 'Malayalam', name: 'Karakunnu & Elayavoor', translator: 'Muhammad Karakunnu and Vanidas Elayavoor', id: 'ml.karakunnu' },
    { language: 'Pashto', name: 'Abdulwali', translator: 'Abdulwali Khan', id: 'ps.abdulwali' },
    { language: 'Persian', name: 'Ansarian', translator: 'Hussain Ansarian', id: 'fa.ansarian' },
    { language: 'Persian', name: 'Ayati', translator: 'AbdolMohammad Ayati', id: 'fa.ayati' },
    { language: 'Persian', name: 'Makarem Shirazi', translator: 'Naser Makarem Shirazi', id: 'fa.makarem' },
    { language: 'Persian', name: 'Fooladvand', translator: 'Mohammad Mahdi Fooladvand', id: 'fa.fooladvand' },
    { language: 'Sindhi', name: 'Amroti', translator: 'Taj Mehmood Amroti', id: 'sd.amroti' },
    { language: 'Turkish', name: 'Diyanet Isleri', translator: 'Diyanet Isleri', id: 'tr.diyanet' },
    { language: 'Turkish', name: 'Diyanet Vakfi', translator: 'Diyanet Vakfi', id: 'tr.vakfi' },
    { language: 'Turkish', name: 'Elmalili Hamdi Yazir', translator: 'Elmalili Hamdi Yazir', id: 'tr.yazir' },
    { language: 'French', name: 'Hamidullah', translator: 'Muhammad Hamidullah', id: 'fr.hamidullah' },
    { language: 'German', name: 'Bubenheim & Elyas', translator: 'A. S. F. Bubenheim and N. Elyas', id: 'de.bubenheim' },
    { language: 'Russian', name: 'Kuliev', translator: 'Elmir Kuliev', id: 'ru.kuliev' },
    { language: 'Spanish', name: 'Cortes', translator: 'Julio Cortes', id: 'es.cortes' },
    { language: 'Spanish', name: 'Garcia', translator: 'Muhammad Isa Garcia', id: 'es.garcia' },
    { language: 'Tamil', name: 'Jan Trust', translator: 'Jan Trust Foundation', id: 'ta.tamil' },
    { language: 'Chinese', name: 'Ma Jian', translator: 'Ma Jian', id: 'zh.jian' },
    { language: 'Uzbek', name: 'Muhammad Sodik', translator: 'Muhammad Sodik Muhammad Yusuf', id: 'uz.sodik' }
  ];

  var RTL_LANGUAGES = ['arabic', 'urdu', 'persian', 'farsi', 'pashto', 'sindhi', 'kurdish', 'uyghur', 'divehi', 'hebrew'];

  var bridge = null;
  var customTranslations = {}; // { "Urdu.Dr.Israr": { name, language, translator, transID, source, rtl, isUrdu, count, lines: { "1|1": "..." } } }
  var tanzilCatalog = [];
  var catalogLoadedFromLive = false;
  var activeDownloadId = null;

  function toDotToken(str) {
    return String(str || '')
      .replace(/['`\u2018\u2019]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
  }

  // Option B dot-style naming: e.g. Urdu.Abul.Aala.Maududi, English.Pickthall, Urdu.Dr.Israr
  function buildDotTransName(language, name, translator, transID) {
    var langPart = toDotToken(language) || 'Custom';
    var asciiName = toDotToken(name);
    var asciiTranslator = toDotToken(translator);
    var suffix = '';

    if (asciiName.length >= 3) {
      suffix = asciiName;
    } else if (asciiTranslator.length >= 3) {
      var words = asciiTranslator.split('.').filter(Boolean);
      suffix = words.slice(0, 3).join('.');
    } else if (transID && transID.indexOf('.') !== -1) {
      suffix = toDotToken(transID.split('.').slice(1).join('.'));
    } else {
      suffix = 'Trans';
    }

    if (suffix.toLowerCase().indexOf(langPart.toLowerCase() + '.') === 0) {
      return suffix;
    }
    return langPart + '.' + suffix;
  }

  function detectDirectionAndScript(name, language, linesMap) {
    var lowerName = String(name || '').toLowerCase();
    var lowerLang = String(language || '').toLowerCase();
    var sample = '';
    var keys = Object.keys(linesMap || {});
    for (var i = 0; i < Math.min(keys.length, 8); i++) {
      sample += ' ' + String(linesMap[keys[i]] || '');
    }

    // Urdu-specific Unicode characters: teh marbuta goal / tteh / ddal / rreh / noon ghunna / do chashmee he / heh goal / yeh barree
    var hasUrduChars = /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2]/.test(sample);
    var hasArabicScript = /[\u0600-\u06FF\u0750-\u077F\u0780-\u07BF]/.test(sample);

    var isUrdu = lowerLang === 'urdu' ||
      lowerName.indexOf('urdu') !== -1 ||
      lowerName.indexOf('urd.') === 0 ||
      lowerName.indexOf('.urd.') !== -1 ||
      hasUrduChars;

    var isRtl = isUrdu || hasArabicScript;
    if (!isRtl) {
      for (var r = 0; r < RTL_LANGUAGES.length; r++) {
        if (lowerLang === RTL_LANGUAGES[r] || lowerName.indexOf(RTL_LANGUAGES[r]) !== -1) {
          isRtl = true;
          break;
        }
      }
    }

    return { rtl: isRtl, isUrdu: isUrdu };
  }

  // Parses Surah|Ayat|Text lines (also gracefully handles plain sequential 6236-line Tanzil text)
  function parseTranslationTxt(rawText) {
    var map = {};
    if (!rawText) return { lines: map, count: 0 };

    var text = String(rawText).replace(/^\uFEFF/, '');
    var rawLines = text.split(/\r?\n/);
    var pipeCount = 0;
    var plainLines = [];

    for (var i = 0; i < rawLines.length; i++) {
      var line = rawLines[i].trim();
      if (!line || line.charAt(0) === '#') continue;

      var p1 = line.indexOf('|');
      if (p1 > 0) {
        var p2 = line.indexOf('|', p1 + 1);
        if (p2 > p1) {
          var sNum = parseInt(line.slice(0, p1).trim(), 10);
          var aNum = parseInt(line.slice(p1 + 1, p2).trim(), 10);
          var body = line.slice(p2 + 1).trim();
          if (sNum >= 1 && sNum <= 114 && aNum >= 1 && aNum <= 286 && body.length > 0) {
            map[sNum + '|' + aNum] = body;
            pipeCount++;
            continue;
          }
        }
      }
      plainLines.push(line);
    }

    if (pipeCount > 0) {
      return { lines: map, count: pipeCount };
    }

    // Fallback: sequential plain text without aya numbers (if matching 6236 ayahs)
    var ayatCounts = (bridge && bridge.AYAT_COUNTS) ? bridge.AYAT_COUNTS : null;
    if (ayatCounts && plainLines.length >= 6000) {
      var idx = 0;
      var seqCount = 0;
      for (var s = 1; s <= 114 && idx < plainLines.length; s++) {
        var maxA = ayatCounts[s] || 0;
        for (var a = 1; a <= maxA && idx < plainLines.length; a++) {
          map[s + '|' + a] = plainLines[idx++];
          seqCount++;
        }
      }
      return { lines: map, count: seqCount };
    }

    return { lines: map, count: 0 };
  }

  // --- IndexedDB Persistence (reuses existing QuranPlayerDB / quranStore) ---
  async function loadAllFromDB() {
    if (!bridge || typeof bridge.openQuranDB !== 'function') return {};
    try {
      var db = await bridge.openQuranDB();
      var stored = await new Promise(function (resolve, reject) {
        var tx = db.transaction(bridge.QURAN_IDB_STORE, 'readonly');
        var req = tx.objectStore(bridge.QURAN_IDB_STORE).get(CUSTOM_TRANS_DB_KEY);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
      if (!stored) return {};
      var parsed = (typeof stored === 'string') ? JSON.parse(stored) : stored;
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      console.warn('[CustomTranslations] Failed reading IndexedDB:', e);
      return {};
    }
  }

  async function saveAllToDB() {
    if (!bridge || typeof bridge.openQuranDB !== 'function') return false;
    var db = await bridge.openQuranDB();
    var payload = JSON.stringify(customTranslations);
    return await new Promise(function (resolve, reject) {
      var tx = db.transaction(bridge.QURAN_IDB_STORE, 'readwrite');
      var req = tx.objectStore(bridge.QURAN_IDB_STORE).put(payload, CUSTOM_TRANS_DB_KEY);
      req.onsuccess = function () { resolve(true); };
      req.onerror = function () { reject(req.error || new Error('Failed to save custom translations')); };
    });
  }

  // --- Sync Custom Translations with App Dropdowns, textDB, LANG_LABELS, LANG_OPTIONS ---
  function reapplyToTextDB() {
    if (!bridge) return;
    var textDB = bridge.getTextDB();
    var labels = bridge.LANG_LABELS;
    var options = bridge.LANG_OPTIONS;

    // Remove stale custom keys from LANG_LABELS / LANG_OPTIONS first
    var builtInSet = bridge.BUILTIN_LANG_SET;
    for (var i = options.length - 1; i >= 0; i--) {
      var k = options[i];
      if (!builtInSet[k] && !customTranslations[k]) {
        options.splice(i, 1);
        delete labels[k];
        delete textDB[k];
      }
    }

    var customKeys = Object.keys(customTranslations).sort(function (a, b) {
      return a.localeCompare(b);
    });

    for (var j = 0; j < customKeys.length; j++) {
      var key = customKeys[j];
      var entry = customTranslations[key];
      if (!entry || !entry.lines) continue;
      textDB[key] = entry.lines;
      labels[key] = entry.name || key;
      if (options.indexOf(key) === -1) {
        options.push(key);
      }
    }

    syncDropdownOptions();
  }

  function syncDropdownOptions() {
    if (!bridge) return;
    var appCfg = bridge.appConfig;
    var customKeys = Object.keys(customTranslations).sort(function (a, b) {
      return a.localeCompare(b);
    });

    ['topLangSelect', 'bottomLangSelect'].forEach(function (selectId) {
      var sel = document.getElementById(selectId);
      if (!sel) return;

      // Remove existing dynamic options
      var oldCustom = sel.querySelectorAll('option[data-custom-trans="1"]');
      for (var i = 0; i < oldCustom.length; i++) {
        oldCustom[i].remove();
      }

      // Insert custom translations right before "Show All"
      var showAllOpt = sel.querySelector('option[value="Show All"]');
      for (var j = 0; j < customKeys.length; j++) {
        var key = customKeys[j];
        var opt = document.createElement('option');
        opt.value = key;
        opt.textContent = customTranslations[key].name || key;
        opt.setAttribute('data-custom-trans', '1');
        if (showAllOpt) {
          sel.insertBefore(opt, showAllOpt);
        } else {
          sel.appendChild(opt);
        }
      }
    });

    // If a previously selected custom translation was deleted, fall back safely
    if (appCfg.topPanelLang !== 'Show All' && !bridge.LANG_LABELS[appCfg.topPanelLang]) {
      appCfg.topPanelLang = 'Arabic';
    }
    if (appCfg.bottomPanelLang !== 'Show All' && !bridge.LANG_LABELS[appCfg.bottomPanelLang]) {
      appCfg.bottomPanelLang = 'Urdu';
    }
  }

  function renderInstalledCustomList() {
    var container = document.getElementById('customTransList');
    if (!container) return;
    var keys = Object.keys(customTranslations).sort(function (a, b) {
      return a.localeCompare(b);
    });

    if (keys.length === 0) {
      container.classList.add('hidden');
      container.innerHTML = '';
      return;
    }

    container.classList.remove('hidden');
    var esc = bridge.escapeHtml;
    var html = '<div class="text-[11px] text-slate-400 font-semibold">Added Translations (' + keys.length + '):</div>';
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var item = customTranslations[key];
      var srcTag = item.source === 'tanzil' ? 'Tanzil' : ((item.source === 'tafsir' || item.source === 'tafsir-json') ? 'Tafsir' : '.txt');
      html += '<div class="flex items-center justify-between gap-2 bg-[#1e293b] border border-slate-700 rounded px-2 py-1 text-xs">' +
        '<div class="min-w-0 flex-1 truncate">' +
        '<span class="text-white font-semibold">' + esc(item.name || key) + '</span> ' +
        '<span class="text-[10px] font-mono text-slate-400">(' + (item.count || 0) + ' ayahs, ' + srcTag + ')</span>' +
        '</div>' +
        '<button type="button" data-remove-trans="' + esc(key) + '" class="btn-remove-custom-trans bg-rose-700 hover:bg-rose-600 text-white px-2 py-0.5 rounded text-[11px] font-bold shrink-0">Remove</button>' +
        '</div>';
    }
    container.innerHTML = html;

    var btns = container.querySelectorAll('.btn-remove-custom-trans');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        var targetKey = this.getAttribute('data-remove-trans');
        if (targetKey) removeTranslation(targetKey);
      });
    }
  }

  async function addOrUpdateTranslation(name, parsedObj, meta) {
    var cleanName = String(name || '').trim();
    if (!cleanName) return false;
    var dirInfo = detectDirectionAndScript(cleanName, meta && meta.language, parsedObj.lines);
    customTranslations[cleanName] = {
      name: cleanName,
      language: (meta && meta.language) || '',
      translator: (meta && meta.translator) || '',
      transID: (meta && meta.transID) || '',
      source: (meta && meta.source) || 'local',
      rtl: dirInfo.rtl,
      isUrdu: dirInfo.isUrdu,
      count: parsedObj.count,
      lines: parsedObj.lines
    };
    await saveAllToDB();
    reapplyToTextDB();
    renderInstalledCustomList();
    if (bridge && typeof bridge.renderUI === 'function') bridge.renderUI();
    return true;
  }

  async function removeTranslation(nameKey) {
    if (!customTranslations[nameKey]) return;
    delete customTranslations[nameKey];
    await saveAllToDB();
    reapplyToTextDB();
    if (bridge) {
      bridge.saveConfig();
      bridge.renderUI();
      bridge.showQuranStatus('Removed translation "' + nameKey + '".', false);
    }
    renderInstalledCustomList();
    renderTanzilList();
    if (global.TafsirDownloader && typeof global.TafsirDownloader.renderTafsirList === 'function') global.TafsirDownloader.renderTafsirList();
  }

  // --- Local .txt File Import ("Add Trans") ---
  function handleLocalTxtSelected(file) {
    if (!file) return;
    if (/\.json$/i.test(String(file.name || '')) && global.TafsirDownloader && typeof global.TafsirDownloader.importLocalJsonFile === 'function') {
      global.TafsirDownloader.importLocalJsonFile(file);
      return;
    }
    var baseName = String(file.name || 'Custom.Trans').replace(/\.txt$/i, '').trim() || 'Custom.Trans';
    var reader = new FileReader();
    reader.onload = async function (ev) {
      try {
        var parsed = parseTranslationTxt(String(ev.target.result || ''));
        if (parsed.count === 0) {
          bridge.showQuranStatus('No valid "Surah|Ayat|Text" lines found in "' + file.name + '".', true);
          return;
        }
        await addOrUpdateTranslation(baseName, parsed, { source: 'local' });
        bridge.showQuranStatus('Added "' + baseName + '" (' + parsed.count + ' ayahs). Available in Display 1 & 2!', false);
      } catch (err) {
        bridge.showQuranStatus('Failed to add translation: ' + (err && err.message ? err.message : String(err)), true);
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  // --- Tanzil.net Live Menu & Downloader ---
  function parseTanzilCatalogHtml(html) {
    var list = [];
    var seenIds = {};
    try {
      var parser = new DOMParser();
      var doc = parser.parseFromString(html, 'text/html');
      var rows = doc.querySelectorAll('tr');
      for (var i = 0; i < rows.length; i++) {
        var tds = rows[i].querySelectorAll('td');
        if (tds.length < 3) continue;

        var rowHtml = rows[i].innerHTML || '';
        var idMatch = rowHtml.match(/transID=([a-z]{2,3}\.[a-z0-9_-]+)/i) ||
          rowHtml.match(/['"]([a-z]{2,3}\.[a-z0-9_-]{2,})['"]/i);
        if (!idMatch) continue;

        var transID = idMatch[1].trim();
        if (!transID || seenIds[transID.toLowerCase()]) continue;

        var lang = (tds[0].textContent || '').replace(/\s+/g, ' ').trim();
        var name = (tds[1].textContent || '').replace(/\s+/g, ' ').trim();
        var translator = (tds[2].textContent || '').replace(/[*â€ ]/g, '').replace(/\s+/g, ' ').trim();
        if (!lang || lang.toLowerCase() === 'language') continue;

        seenIds[transID.toLowerCase()] = true;
        list.push({ language: lang, name: name || translator, translator: translator || name, id: transID });
      }
    } catch (e) {}
    return list;
  }

  function setTanzilStatus(msg, isError) {
    var el = document.getElementById('tanzilStatusMsg');
    if (!el) return;
    if (!msg) {
      el.classList.add('hidden');
      return;
    }
    el.textContent = msg;
    el.classList.remove('hidden', 'text-emerald-400', 'text-rose-400', 'text-sky-300');
    el.classList.add(isError ? 'text-rose-400' : 'text-emerald-400');
  }

  function populateTanzilLanguageFilter() {
    var sel = document.getElementById('tanzilLangFilter');
    if (!sel) return;
    var prev = sel.value || 'ALL';
    var langSet = {};
    var langs = [];
    for (var i = 0; i < tanzilCatalog.length; i++) {
      var l = tanzilCatalog[i].language;
      if (l && !langSet[l]) {
        langSet[l] = true;
        langs.push(l);
      }
    }
    langs.sort(function (a, b) { return a.localeCompare(b); });

    var esc = bridge.escapeHtml;
    var html = '<option value="ALL">All Languages (' + tanzilCatalog.length + ')</option>';
    for (var j = 0; j < langs.length; j++) {
      html += '<option value="' + esc(langs[j]) + '">' + esc(langs[j]) + '</option>';
    }
    sel.innerHTML = html;
    sel.value = langSet[prev] ? prev : 'ALL';
  }

  function findInstalledKeyByTransId(transID, dotName) {
    var keys = Object.keys(customTranslations);
    for (var i = 0; i < keys.length; i++) {
      var it = customTranslations[keys[i]];
      if ((it.transID && it.transID.toLowerCase() === String(transID || '').toLowerCase()) ||
          keys[i].toLowerCase() === String(dotName || '').toLowerCase()) {
        return keys[i];
      }
    }
    return null;
  }

  function renderTanzilList() {
    var listEl = document.getElementById('tanzilListContainer');
    if (!listEl) return;

    var langSel = document.getElementById('tanzilLangFilter');
    var searchInp = document.getElementById('tanzilSearchInput');
    var selectedLang = langSel ? langSel.value : 'ALL';
    var q = searchInp ? searchInp.value.trim().toLowerCase() : '';

    var filtered = tanzilCatalog.filter(function (item) {
      if (selectedLang !== 'ALL' && item.language !== selectedLang) return false;
      if (q) {
        var hay = (item.language + ' ' + item.name + ' ' + item.translator + ' ' + item.id).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="text-xs text-slate-400 p-3 text-center">No matching translations found.</div>';
      return;
    }

    var esc = bridge.escapeHtml;
    var rows = [];
    for (var i = 0; i < filtered.length; i++) {
      var item = filtered[i];
      var dotName = buildDotTransName(item.language, item.name, item.translator, item.id);
      var savedKey = findInstalledKeyByTransId(item.id, dotName);
      var isBusy = activeDownloadId === item.id;

      var btnHtml;
      if (isBusy) {
        btnHtml = '<button type="button" disabled class="bg-amber-700/80 text-amber-100 px-2.5 py-1 rounded text-[11px] font-bold shrink-0">Saving...</button>';
      } else if (savedKey) {
        btnHtml = '<button type="button" data-tanzil-idx="' + i + '" class="btn-tanzil-dl bg-slate-700 hover:bg-slate-600 text-emerald-300 border border-emerald-700/50 px-2.5 py-1 rounded text-[11px] font-bold shrink-0" title="Already saved as ' + esc(savedKey) + ' (tap to re-download)">Saved</button>';
      } else {
        btnHtml = '<button type="button" data-tanzil-idx="' + i + '" class="btn-tanzil-dl bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded text-[11px] font-bold shrink-0">Download</button>';
      }

      rows.push(
        '<div class="flex items-center justify-between gap-2 p-2 bg-[#1e293b] border border-slate-700 rounded-lg">' +
        '<div class="min-w-0 flex-1">' +
        '<div class="flex items-center gap-1.5 min-w-0">' +
        '<span class="text-[10px] font-bold text-sky-400 bg-sky-900/30 px-1.5 py-0.5 rounded shrink-0">' + esc(item.language) + '</span>' +
        '<span class="text-xs font-bold text-white truncate">' + esc(item.name) + '</span>' +
        '</div>' +
        '<div class="text-[11px] text-slate-300 truncate mt-0.5">' + esc(item.translator) + '</div>' +
        '<div class="text-[10px] font-mono text-slate-400 truncate">Name: ' + esc(dotName) + '</div>' +
        '</div>' +
        btnHtml +
        '</div>'
      );
    }

    listEl.innerHTML = rows.join('');
    var btns = listEl.querySelectorAll('.btn-tanzil-dl');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        var idx = parseInt(this.getAttribute('data-tanzil-idx'), 10);
        if (!isNaN(idx) && filtered[idx]) {
          downloadTanzilItem(filtered[idx]);
        }
      });
    }
  }

  async function loadTanzilCatalog(forceRefresh) {
    if (catalogLoadedFromLive && !forceRefresh && tanzilCatalog.length > 0) {
      populateTanzilLanguageFilter();
      renderTanzilList();
    if (global.TafsirDownloader && typeof global.TafsirDownloader.renderTafsirList === 'function') global.TafsirDownloader.renderTafsirList();
      return;
    }

    if (tanzilCatalog.length === 0) {
      tanzilCatalog = FALLBACK_TANZIL_CATALOG.slice();
    }
    populateTanzilLanguageFilter();
    renderTanzilList();
    if (global.TafsirDownloader && typeof global.TafsirDownloader.renderTafsirList === 'function') global.TafsirDownloader.renderTafsirList();

    var sa = bridge && bridge.storageAdapter;
    if (!sa || typeof sa.fetchTextUrl !== 'function') return;

    setTanzilStatus('Loading live translations menu from tanzil.net...', false);
    try {
      var res = await sa.fetchTextUrl(TANZIL_PAGE_URL);
      if (res && res.ok && res.text) {
        var parsedList = parseTanzilCatalogHtml(res.text);
        if (parsedList.length >= 20) {
          tanzilCatalog = parsedList;
          catalogLoadedFromLive = true;
          populateTanzilLanguageFilter();
          renderTanzilList();
    if (global.TafsirDownloader && typeof global.TafsirDownloader.renderTafsirList === 'function') global.TafsirDownloader.renderTafsirList();
          setTanzilStatus('Loaded ' + tanzilCatalog.length + ' translations from Tanzil.net.', false);
          return;
        }
      }
      setTanzilStatus('Showing built-in Tanzil.net catalog (' + tanzilCatalog.length + ' translations).', false);
    } catch (e) {
      setTanzilStatus('Showing built-in Tanzil.net catalog (' + tanzilCatalog.length + ' translations).', false);
    }
  }

  async function downloadTanzilItem(item) {
    if (activeDownloadId) return;
    var sa = bridge && bridge.storageAdapter;
    if (!sa || typeof sa.fetchTextUrl !== 'function') {
      setTanzilStatus('Downloader unavailable on this platform.', true);
      return;
    }

    var dotName = buildDotTransName(item.language, item.name, item.translator, item.id);
    var dlUrl = 'https://tanzil.net/trans/?transID=' + encodeURIComponent(item.id) + '&type=txt-2';

    activeDownloadId = item.id;
    renderTanzilList();
    if (global.TafsirDownloader && typeof global.TafsirDownloader.renderTafsirList === 'function') global.TafsirDownloader.renderTafsirList();
    setTanzilStatus('Downloading ' + dotName + ' from Tanzil.net...', false);

    try {
      var res = await sa.fetchTextUrl(dlUrl);
      if (!res || !res.ok || !res.text) {
        setTanzilStatus((res && res.error) || ('Failed to download ' + item.id + '. Check internet connection.'), true);
        return;
      }

      var parsed = parseTranslationTxt(res.text);
      if (parsed.count < 100) {
        setTanzilStatus('Downloaded file for "' + dotName + '" did not contain valid Quran verses.', true);
        return;
      }

      await addOrUpdateTranslation(dotName, parsed, {
        language: item.language,
        translator: item.translator,
        transID: item.id,
        source: 'tanzil'
      });

      setTanzilStatus('Saved "' + dotName + '" (' + parsed.count + ' ayahs) offline! Select it in Display 1 or Display 2.', false);
      if (bridge && typeof bridge.showQuranStatus === 'function') {
        bridge.showQuranStatus('Saved "' + dotName + '" (' + parsed.count + ' ayahs) offline.', false);
      }
    } catch (e) {
      setTanzilStatus('Download error: ' + (e && e.message ? e.message : String(e)), true);
    } finally {
      activeDownloadId = null;
      renderTanzilList();
    if (global.TafsirDownloader && typeof global.TafsirDownloader.renderTafsirList === 'function') global.TafsirDownloader.renderTafsirList();
    }
  }

  function bindUiEvents() {
    var inpAdd = document.getElementById('inpAddCustomTransTxt');
    if (inpAdd && !inpAdd._boundV7) {
      inpAdd._boundV7 = true;
      inpAdd.addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (file) handleLocalTxtSelected(file);
        e.target.value = '';
      });
    }

    var btnOpen = document.getElementById('btnOpenTanzilModal');
    if (btnOpen && !btnOpen._boundV7) {
      btnOpen._boundV7 = true;
      btnOpen.addEventListener('click', function () {
        var modal = document.getElementById('tanzilModal');
        if (modal) modal.classList.remove('hidden');
        loadTanzilCatalog(false);
      });
    }

    var btnClose = document.getElementById('btnCloseTanzilModal');
    if (btnClose && !btnClose._boundV7) {
      btnClose._boundV7 = true;
      btnClose.addEventListener('click', function () {
        var modal = document.getElementById('tanzilModal');
        if (modal) modal.classList.add('hidden');
      });
    }

    var btnRefresh = document.getElementById('btnRefreshTanzilCatalog');
    if (btnRefresh && !btnRefresh._boundV7) {
      btnRefresh._boundV7 = true;
      btnRefresh.addEventListener('click', function () {
        loadTanzilCatalog(true);
      });
    }

    var langFilter = document.getElementById('tanzilLangFilter');
    if (langFilter && !langFilter._boundV7) {
      langFilter._boundV7 = true;
      langFilter.addEventListener('change', renderTanzilList);
    }

    var searchInp = document.getElementById('tanzilSearchInput');
    if (searchInp && !searchInp._boundV7) {
      searchInp._boundV7 = true;
      searchInp.addEventListener('input', renderTanzilList);
    }
  }

  global.CustomTranslations = {
    init: async function (appBridge) {
      bridge = appBridge;
      bindUiEvents();
      customTranslations = await loadAllFromDB();
      reapplyToTextDB();
      renderInstalledCustomList();
      if (global.TafsirDownloader && typeof global.TafsirDownloader.init === 'function') {
        global.TafsirDownloader.init(appBridge);
      }
      if (bridge && typeof bridge.renderUI === 'function') {
        bridge.renderUI();
      }
    },
    addOrUpdateTranslation: addOrUpdateTranslation,
    isInstalled: function (nameKey) { return Boolean(customTranslations[nameKey]); },
    reapplyToTextDB: reapplyToTextDB,
    renderInstalledCustomList: renderInstalledCustomList,
    getMeta: function (langKey) {
      return customTranslations[langKey] || null;
    }
  };
})(window);