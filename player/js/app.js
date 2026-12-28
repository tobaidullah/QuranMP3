const TOTAL_SURAHS = 114;
const AYAT_COUNTS = [0, 7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6];

const QURAN_DATA_FILE = "./Quran.json";
const FOLDER_SPEED_OPTIONS = [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0];

const QURAN_IDB_NAME = "QuranPlayerDB";
const QURAN_IDB_STORE = "quranStore";
const QURAN_IDB_KEY = "customQuranRaw";

const TAFSEER_BASE_URL = "https://data.quranacademy.com/Audios/VerseByVerse";

// 5 Main Folders (EveryAyah) + 7 Tafseer Folders (QuranAcademy)
const DOWNLOAD_SOURCES = [
  { type: "everyayah", checkboxId: "dlChkArabicBasit", folderName: "Arabic_Abdul_Basit", label: "Arabic_Abdul_Basit", zipUrl: "https://everyayah.com/data/Abdul_Basit_Murattal_64kbps/000_versebyverse.zip", baseUrl: "https://everyayah.com/data/Abdul_Basit_Murattal_64kbps/", defaultInclude: true, defaultCont: true },
  { type: "everyayah", checkboxId: "dlChkArabicTunaiji", folderName: "Arabic_Khalifa_Tunaiji", label: "Arabic_Khalifa_Tunaiji", zipUrl: "https://everyayah.com/data/khalefa_al_tunaiji_64kbps/000_versebyverse.zip", baseUrl: "https://everyayah.com/data/khalefa_al_tunaiji_64kbps/", defaultInclude: true, defaultCont: false },
  { type: "everyayah", checkboxId: "dlChkUrduJalandhari", folderName: "Urdu_Mohd_Jalandhari", label: "Urdu_Mohd_Jalandhari", zipUrl: "https://everyayah.com/data/translations/urdu_shamshad_ali_khan_46kbps/000_versebyverse.zip", baseUrl: "https://everyayah.com/data/translations/urdu_shamshad_ali_khan_46kbps/", defaultInclude: true, defaultCont: true },
  { type: "everyayah", checkboxId: "dlChkUrduW2W", folderName: "Urdu_W2W_Farhat_Hashmi", label: "Urdu_W2W_Farhat_Hashmi", zipUrl: "https://everyayah.com/data/translations/urdu_farhat_hashmi/000_versebyverse.zip", baseUrl: "https://everyayah.com/data/translations/urdu_farhat_hashmi/", defaultInclude: true, defaultCont: false },
  { type: "everyayah", checkboxId: "dlChkEnglishIbrahim", folderName: "English_Sahih_Int_Ibrahim", label: "English_Sahih_Int_Ibrahim", zipUrl: "https://everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps/000_versebyverse.zip", baseUrl: "https://everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps/", defaultInclude: true, defaultCont: false },
  { type: "tafseer", checkboxId: "dlChkTfsrIsrar", folderName: "Urd_Tfsr_Israr_Ahmad", label: "Urd_Tfsr_Israr_Ahmad", mediaFolder: "Media-1", defaultInclude: false, defaultCont: false },
  { type: "tafseer", checkboxId: "dlChkTfsrNaveed", folderName: "Urd_Tfsr_Naveed_Ahmad", label: "Urd_Tfsr_Naveed_Ahmad", mediaFolder: "Media-2", defaultInclude: false, defaultCont: false },
  { type: "tafseer", checkboxId: "dlChkTfsrAkif", folderName: "Urd_Tfsr_Akif_Sayeed", label: "Urd_Tfsr_Akif_Sayeed", mediaFolder: "Media-3", defaultInclude: false, defaultCont: false },
  { type: "tafseer", checkboxId: "dlChkTfsrShuja", folderName: "Urd_Tfsr_Shujauddin_Shk", label: "Urd_Tfsr_Shujauddin_Shk", mediaFolder: "Media-4", defaultInclude: false, defaultCont: false },
  { type: "tafseer", checkboxId: "dlChkTfsrArif", folderName: "Urd_Tfsr_Arif_Rasheed", label: "Urd_Tfsr_Arif_Rasheed", mediaFolder: "Media-5", defaultInclude: false, defaultCont: false },
  { type: "tafseer", checkboxId: "dlChkTfsrIsrarEng", folderName: "Eng_Tfsr_Israr_Ahmad", label: "Eng_Tfsr_Israr_Ahmad", mediaFolder: "Media-6", defaultInclude: false, defaultCont: false },
  { type: "tafseer", checkboxId: "dlChkTfsrAijaz", folderName: "Urd_Tfsr_Aijaz_Lateef", label: "Urd_Tfsr_Aijaz_Lateef", mediaFolder: "Media-7", defaultInclude: false, defaultCont: false }
];

function findDownloadSource(reciterName) {
  const key = String(reciterName || '').trim().toLowerCase();
  if (!key) return null;
  for (let i = 0; i < DOWNLOAD_SOURCES.length; i++) {
    if (DOWNLOAD_SOURCES[i].folderName.toLowerCase() === key) return DOWNLOAD_SOURCES[i];
  }
  return null;
}

function getOnlineCandidateUrls(reciterName, surah, ayat) {
  const src = findDownloadSource(reciterName);
  if (!src) return [];
  const s3 = pad3(surah);
  const a3 = pad3(ayat);

  if (src.type === "everyayah") {
    const fn = `${s3}${a3}.mp3`;
    return [src.baseUrl.endsWith('/') ? (src.baseUrl + fn) : (src.baseUrl + '/' + fn)];
  }
  if (src.type === "tafseer") {
    const urls = [];
    const base = `${TAFSEER_BASE_URL}/${src.mediaFolder}`;
    const prefixes = ["01", "1"];
    const versions = [103, 102, 101];
    for (let p = 0; p < prefixes.length; p++) {
      const pre = prefixes[p];
      urls.push(`${base}/${pre}_${s3}_${a3}.mp3`);
      for (let v = 0; v < versions.length; v++) {
        urls.push(`${base}/${pre}_${s3}_${a3}_v${versions[v]}.mp3`);
      }
    }
    return urls;
  }
  return [];
}

const TEXT_FIELD_MAP = {
  "Arabic": "arabic",
  "Urdu": "urdu",
  "Urd-tafisr-e-usmani": "Urd-tafisr-e-usmani",
  "Hindi": "hindi",
  "Roman_Eng": "hinglish",
  "English": "english",
  "Transliteration": "transliteration"
};

const W2W_FIELD_MAP = {
  "ARA-ENG-W2W": "english",
  "ARA-URD-W2W": "urdu",
  "ARA-HIN-W2W": "hindi",
  "ARA-HING-W2W": "hinglish",
  "ARA-TRANS-W2W": "transliteration"
};

const LANG_LABELS = {
  "Arabic": "Arabic",
  "Urdu": "Urdu",
  "Urd-tafisr-e-usmani": "Urd-Tafsir-e-Usmani",
  "Hindi": "Hindi",
  "Roman_Eng": "Hinglish",
  "English": "English",
  "Transliteration": "Transliteration",
  "ARA-ENG-W2W": "W2W Arabic + English",
  "ARA-URD-W2W": "W2W Arabic + Urdu",
  "ARA-HIN-W2W": "W2W Arabic + Hindi",
  "ARA-HING-W2W": "W2W Arabic + Hinglish",
  "ARA-TRANS-W2W": "W2W Arabic + Transliteration"
};
const LANG_OPTIONS = Object.keys(LANG_LABELS);

const DEFAULT_PROFILE_KEY = "Current_Settings";
const STORAGE_CURRENT_KEY = "quranPlayer_Current_Settings";
const STORAGE_PROFILES_KEY = "quranPlayer_Named_Profiles";

function onEvt(id, eventName, handler) {
  const el = document.getElementById(id);
  if (el) el.addEventListener(eventName, handler);
}

function normalizeFolderPath(rawPath) {
  let p = String(rawPath || "").trim().replace(/\\/g, "/");
  return p.replace(/^\.\/+/, "").replace(/^\/+/, "").replace(/\/+$/, "");
}

function getFolderBaseName(folderPath) {
  const clean = normalizeFolderPath(folderPath);
  const parts = clean.split("/").filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : clean;
}

function getReciterName(folderObj) {
  if (!folderObj) return "";
  if (folderObj.reciter && String(folderObj.reciter).trim()) return String(folderObj.reciter).trim();
  return getFolderBaseName(folderObj.path || folderObj.name || "");
}

function normalizeFolderSpeed(val) {
  const num = parseFloat(val);
  if (isNaN(num) || num < 0.5 || num > 2.5) return 1.0;
  return Math.round(num * 100) / 100;
}

function computeEffectivePlaybackRate(folderObj) {
  const spdEl = document.getElementById('speedSelect');
  const mainSpeed = (spdEl && parseFloat(spdEl.value)) || appConfig.speed || 1.0;
  const folderSpeed = folderObj ? normalizeFolderSpeed(folderObj.speed) : 1.0;
  const combined = mainSpeed + (folderSpeed - 1.0);
  return Math.max(0.5, Math.min(2.5, Math.round(combined * 100) / 100));
}

function buildBuiltinDefaultFolders() {
  return DOWNLOAD_SOURCES.map(src => ({
    reciter: src.folderName,
    path: "MP3/" + src.folderName,
    label: src.label,
    include: Boolean(src.defaultInclude),
    cont: Boolean(src.defaultCont),
    speed: 1.0
  }));
}

let appConfig = {
  profileName: DEFAULT_PROFILE_KEY,
  topPanelLang: "Arabic",
  bottomPanelLang: "Urdu",
  arabicCompat: "auto",
  speed: 1.0,
  folders: buildBuiltinDefaultFolders()
};

let state = {
  surah: 1,
  ayat: 1,
  folderIdx: 0,
  folderPath: "MP3/Arabic_Abdul_Basit",
  isPlaying: false,
  loadedTrackSignature: "",
  peekPhase: 'NONE',
  peekReturnFolderIdx: 0,
  peekReturnTrack: { surah: 1, ayat: 1 }
};

let namedProfiles = {};
let textDB = {};
let transliterationDB = {};
let w2wDB = {};
let quranDataLoaded = false;
let quranDataError = "";
let quranSourceMode = "default";
let pendingCustomQuranRaw = null;
let unsupportedArabicMarks = new Set();
let isDownloadingMp3 = false;
let downloadCancelRequested = false;

// --- IndexedDB for Custom Quran Text ---
function openQuranDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error("IndexedDB not supported")); return; }
    const req = window.indexedDB.open(QURAN_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(QURAN_IDB_STORE)) db.createObjectStore(QURAN_IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open Quran DB"));
  });
}

async function loadCustomQuranFromDB() {
  try {
    const db = await openQuranDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(QURAN_IDB_STORE, "readonly");
      const req = tx.objectStore(QURAN_IDB_STORE).get(QURAN_IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) { return null; }
}

async function saveCustomQuranToDB(rawJsonString) {
  const db = await openQuranDB();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(QURAN_IDB_STORE, "readwrite");
    const req = tx.objectStore(QURAN_IDB_STORE).put(rawJsonString, QURAN_IDB_KEY);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error || new Error("Failed to save Quran data"));
  });
}

async function clearCustomQuranFromDB() {
  try {
    const db = await openQuranDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(QURAN_IDB_STORE, "readwrite");
      const req = tx.objectStore(QURAN_IDB_STORE).delete(QURAN_IDB_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {}
}

function updateQuranSourceBadgeUI() {
  const badge = document.getElementById('quranSourceBadge');
  const btnSave = document.getElementById('btnSaveCustomQuran');
  if (badge) {
    badge.classList.remove('text-emerald-300', 'bg-emerald-950/50', 'border-emerald-700/50', 'text-amber-300', 'bg-amber-950/50', 'border-amber-700/40');
    if (quranSourceMode === 'preview') {
      badge.textContent = 'Preview (Unsaved)';
      badge.classList.add('text-amber-300', 'bg-amber-950/50', 'border-amber-700/40');
    } else if (quranSourceMode === 'custom') {
      badge.textContent = 'Custom Saved';
      badge.classList.add('text-emerald-300', 'bg-emerald-950/50', 'border-emerald-700/50');
    } else {
      badge.textContent = 'Built-in Default';
      badge.classList.add('text-emerald-300', 'bg-emerald-950/50', 'border-emerald-700/50');
    }
  }
  if (btnSave) btnSave.disabled = !pendingCustomQuranRaw;
}

function showQuranStatus(msg, isError) {
  const el = document.getElementById('quranStatusMsg');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden', 'text-emerald-400', 'text-rose-400');
  el.classList.add(isError ? 'text-rose-400' : 'text-emerald-400');
  setTimeout(() => el.classList.add('hidden'), 4000);
}

// --- Arabic Mark Compatibility ---
const QURAN_MARKS_TO_CHECK = [
  '\u0615', '\u0616', '\u0617', '\u0618', '\u0619', '\u061A',
  '\u0658', '\u06D6', '\u06D7', '\u06D8', '\u06D9', '\u06DA',
  '\u06DB', '\u06DC', '\u06DF', '\u06E0', '\u06E1', '\u06E2',
  '\u06E3', '\u06E4', '\u06E5', '\u06E6', '\u06E7', '\u06E8',
  '\u06EA', '\u06EB', '\u06EC', '\u06ED'
];
for (let cp = 0x08D3; cp <= 0x08FF; cp++) QURAN_MARKS_TO_CHECK.push(String.fromCharCode(cp));

function detectUnsupportedArabicMarks() {
  unsupportedArabicMarks = new Set();
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.font = "36px 'Scheherazade New', 'Noto Naskh Arabic', 'Amiri', serif";
    const baseLetter = '\u0645';
    const baseWidth = ctx.measureText(baseLetter).width;
    QURAN_MARKS_TO_CHECK.forEach(ch => {
      if (ctx.measureText(baseLetter + ch).width > baseWidth + 2.5) unsupportedArabicMarks.add(ch);
    });
  } catch (e) {
    for (let cp = 0x08D3; cp <= 0x08FF; cp++) unsupportedArabicMarks.add(String.fromCharCode(cp));
  }
}

function sanitizeArabicText(rawText) {
  if (!rawText) return "";
  let text = String(rawText).replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
  const mode = appConfig.arabicCompat || "auto";
  if (mode === "off") return text;
  if (mode === "always") {
    return text.replace(/\u06E1/g, '\u0652').replace(/[\u08D3-\u08FF\u0615-\u061A\u0658]/g, '');
  }
  if (unsupportedArabicMarks.size > 0) {
    let out = "";
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (unsupportedArabicMarks.has(ch)) {
        if (ch === '\u06E1') out += '\u0652';
      } else {
        out += ch;
      }
    }
    return out;
  }
  return text;
}

// --- Folder Discovery (Always includes all 12 built-in + any local custom folders) ---
function parseMP3Txt(rawText) {
  if (!rawText) return [];
  const lines = String(rawText).split(/\r?\n/);
  const seen = new Set();
  const entries = [];
  lines.forEach(rawLine => {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) return;
    const commaIdx = line.indexOf(',');
    const rawPath = commaIdx !== -1 ? line.slice(0, commaIdx).trim() : line;
    const rawLabel = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : "";
    const cleanPath = normalizeFolderPath(rawPath);
    if (!cleanPath) return;
    const reciter = getFolderBaseName(cleanPath);
    const key = reciter.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ reciter: reciter, path: cleanPath, label: rawLabel || reciter, speed: 1.0 });
  });
  return entries;
}

async function refreshRootFolderStatusUI() {
  const platformBadge = document.getElementById('platformBadge');
  const statusEl = document.getElementById('mp3RootStatusText');
  const btnSelect = document.getElementById('btnSelectRootFolder');
  if (platformBadge && storageAdapter) platformBadge.textContent = storageAdapter.platform.label;
  if (!storageAdapter || !statusEl) return;

  const rootInfo = await storageAdapter.getSelectedRootFolder();
  statusEl.textContent = (rootInfo && rootInfo.ok && rootInfo.path)
    ? rootInfo.path
    : "Quran_Player_Data (Online + Offline Cache)";
  statusEl.classList.remove('text-rose-300');
  statusEl.classList.add('text-slate-300');

  if (btnSelect) {
    if (!storageAdapter.platform.supportsNativeFolderPicker) btnSelect.classList.add('hidden');
    else btnSelect.classList.remove('hidden');
  }
}

async function discoverMP3Folders() {
  const combined = DOWNLOAD_SOURCES.map(src => ({
    reciter: src.folderName,
    path: "MP3/" + src.folderName,
    label: src.label,
    speed: 1.0,
    defaultInclude: src.defaultInclude,
    defaultCont: src.defaultCont
  }));

  if (storageAdapter) {
    const scanResult = await storageAdapter.scanReciterFolders();
    if (scanResult && scanResult.ok && Array.isArray(scanResult.folders)) {
      scanResult.folders.forEach(f => {
        const reciter = (f.reciter || f.name || getFolderBaseName(f.path)).trim();
        if (!reciter) return;
        const already = combined.some(c => c.reciter.toLowerCase() === reciter.toLowerCase());
        if (!already) {
          combined.push({
            reciter: reciter,
            path: normalizeFolderPath(f.path || ("MP3/" + reciter)),
            label: f.label || reciter,
            speed: 1.0,
            defaultInclude: false,
            defaultCont: false
          });
        }
      });
    }
  }

  mergeDiscoveredFolders(combined, false);
  await refreshRootFolderStatusUI();
  return true;
}

function mergeDiscoveredFolders(discoveredEntries, overwriteExistingLabels) {
  const discoveredMap = new Map();
  discoveredEntries.forEach(entry => {
    const cleanPath = normalizeFolderPath(entry.path || ("MP3/" + entry.reciter));
    const reciter = (entry.reciter || getFolderBaseName(cleanPath)).trim();
    const recKey = reciter.toLowerCase();
    if (!discoveredMap.has(recKey)) {
      discoveredMap.set(recKey, {
        reciter: reciter,
        path: cleanPath,
        label: (entry.label || reciter).trim(),
        speed: normalizeFolderSpeed(entry.speed),
        defaultInclude: Boolean(entry.defaultInclude),
        defaultCont: Boolean(entry.defaultCont)
      });
    }
  });

  const orderedResult = [];
  const placedKeys = new Set();

  if (Array.isArray(appConfig.folders)) {
    appConfig.folders.forEach(prev => {
      const recKey = getReciterName(prev).toLowerCase();
      const found = discoveredMap.get(recKey);
      if (found) {
        orderedResult.push({
          reciter: found.reciter,
          path: found.path,
          label: overwriteExistingLabels ? found.label : ((prev.label && prev.label.trim()) || found.label),
          include: Boolean(prev.include),
          cont: Boolean(prev.cont),
          speed: normalizeFolderSpeed(prev.speed)
        });
        placedKeys.add(recKey);
      }
    });
  }

  const hasAnyContAlready = orderedResult.some(x => x.include && x.cont);
  discoveredMap.forEach((entry, recKey) => {
    if (!placedKeys.has(recKey)) {
      orderedResult.push({
        reciter: entry.reciter,
        path: entry.path,
        label: entry.label,
        include: entry.defaultInclude,
        cont: !hasAnyContAlready ? entry.defaultCont : false,
        speed: normalizeFolderSpeed(entry.speed)
      });
    }
  });

  appConfig.folders = orderedResult;
  ensureValidFolderIdx();
  saveConfig();
}

// --- Settings & Profiles ---
function getDisplayLabel(folderObj) {
  if (!folderObj) return "No Folder";
  return (folderObj.label && folderObj.label.trim()) || getReciterName(folderObj);
}

function createSettingsSnapshot(nameOverride) {
  const activeFolder = appConfig.folders[state.folderIdx];
  const spdEl = document.getElementById('speedSelect');
  return {
    profileName: nameOverride || appConfig.profileName || DEFAULT_PROFILE_KEY,
    updatedAt: new Date().toISOString(),
    surah: state.surah,
    ayat: state.ayat,
    folderIdx: state.folderIdx,
    folderPath: activeFolder ? activeFolder.path : state.folderPath,
    folderLabel: activeFolder ? getDisplayLabel(activeFolder) : "",
    speed: (spdEl && parseFloat(spdEl.value)) || appConfig.speed || 1.0,
    topPanelLang: appConfig.topPanelLang,
    bottomPanelLang: appConfig.bottomPanelLang,
    arabicCompat: appConfig.arabicCompat || "auto",
    folders: JSON.parse(JSON.stringify(appConfig.folders))
  };
}

function normalizeLangOption(val, fallback) {
  if (!val || val === "Auto") return fallback;
  if (val === "ARA-Eng-W2W") return "ARA-ENG-W2W";
  if (val === "ARA-TRANS-AYAH") return "Transliteration";
  if (val === "Show All" || LANG_LABELS[val]) return val;
  if (typeof val === "string" && val.trim().length > 0) return val.trim(); // allowCustomPersistedV7
  return fallback;
}

function applySettingsSnapshot(snap) {
  if (!snap) return;
  appConfig.profileName = snap.profileName || DEFAULT_PROFILE_KEY;
  appConfig.topPanelLang = normalizeLangOption(snap.topPanelLang || snap.globalCompanionMode, "Arabic");
  appConfig.bottomPanelLang = normalizeLangOption(snap.bottomPanelLang, "Urdu");
  if (snap.arabicCompat === "auto" || snap.arabicCompat === "always" || snap.arabicCompat === "off") {
    appConfig.arabicCompat = snap.arabicCompat;
  }
  if (typeof snap.speed === 'number' && !isNaN(snap.speed)) {
    appConfig.speed = snap.speed;
    const spdEl = document.getElementById('speedSelect');
    const spdDisp = document.getElementById('speedDisplay');
    if (spdEl) spdEl.value = String(snap.speed);
    if (spdDisp) spdDisp.textContent = snap.speed + "x";
  }
  if (Array.isArray(snap.folders) && snap.folders.length > 0) {
    appConfig.folders = snap.folders.map(f => {
      const rawPath = typeof f.path === 'string'
        ? f.path
        : (typeof f.reciter === 'string' ? ("MP3/" + f.reciter) : (typeof f.name === 'string' ? ("MP3/" + f.name) : ''));
      const cleanPath = normalizeFolderPath(rawPath);
      if (!cleanPath) return null;
      const reciter = (typeof f.reciter === 'string' && f.reciter.trim()) ? f.reciter.trim() : getFolderBaseName(cleanPath);
      const cleanLabel = (typeof f.label === 'string' && f.label.trim()) ? f.label.trim() : reciter;
      return { reciter: reciter, path: cleanPath, label: cleanLabel, include: Boolean(f.include), cont: Boolean(f.cont), speed: normalizeFolderSpeed(f.speed) };
    }).filter(Boolean);
  }
  if (typeof snap.surah === 'number' && snap.surah >= 1 && snap.surah <= 114) state.surah = snap.surah;
  if (typeof snap.ayat === 'number' && snap.ayat >= 1 && snap.ayat <= (AYAT_COUNTS[state.surah] || 286)) state.ayat = snap.ayat;
  if (typeof snap.folderPath === 'string' && snap.folderPath.trim()) state.folderPath = normalizeFolderPath(snap.folderPath);
  if (typeof snap.folderIdx === 'number' && snap.folderIdx >= 0 && snap.folderIdx < appConfig.folders.length) state.folderIdx = snap.folderIdx;
  ensureValidFolderIdx();
  if (storageAdapter) {
    storageAdapter.setPlaybackRate(computeEffectivePlaybackRate(appConfig.folders[state.folderIdx]));
  }
}

async function loadConfig() {
  const savedProfiles = localStorage.getItem(STORAGE_PROFILES_KEY);
  if (savedProfiles) { try { namedProfiles = JSON.parse(savedProfiles) || {}; } catch (e) { namedProfiles = {}; } }

  let loadedCurrent = null;
  const savedCurrent = localStorage.getItem(STORAGE_CURRENT_KEY);
  if (savedCurrent) { try { loadedCurrent = JSON.parse(savedCurrent); } catch (e) {} }

  if (!loadedCurrent) {
    try {
      const res = await fetch('./Current_Settings.json', { cache: "no-store" });
      if (res.ok) loadedCurrent = await res.json();
    } catch (e) {}
  }

  if (loadedCurrent) {
    applySettingsSnapshot(loadedCurrent);
  } else {
    state.surah = 1;
    state.ayat = 1;
    appConfig.folders = buildBuiltinDefaultFolders();
    ensureValidFolderIdx();
    saveConfig();
  }
}

function ensureValidFolderIdx() {
  if (!Array.isArray(appConfig.folders) || appConfig.folders.length === 0) {
    appConfig.folders = buildBuiltinDefaultFolders();
  }
  if (state.folderPath) {
    const targetReciter = getFolderBaseName(state.folderPath).toLowerCase();
    const byRecIdx = appConfig.folders.findIndex(f => getReciterName(f).toLowerCase() === targetReciter);
    if (byRecIdx !== -1) state.folderIdx = byRecIdx;
  }
  const includedIndices = appConfig.folders.map((f, idx) => (f.include ? idx : -1)).filter(idx => idx !== -1);
  if (includedIndices.length === 0) {
    appConfig.folders[0].include = true;
    state.folderIdx = 0;
  } else if (!includedIndices.includes(state.folderIdx)) {
    const firstCont = appConfig.folders.findIndex(f => f.include && f.cont);
    state.folderIdx = firstCont !== -1 ? firstCont : includedIndices[0];
  }
  state.folderPath = appConfig.folders[state.folderIdx].path;
}

function saveConfig() {
  const currentSnap = createSettingsSnapshot(DEFAULT_PROFILE_KEY);
  localStorage.setItem(STORAGE_CURRENT_KEY, JSON.stringify(currentSnap));
  namedProfiles[DEFAULT_PROFILE_KEY] = currentSnap;
  localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(namedProfiles));
  updateSettingsHeaderBadges();
}

function saveNamedPreset(customName) {
  const cleanName = (customName || "").trim();
  if (!cleanName) return false;
  appConfig.profileName = cleanName;
  namedProfiles[cleanName] = createSettingsSnapshot(cleanName);
  namedProfiles[DEFAULT_PROFILE_KEY] = createSettingsSnapshot(DEFAULT_PROFILE_KEY);
  localStorage.setItem(STORAGE_CURRENT_KEY, JSON.stringify(namedProfiles[DEFAULT_PROFILE_KEY]));
  localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(namedProfiles));
  updateSettingsHeaderBadges();
  populatePresetsDropdown(cleanName);
  return true;
}

function parseQuranDataObject(quranData) {
  if (!quranData || typeof quranData !== "object") return false;
  const nextTextDB = {};
  LANG_OPTIONS.forEach(lang => { nextTextDB[lang] = {}; });
  const nextTransDB = {};
  const nextW2wDB = {};
  let loadedCount = 0;

  Object.keys(quranData).forEach(surahKey => {
    const surahData = quranData[surahKey];
    if (!surahData || !surahData.ayahs) return;
    Object.keys(surahData.ayahs).forEach(ayahKey => {
      const ayahData = surahData.ayahs[ayahKey];
      if (!ayahData) return;
      const surah = Number(ayahData.surah || surahData.surah || surahKey);
      const ayah = Number(ayahData.ayah || ayahKey);
      if (!surah || !ayah) return;
      const key = `${surah}|${ayah}`;
      const translations = ayahData.text || {};
      const fullTrans = translations.transliteration ?? ayahData.transliteration ?? "";
      if (typeof fullTrans === "string" && fullTrans.trim()) {
        nextTransDB[key] = fullTrans.trim();
        nextTextDB.Transliteration[key] = fullTrans.trim();
      }
      Object.entries(TEXT_FIELD_MAP).forEach(([language, field]) => {
        if (typeof translations[field] === "string") {
          nextTextDB[language][key] = translations[field];
          loadedCount++;
        }
      });
      if (Array.isArray(ayahData.word_by_word)) {
        nextW2wDB[key] = ayahData.word_by_word.map((item, index) => ({
          word: Number(item.word) || index + 1,
          arabic: item.arabic || "",
          transliteration: item.transliteration || "",
          english: item.english || "",
          urdu: item.urdu || "",
          hindi: item.hindi || "",
          hinglish: item.hinglish || ""
        })).sort((a, b) => a.word - b.word);
        loadedCount++;
      }
    });
  });

  if (loadedCount > 0) {
    textDB = nextTextDB;
    transliterationDB = nextTransDB;
    w2wDB = nextW2wDB;
    quranDataLoaded = true;
    quranDataError = "";
    if (window.CustomTranslations && typeof window.CustomTranslations.reapplyToTextDB === "function") { window.CustomTranslations.reapplyToTextDB(); }
    return true;
  }
  return false;
}

async function fetchAllJSON(skipSaved) {
  quranDataLoaded = false;
  quranDataError = "";
  if (!skipSaved) {
    const savedRaw = await loadCustomQuranFromDB();
    if (savedRaw) {
      try {
        if (parseQuranDataObject(JSON.parse(savedRaw))) {
          quranSourceMode = "custom";
          pendingCustomQuranRaw = null;
          updateQuranSourceBadgeUI();
          renderUI();
          return true;
        }
      } catch (e) {}
    }
  }

  let lastReason = "Built-in Quran text could not be loaded.";
  for (const fileName of [QURAN_DATA_FILE, "./quran.json", "./Quran.Json", "./QURAN.JSON"]) {
    try {
      const response = await fetch(fileName, { cache: "no-store" });
      if (response.ok) {
        if (parseQuranDataObject(await response.json())) {
          quranSourceMode = "default";
          pendingCustomQuranRaw = null;
          updateQuranSourceBadgeUI();
          renderUI();
          return true;
        }
        lastReason = "Built-in Quran file did not contain valid Surah/Ayah entries.";
        break;
      } else if (fileName === QURAN_DATA_FILE) {
        lastReason = `Built-in Quran text missing (HTTP ${response.status}).`;
      }
    } catch (error) {
      if (fileName === QURAN_DATA_FILE) lastReason = `Failed to load built-in Quran text: ${error.message}`;
    }
  }
  quranDataLoaded = false;
  quranDataError = lastReason;
  updateQuranSourceBadgeUI();
  renderUI();
  return false;
}

// --- UI Rendering ---
const dom = {
  topPanelContent: document.getElementById('topPanelContent'),
  bottomPanelContent: document.getElementById('bottomPanelContent'),
  topLangSelect: document.getElementById('topLangSelect'),
  bottomLangSelect: document.getElementById('bottomLangSelect'),
  trackLabel: document.getElementById('trackLabel'),
  timeLabel: document.getElementById('timeLabel'),
  topInfoBadge: document.getElementById('topInfoBadge'),
  peekBadge: document.getElementById('peekBadge'),
  iconPlay: document.getElementById('iconPlay'),
  iconPause: document.getElementById('iconPause'),
  seekBar: document.getElementById('seekBar'),
  settingsModal: document.getElementById('settingsModal'),
  downloadModal: document.getElementById('downloadModal'),
  foldersConfigList: document.getElementById('foldersConfigList'),
  audioErrorBanner: document.getElementById('audioErrorBanner'),
  audioErrorText: document.getElementById('audioErrorText'),
  btnBannerSelectRoot: document.getElementById('btnBannerSelectRoot')
};

const audioElement = document.getElementById('audioPlayer');
const storageAdapter = window.createQuranStorageAdapter(audioElement);

function showAudioError(msg, showSelectRootBtn) {
  if (!dom.audioErrorBanner || !dom.audioErrorText) return;
  dom.audioErrorText.textContent = msg;
  if (dom.btnBannerSelectRoot) {
    if (showSelectRootBtn && storageAdapter.platform.supportsNativeFolderPicker) dom.btnBannerSelectRoot.classList.remove('hidden');
    else dom.btnBannerSelectRoot.classList.add('hidden');
  }
  dom.audioErrorBanner.classList.remove('hidden');
}

function clearAudioError() {
  if (dom.audioErrorBanner) dom.audioErrorBanner.classList.add('hidden');
}

function pad3(num) { return String(num).padStart(3, '0'); }
function formatTime(sec) {
  if (isNaN(sec) || sec < 0) return "0:00";
  return `${Math.floor(sec / 60)}:${Math.floor(sec % 60).toString().padStart(2, '0')}`;
}
function getTrackStr(surah, ayat) { return `${pad3(surah)}${pad3(ayat)}.mp3`; }
function getTrackKey(surah, ayat) { return `${surah}|${ayat}`; }

function getText(lang, key) {
  if (lang === "Transliteration") {
    return transliterationDB[key] || (textDB.Transliteration && textDB.Transliteration[key]) || `[Transliteration missing for ${key.replace("|", ":")}]`;
  }
  if (W2W_FIELD_MAP[lang]) {
    const words = w2wDB[key];
    if (words && words.length > 0) return words.map(w => `${w.arabic} : ${w[W2W_FIELD_MAP[lang]] || ''}`).join(' | ');
    if (textDB[lang] && textDB[lang][key]) return textDB[lang][key];
    return `[${LANG_LABELS[lang] || lang} missing for ${key.replace('|', ':')}]`;
  }
  if (textDB[lang] && textDB[lang][key]) return textDB[lang][key];
  return `[${LANG_LABELS[lang] || lang} text missing for ${key}]`;
}

function formatText(lang, text) {
  if (lang === "Transliteration") return `<div dir="ltr" class="ayat-output-border text-base sm:text-lg leading-relaxed text-sky-200">${text}</div>`;
  if (lang.includes('W2W') && text.includes('|')) {
    return `<div class="ayat-output-border flex flex-wrap justify-center gap-2.5" dir="rtl">` +
      text.split('|').map(p => {
        const sepIdx = p.indexOf(':');
        const ar = sanitizeArabicText(sepIdx !== -1 ? p.slice(0, sepIdx).trim() : p.trim());
        const tr = sepIdx !== -1 ? p.slice(sepIdx + 1).trim() : '';
        return `<div class="bg-[#1e293b] border border-slate-500/80 rounded-lg px-2.5 py-2 flex flex-col items-center"><span lang="ar" dir="rtl" class="font-arabic text-amber-300 text-2xl">${ar}</span><span dir="${lang.includes('URD') ? 'rtl' : 'ltr'}" class="text-xs sm:text-sm text-sky-200 mt-1.5 ${lang.includes('URD') ? 'font-urdu' : ''}">${tr}</span></div>`;
      }).join('') + `</div>`;
  }
  if (lang === 'Arabic') return `<div lang="ar" dir="rtl" class="ayat-output-border font-arabic text-2xl sm:text-3xl text-amber-100">${sanitizeArabicText(text)}</div>`;
  const cMeta = (window.CustomTranslations && window.CustomTranslations.getMeta) ? window.CustomTranslations.getMeta(lang) : null;
  const isUrdu = (cMeta && cMeta.isUrdu) || lang.toLowerCase().includes('urdu') || (lang.toLowerCase().startsWith('urd.') || lang.toLowerCase().startsWith('urd-') || lang.toLowerCase().startsWith('urd_')) || /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2]/.test(String(text || ''));
  const isRtl = isUrdu || (cMeta && cMeta.rtl) || /[\u0600-\u06FF\u0750-\u077F\u0780-\u07BF]/.test(String(text || ''));
  const fontCls = isUrdu ? 'font-urdu text-xl sm:text-2xl text-slate-100' : (isRtl ? 'font-arabic text-xl sm:text-2xl text-slate-100' : 'text-lg sm:text-xl leading-relaxed text-slate-100');
  return `<div dir="${isRtl ? 'rtl' : 'ltr'}" class="ayat-output-border ${fontCls}">${text}</div>`;
}

// QURAN_IDB_TEXT_WIRED: IndexedDB Translations & Urdu Tafseers panel bridge
const idbMetaCatalog = { translations: new Map(), tafseers: new Map() };

function formatIdbTextBlock(text, language) {
  const safeHtml = escapeHtml(String(text || '')).replace(/\r?\n/g, '<br>');
  const isUrdu = language === 'ur';
  const isArabic = language === 'ar';
  const isRtl = isUrdu || isArabic || /[\u0600-\u06FF]/.test(String(text || ''));
  const fontCls = isUrdu
    ? 'font-urdu text-xl sm:text-2xl text-slate-100'
    : (isRtl ? 'font-arabic text-xl sm:text-2xl text-slate-100' : 'text-lg sm:text-xl leading-relaxed text-slate-100');
  return `<div dir="${isRtl ? 'rtl' : 'ltr'}" class="ayat-output-border ${fontCls}">${safeHtml}</div>`;
}

async function syncIdbLanguageDropdowns() {
  if (!window.quranStorage || !window.quranStorage.textStore || !window.quranStorage.tafsir) return;
  try {
    const [translations, tafseers] = await Promise.all([
      window.quranStorage.textStore.listInstalledTranslations(),
      window.quranStorage.tafsir.listInstalledTafseers()
    ]);

    idbMetaCatalog.translations.clear();
    idbMetaCatalog.tafseers.clear();
    translations.forEach(t => idbMetaCatalog.translations.set(t.translationId, t));
    tafseers.forEach(tf => idbMetaCatalog.tafseers.set(tf.tafsirId, tf));

    const selects = [dom.topLangSelect, dom.bottomLangSelect].filter(Boolean);
    for (const sel of selects) {
      const oldGroup = sel.querySelector('optgroup[data-idb-group="true"]');
      if (oldGroup) oldGroup.remove();

      if (translations.length > 0 || tafseers.length > 0) {
        const group = document.createElement('optgroup');
        group.setAttribute('data-idb-group', 'true');
        group.label = 'IndexedDB (Translations & Tafseers)';

        for (const t of translations) {
          const opt = document.createElement('option');
          opt.value = `idb:trans:${t.translationId}`;
          opt.textContent = `[DB Trans] ${t.name} (${t.language || 'txt'})`;
          group.appendChild(opt);
        }
        for (const tf of tafseers) {
          const opt = document.createElement('option');
          opt.value = `idb:tafsir:${tf.tafsirId}`;
          opt.textContent = `[DB Tafseer] ${tf.name} (${tf.language || 'ur'})`;
          group.appendChild(opt);
        }
        sel.appendChild(group);
      }
    }

    if (dom.topLangSelect && appConfig.topPanelLang) dom.topLangSelect.value = appConfig.topPanelLang;
    if (dom.bottomLangSelect && appConfig.bottomPanelLang) dom.bottomLangSelect.value = appConfig.bottomPanelLang;
    renderUI();
  } catch (_) {}
}

window.addEventListener('quran-storage-updated', () => { syncIdbLanguageDropdowns(); });
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { setTimeout(syncIdbLanguageDropdowns, 150); }, { once: true });
} else {
  setTimeout(syncIdbLanguageDropdowns, 150);
}

function renderPanelLanguage(containerEl, selectedLang, key) {
  if (!containerEl) return;
  const reqId = String((Number(containerEl.dataset.idbReqId || 0) + 1));
  containerEl.dataset.idbReqId = reqId;

  // IndexedDB Translation or Tafseer selected directly
  if (typeof selectedLang === 'string' && selectedLang.startsWith('idb:')) {
    if (!window.quranStorage || !window.quranStorage.textStore) {
      containerEl.innerHTML = `<div class="ayat-output-border text-xs text-amber-300">IndexedDB storage is still initializing...</div>`;
      return;
    }
    const isTrans = selectedLang.startsWith('idb:trans:');
    const targetId = selectedLang.slice(isTrans ? 10 : 11);
    const surahNum = state.surah;
    const ayatNum = state.ayat;

    window.quranStorage.textStore.getAyahBundle(surahNum, ayatNum, {
      translationIds: isTrans ? [targetId] : [],
      tafsirIds: isTrans ? [] : [targetId]
    }).then((bundle) => {
      if (containerEl.dataset.idbReqId !== reqId) return;
      const hit = isTrans ? (bundle.translations && bundle.translations[0]) : (bundle.tafseers && bundle.tafseers[0]);
      const meta = isTrans ? idbMetaCatalog.translations.get(targetId) : idbMetaCatalog.tafseers.get(targetId);
      if (hit && hit.text) {
        containerEl.innerHTML = formatIdbTextBlock(hit.text, meta ? meta.language : (isTrans ? '' : 'ur'));
      } else {
        containerEl.innerHTML = `<div class="ayat-output-border text-xs text-slate-400">No entry for ${surahNum}:${ayatNum} in "${escapeHtml(meta ? meta.name : targetId)}".</div>`;
      }
    }).catch((err) => {
      if (containerEl.dataset.idbReqId !== reqId) return;
      containerEl.innerHTML = `<div class="ayat-output-border text-xs text-rose-300">IndexedDB read error: ${escapeHtml(err.message || String(err))}</div>`;
    });
    return;
  }

  if (!quranDataLoaded) {
    containerEl.innerHTML = `<div class="ayat-output-border border-rose-600 bg-rose-950/90 text-left space-y-2"><div class="text-sm font-bold text-rose-300">Quran Text Unavailable</div><div class="text-xs text-rose-200">${escapeHtml(quranDataError)}</div><button onclick="fetchAllJSON(false)" class="bg-sky-600 text-white text-xs font-bold px-3 py-1.5 rounded">Retry</button></div>`;
    return;
  }

  if (selectedLang === "Show All") {
    containerEl.innerHTML = LANG_OPTIONS.map(l => `<div class="w-full bg-[#1e293b]/80 p-2.5 rounded-xl border border-slate-600/80 mb-2"><div class="text-[10px] text-sky-400 font-bold mb-1.5 uppercase text-left">${LANG_LABELS[l] || l}</div>${formatText(l, getText(l, key))}</div>`).join('');

    if (window.quranStorage && window.quranStorage.textStore) {
      const surahNum = state.surah;
      const ayatNum = state.ayat;
      window.quranStorage.textStore.getAyahBundle(surahNum, ayatNum).then((bundle) => {
        if (containerEl.dataset.idbReqId !== reqId) return;
        let extraHtml = '';
        for (const t of (bundle.translations || [])) {
          const meta = idbMetaCatalog.translations.get(t.translationId);
          const label = meta ? meta.name : t.translationId;
          extraHtml += `<div class="w-full bg-[#1e293b]/80 p-2.5 rounded-xl border border-teal-700/70 mb-2"><div class="text-[10px] text-teal-400 font-bold mb-1.5 uppercase text-left">[DB Trans] ${escapeHtml(label)}</div>${formatIdbTextBlock(t.text, meta ? meta.language : '')}</div>`;
        }
        for (const tf of (bundle.tafseers || [])) {
          const meta = idbMetaCatalog.tafseers.get(tf.tafsirId);
          const label = meta ? meta.name : tf.tafsirId;
          extraHtml += `<div class="w-full bg-[#1e293b]/80 p-2.5 rounded-xl border border-teal-700/70 mb-2"><div class="text-[10px] text-teal-400 font-bold mb-1.5 uppercase text-left">[DB Tafseer] ${escapeHtml(label)}</div>${formatIdbTextBlock(tf.text, meta ? meta.language : 'ur')}</div>`;
        }
        if (extraHtml) containerEl.insertAdjacentHTML('beforeend', extraHtml);
      }).catch(() => {});
    }
  } else {
    containerEl.innerHTML = formatText(selectedLang, getText(selectedLang, key));
  }
}

function renderUI() {
  ensureValidFolderIdx();
  const key = getTrackKey(state.surah, state.ayat);
  const trackName = getTrackStr(state.surah, state.ayat);
  const activeFolder = appConfig.folders[state.folderIdx];
  const folderLabel = getDisplayLabel(activeFolder);
  const effRate = computeEffectivePlaybackRate(activeFolder);

  const topLang = appConfig.topPanelLang || "Arabic";
  const bottomLang = appConfig.bottomPanelLang || "Urdu";
  if (dom.topLangSelect && dom.topLangSelect.value !== topLang) dom.topLangSelect.value = topLang;
  if (dom.bottomLangSelect && dom.bottomLangSelect.value !== bottomLang) dom.bottomLangSelect.value = bottomLang;
  if (dom.topInfoBadge) dom.topInfoBadge.textContent = `${state.surah}:${state.ayat}`;

  renderPanelLanguage(dom.topPanelContent, topLang, key);
  renderPanelLanguage(dom.bottomPanelContent, bottomLang, key);

  let peekStr = "";
  if (state.peekPhase === 'PEEKING') {
    const retFolder = appConfig.folders[state.peekReturnFolderIdx];
    peekStr = ` (Peek->${retFolder ? getDisplayLabel(retFolder) : 'Return'})`;
    if (dom.peekBadge) { dom.peekBadge.classList.remove('hidden'); dom.peekBadge.textContent = "Peeking..."; }
  } else if (state.peekPhase === 'RETURNING') {
    peekStr = ` (Returned)`;
    if (dom.peekBadge) { dom.peekBadge.classList.remove('hidden'); dom.peekBadge.textContent = "Returned"; }
  } else if (dom.peekBadge) {
    dom.peekBadge.classList.add('hidden');
  }

  const speedTag = effRate !== (appConfig.speed || 1.0) ? ` [${effRate}x]` : '';
  if (dom.trackLabel) dom.trackLabel.textContent = `${trackName} (${folderLabel})${speedTag}${peekStr}`;
  if (dom.iconPlay && dom.iconPause) {
    dom.iconPlay.classList.toggle('hidden', state.isPlaying);
    dom.iconPause.classList.toggle('hidden', !state.isPlaying);
  }
}

onEvt('topLangSelect', 'change', (e) => { appConfig.topPanelLang = e.target.value; saveConfig(); renderUI(); });
onEvt('bottomLangSelect', 'change', (e) => { appConfig.bottomPanelLang = e.target.value; saveConfig(); renderUI(); });
onEvt('btnDismissAudioError', 'click', clearAudioError);
onEvt('btnBannerSelectRoot', 'click', () => handleSelectRootFolder());

// --- Audio Engine + Rolling Background Cache (-1, 0, +1, +2, +3 across Cont folders) ---
function getCurrentTrackSignature() {
  const activeFolder = appConfig.folders[state.folderIdx];
  return activeFolder ? (getReciterName(activeFolder).toLowerCase() + "::" + getTrackStr(state.surah, state.ayat)) : "";
}

function offsetTrack(startSurah, startAyat, delta) {
  let s = startSurah;
  let a = startAyat;
  const step = delta >= 0 ? 1 : -1;
  const count = Math.abs(delta);
  for (let i = 0; i < count; i++) {
    a += step;
    if (step > 0) {
      if (a > (AYAT_COUNTS[s] || 1)) { s++; a = 1; }
      if (s > TOTAL_SURAHS) { s = 1; a = 1; }
    } else {
      if (a < 1) { s--; a = s >= 1 ? AYAT_COUNTS[s] : 1; }
      if (s < 1) { s = TOTAL_SURAHS; a = AYAT_COUNTS[s]; }
    }
  }
  return { surah: s, ayat: a };
}

function triggerRollingBackgroundCache() {
  if (!storageAdapter || typeof storageAdapter.cacheRollingBatch !== 'function') return;

  const targetFolders = [];
  const seen = new Set();
  const activeFolder = appConfig.folders[state.folderIdx];
  if (activeFolder) {
    const r = getReciterName(activeFolder);
    if (r && !seen.has(r.toLowerCase())) { seen.add(r.toLowerCase()); targetFolders.push(r); }
  }
  appConfig.folders.forEach(f => {
    if (f && f.include && f.cont) {
      const r = getReciterName(f);
      if (r && !seen.has(r.toLowerCase())) { seen.add(r.toLowerCase()); targetFolders.push(r); }
    }
  });
  if (targetFolders.length === 0) return;

  const offsets = [0, 1, 2, 3, -1];
  const batchItems = [];
  for (let o = 0; o < offsets.length; o++) {
    const pos = offsetTrack(state.surah, state.ayat, offsets[o]);
    const fn = getTrackStr(pos.surah, pos.ayat);
    for (let f = 0; f < targetFolders.length; f++) {
      const reciter = targetFolders[f];
      const urls = getOnlineCandidateUrls(reciter, pos.surah, pos.ayat);
      if (urls.length > 0) batchItems.push({ reciter: reciter, filename: fn, urls: urls });
    }
  }
  if (batchItems.length > 0) storageAdapter.cacheRollingBatch(batchItems).catch(() => {});
}

async function loadAudio(autoPlay) {
  ensureValidFolderIdx();
  clearAudioError();
  const activeFolder = appConfig.folders[state.folderIdx];
  if (!activeFolder) {
    state.isPlaying = false;
    showAudioError("No audio folder configured.", false);
    renderUI();
    return false;
  }

  const reciter = getReciterName(activeFolder);
  const track = getTrackStr(state.surah, state.ayat);
  const rate = computeEffectivePlaybackRate(activeFolder);
  const onlineUrls = getOnlineCandidateUrls(reciter, state.surah, state.ayat);

  const res = await storageAdapter.loadAudio(reciter, track, rate, Boolean(autoPlay), activeFolder.path, onlineUrls);
  if (!res || !res.ok) {
    state.isPlaying = false;
    state.loadedTrackSignature = "";
    showAudioError((res && res.error) || `Cannot play ${track} in "${getDisplayLabel(activeFolder)}".`, Boolean(res && res.permissionRevoked));
    renderUI();
    return false;
  }

  state.loadedTrackSignature = getCurrentTrackSignature();
  if (autoPlay) {
    state.isPlaying = true;
    triggerRollingBackgroundCache();
  }
  return true;
}

async function togglePlay() {
  if (state.isPlaying) {
    await storageAdapter.pauseAudio();
    state.isPlaying = false;
    saveConfig();
    renderUI();
    return;
  }

  const expectedSig = getCurrentTrackSignature();
  if (!state.loadedTrackSignature || state.loadedTrackSignature !== expectedSig) {
    const ok = await loadAudio(true);
    if (!ok) return;
  } else {
    await storageAdapter.setPlaybackRate(computeEffectivePlaybackRate(appConfig.folders[state.folderIdx]));
    const res = await storageAdapter.resumeAudio();
    if (!res || !res.ok) {
      const ok = await loadAudio(true);
      if (!ok) return;
    } else {
      state.isPlaying = true;
      triggerRollingBackgroundCache();
    }
  }
  saveConfig();
  renderUI();
}

storageAdapter.onTimeUpdate((info) => {
  const cur = Number(info && info.currentTime) || 0;
  const dur = Number(info && info.duration) || 0;
  if (dom.timeLabel) dom.timeLabel.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
  const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
  if (dom.seekBar) { dom.seekBar.value = pct; dom.seekBar.style.setProperty('--value', `${pct}%`); }
});

storageAdapter.onPlaybackError((err) => {
  state.isPlaying = false;
  state.loadedTrackSignature = "";
  showAudioError((err && err.message) || "Audio playback failed.", Boolean(err && err.permissionRevoked));
  renderUI();
});

storageAdapter.onPermissionRevoked((info) => {
  state.isPlaying = false;
  state.loadedTrackSignature = "";
  showAudioError((info && info.message) || "Quran_Player_Data permission revoked.", true);
  refreshRootFolderStatusUI();
  renderUI();
});

onEvt('seekBar', 'input', (e) => {
  const dur = storageAdapter.getAudioDuration();
  if (dur > 0) storageAdapter.seekAudio((Number(e.target.value) / 100) * dur);
});

function stepTrack(direction) {
  const pos = offsetTrack(state.surah, state.ayat, direction);
  state.surah = pos.surah;
  state.ayat = pos.ayat;
}

storageAdapter.onPlaybackEnded(async () => {
  if (state.peekPhase === 'PEEKING') {
    state.peekPhase = 'RETURNING';
    state.folderIdx = state.peekReturnFolderIdx;
    state.folderPath = appConfig.folders[state.folderIdx]?.path || state.folderPath;
    state.surah = state.peekReturnTrack.surah;
    state.ayat = state.peekReturnTrack.ayat;
  } else if (state.peekPhase === 'RETURNING') {
    state.peekPhase = 'NONE';
    handleContinuousStep();
  } else {
    handleContinuousStep();
  }
  state.loadedTrackSignature = "";
  saveConfig();
  renderUI();
  await loadAudio(true);
  renderUI();
});

function handleContinuousStep() {
  const contFolders = appConfig.folders.map((f, idx) => (f.include && f.cont ? idx : -1)).filter(idx => idx !== -1);
  if (contFolders.length === 0) {
    ensureValidFolderIdx();
    stepTrack(1);
  } else {
    const currentInList = contFolders.indexOf(state.folderIdx);
    if (currentInList !== -1 && currentInList < contFolders.length - 1) {
      state.folderIdx = contFolders[currentInList + 1];
    } else {
      stepTrack(1);
      state.folderIdx = contFolders[0];
    }
    state.folderPath = appConfig.folders[state.folderIdx].path;
  }
}

// --- Button Controls ---
function flashBtn(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 200);
}

async function actionNextTrack() { flashBtn('btnNext'); state.peekPhase = 'NONE'; stepTrack(1); state.loadedTrackSignature = ""; saveConfig(); renderUI(); await loadAudio(state.isPlaying); renderUI(); }
async function actionPrevTrack() { flashBtn('btnPrev'); state.peekPhase = 'NONE'; stepTrack(-1); state.loadedTrackSignature = ""; saveConfig(); renderUI(); await loadAudio(state.isPlaying); renderUI(); }
async function actionFolderUp() { flashBtn('btnFolderUp'); await initiatePeek(-1); }
async function actionFolderDown() { flashBtn('btnFolderDown'); await initiatePeek(1); }

async function initiatePeek(dir) {
  const includedIndices = appConfig.folders.map((f, idx) => (f.include ? idx : -1)).filter(idx => idx !== -1);
  if (includedIndices.length === 0) return;
  if (state.peekPhase !== 'PEEKING') {
    state.peekReturnFolderIdx = state.folderIdx;
    state.peekReturnTrack = { surah: state.surah, ayat: state.ayat };
  }
  state.peekPhase = 'PEEKING';
  const curPos = includedIndices.indexOf(state.folderIdx);
  let nextPos = (curPos === -1 ? 0 : curPos) + dir;
  if (nextPos >= includedIndices.length) nextPos = 0;
  if (nextPos < 0) nextPos = includedIndices.length - 1;
  state.folderIdx = includedIndices[nextPos];
  state.folderPath = appConfig.folders[state.folderIdx].path;
  state.loadedTrackSignature = "";
  saveConfig();
  renderUI();
  await loadAudio(true);
  renderUI();
}

onEvt('btnPlay', 'click', () => { flashBtn('btnPlay'); togglePlay(); });
onEvt('btnNext', 'click', actionNextTrack);
onEvt('btnPrev', 'click', actionPrevTrack);
onEvt('btnFolderUp', 'click', actionFolderUp);
onEvt('btnFolderDown', 'click', actionFolderDown);

onEvt('speedSelect', 'change', async (e) => {
  const spd = parseFloat(e.target.value);
  appConfig.speed = spd;
  const disp = document.getElementById('speedDisplay');
  if (disp) disp.textContent = spd + "x";
  await storageAdapter.setPlaybackRate(computeEffectivePlaybackRate(appConfig.folders[state.folderIdx]));
  saveConfig();
  renderUI();
});

// --- Settings Modal ---
async function handleSelectRootFolder() {
  const result = await storageAdapter.selectRootFolder();
  if (!result || result.cancelled) {
    if (result && result.error) showPresetStatus(result.error);
    return;
  }
  if (!result.ok) {
    showPresetStatus(result.error || "Could not select Quran_Player_Data folder.");
    return;
  }
  clearAudioError();
  await refreshRootFolderStatusUI();
  await discoverMP3Folders();
  state.loadedTrackSignature = "";
  renderSettingsFoldersList();
  renderUI();
  showPresetStatus(`Storage set to "${result.path || result.displayName}".`);
}
window.handleSelectRootFolder = handleSelectRootFolder;

onEvt('btnSelectRootFolder', 'click', handleSelectRootFolder);
onEvt('btnRescanRootFolders', 'click', async () => {
  syncFormFromModalToAppConfig();
  await discoverMP3Folders();
  renderSettingsFoldersList();
  renderUI();
  showPresetStatus(`Rescanned folders (${appConfig.folders.length} available).`);
});

function updateSettingsHeaderBadges() {
  const badge = document.getElementById('activeProfileBadge');
  const posBadge = document.getElementById('liveSavedPosBadge');
  const activeFolderLabel = getDisplayLabel(appConfig.folders[state.folderIdx]);
  if (badge) {
    const nameLabel = (appConfig.profileName === DEFAULT_PROFILE_KEY) ? "Current Settings" : (appConfig.profileName || "Current Settings");
    badge.textContent = `Active: ${nameLabel} (Auto-Saved ${state.surah}:${state.ayat})`;
  }
  if (posBadge) posBadge.textContent = `Surah ${state.surah} : Ayat ${state.ayat} (${activeFolderLabel})`;
}

function showPresetStatus(msg) {
  const el = document.getElementById('presetStatusMsg');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3500);
}

function populatePresetsDropdown(selectedKey) {
  const sel = document.getElementById('selSavedPresets');
  if (!sel) return;
  if (!namedProfiles[DEFAULT_PROFILE_KEY]) namedProfiles[DEFAULT_PROFILE_KEY] = createSettingsSnapshot(DEFAULT_PROFILE_KEY);
  const keys = [DEFAULT_PROFILE_KEY, ...Object.keys(namedProfiles).filter(k => k !== DEFAULT_PROFILE_KEY)];
  sel.innerHTML = keys.map(k => `<option value="${escapeHtml(k)}" ${(selectedKey || appConfig.profileName) === k ? 'selected' : ''}>${escapeHtml(k === DEFAULT_PROFILE_KEY ? 'Current Settings' : k)}</option>`).join('');
}

function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderSettingsFoldersList() {
  const header = document.getElementById('foldersHeaderTitle');
  if (header) header.textContent = `Reciter Folders (${appConfig.folders.length}) - Play Order`;
  if (!dom.foldersConfigList) return;
  const total = appConfig.folders.length;
  const headerRow = `<div class="flex items-center justify-between gap-2 px-2 pb-1 text-[11px] font-bold text-sky-400 select-none"><div class="flex items-center gap-1.5 shrink-0"><span class="w-7 text-center">Cont</span><span class="text-slate-400 font-normal">Order</span></div><span class="flex-1 text-left px-1 text-slate-300">Reciter / Folder</span><span class="w-[62px] text-right">Speed</span></div>`;
  const rowsHtml = appConfig.folders.map((f, i) => {
    const displayLabel = getDisplayLabel(f);
    const fSpeed = normalizeFolderSpeed(f.speed);
    const isContActive = Boolean(f.include && f.cont);
    const speedOptionsHtml = FOLDER_SPEED_OPTIONS.map(spd => `<option value="${spd}" ${Math.abs(fSpeed - spd) < 0.01 ? 'selected' : ''}>${spd}x</option>`).join('');
    return `<div id="cfgRow${i}" class="flex items-center justify-between gap-1.5 p-2 bg-[#1e293b] rounded-lg border border-slate-600 transition-opacity ${f.include ? '' : 'opacity-40'}"><div class="flex items-center gap-1 shrink-0"><button type="button" id="cfgContBtn${i}" onclick="toggleContSerial(${i})" class="cont-serial-btn ${isContActive ? 'active' : ''}">${i + 1}</button><button type="button" onclick="moveFolder(${i}, -1)" ${i === 0 ? 'disabled' : ''} class="w-7 h-7 bg-[#0f172a] hover:bg-slate-700 border border-slate-600 rounded flex items-center justify-center text-sky-300 disabled:opacity-30"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7"></path></svg></button><button type="button" onclick="moveFolder(${i}, 1)" ${i === total - 1 ? 'disabled' : ''} class="w-7 h-7 bg-[#0f172a] hover:bg-slate-700 border border-slate-600 rounded flex items-center justify-center text-sky-300 disabled:opacity-30"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"></path></svg></button></div><label class="flex items-center gap-2 font-bold min-w-0 flex-1 cursor-pointer"><input type="checkbox" id="cfgInc${i}" class="w-4 h-4 accent-emerald-500 shrink-0" ${f.include ? 'checked' : ''} onchange="toggleFolderRowGrey(${i}, this.checked)"><span class="text-white text-xs sm:text-sm truncate">${escapeHtml(displayLabel)}</span></label><select id="cfgSpd${i}" onchange="changeFolderSpeed(${i}, this.value)" class="bg-[#0f172a] border border-slate-600 rounded px-1.5 py-1 text-xs font-mono font-bold text-amber-300 shrink-0 cursor-pointer">${speedOptionsHtml}</select></div>`;
  }).join('');
  dom.foldersConfigList.innerHTML = headerRow + rowsHtml;
}

function toggleContSerial(index) {
  const folder = appConfig.folders[index];
  if (!folder) return;
  if (!folder.include) { folder.include = true; folder.cont = true; }
  else { folder.cont = !folder.cont; }
  ensureValidFolderIdx(); saveConfig(); renderSettingsFoldersList(); renderUI();
}

async function changeFolderSpeed(index, rawVal) {
  const folder = appConfig.folders[index];
  if (!folder) return;
  folder.speed = normalizeFolderSpeed(rawVal);
  saveConfig(); renderUI();
  if (index === state.folderIdx && storageAdapter) {
    await storageAdapter.setPlaybackRate(computeEffectivePlaybackRate(folder));
  }
}

function moveFolder(index, direction) {
  syncFormFromModalToAppConfig();
  const targetIdx = index + direction;
  if (targetIdx < 0 || targetIdx >= appConfig.folders.length) return;
  const activeReciter = appConfig.folders[state.folderIdx] ? getReciterName(appConfig.folders[state.folderIdx]).toLowerCase() : "";
  const temp = appConfig.folders[index];
  appConfig.folders[index] = appConfig.folders[targetIdx];
  appConfig.folders[targetIdx] = temp;
  if (activeReciter) {
    const newActiveIdx = appConfig.folders.findIndex(f => getReciterName(f).toLowerCase() === activeReciter);
    if (newActiveIdx !== -1) { state.folderIdx = newActiveIdx; state.folderPath = appConfig.folders[newActiveIdx].path; }
  }
  ensureValidFolderIdx(); saveConfig(); renderSettingsFoldersList(); renderUI();
}

function syncFormFromModalToAppConfig() {
  const compatSel = document.getElementById('selArabicCompat');
  if (compatSel) appConfig.arabicCompat = compatSel.value;
  appConfig.folders.forEach((f, i) => {
    const incEl = document.getElementById(`cfgInc${i}`);
    const spdEl = document.getElementById(`cfgSpd${i}`);
    if (incEl) { f.include = incEl.checked; if (!f.include) f.cont = false; }
    if (spdEl) f.speed = normalizeFolderSpeed(spdEl.value);
  });
  ensureValidFolderIdx();
}

function toggleFolderRowGrey(index, isIncluded) {
  const folder = appConfig.folders[index];
  if (folder) { folder.include = Boolean(isIncluded); if (!folder.include) folder.cont = false; }
  ensureValidFolderIdx(); saveConfig(); renderSettingsFoldersList(); renderUI();
}

window.toggleContSerial = toggleContSerial;
window.changeFolderSpeed = changeFolderSpeed;
window.toggleFolderRowGrey = toggleFolderRowGrey;
window.moveFolder = moveFolder;
window.fetchAllJSON = fetchAllJSON;

async function exportTextFileCrossPlatform(filename, content, mimeType, successLabel) {
  if (storageAdapter && typeof storageAdapter.saveTextFile === 'function') {
    const res = await storageAdapter.saveTextFile(filename, content, mimeType);
    if (res && res.ok) { showPresetStatus(`Saved ${res.displayName || filename}.`); return; }
    if (res && res.cancelled) { showPresetStatus('Save cancelled.'); return; }
    if (res && !res.fallbackBlob && res.error) { showPresetStatus(res.error); return; }
  }
  const blob = new Blob([content], { type: mimeType + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showPresetStatus(successLabel || `Downloaded ${filename}.`);
}

onEvt('btnSettings', 'click', async () => {
  flashBtn('btnSettings');
  const inpS = document.getElementById('inpSurah');
  const inpA = document.getElementById('inpAyat');
  const selC = document.getElementById('selArabicCompat');
  const jErr = document.getElementById('jumpErrorMsg');
  if (inpS) inpS.value = state.surah;
  if (inpA) inpA.value = state.ayat;
  if (selC) selC.value = appConfig.arabicCompat || "auto";
  if (jErr) jErr.classList.add('hidden');
  updateSettingsHeaderBadges();
  updateQuranSourceBadgeUI();
  populatePresetsDropdown(appConfig.profileName);
  renderSettingsFoldersList();
  await refreshRootFolderStatusUI();
  if (dom.settingsModal) dom.settingsModal.classList.remove('hidden');
});

onEvt('inpImportQuranJson', 'change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const rawText = String(ev.target.result || '');
      if (parseQuranDataObject(JSON.parse(rawText))) {
        pendingCustomQuranRaw = rawText;
        quranSourceMode = "preview";
        updateQuranSourceBadgeUI(); renderUI();
        showQuranStatus(`Loaded "${file.name}" for preview. Tap Save to keep it after restart.`, false);
      } else {
        showQuranStatus("File did not match expected Quran format.", true);
      }
    } catch (err) { showQuranStatus("Invalid file format: " + err.message, true); }
  };
  reader.readAsText(file);
  e.target.value = '';
});

onEvt('btnSaveCustomQuran', 'click', async () => {
  if (!pendingCustomQuranRaw) { showQuranStatus("Load a Quran file first before saving.", true); return; }
  try {
    await saveCustomQuranToDB(pendingCustomQuranRaw);
    pendingCustomQuranRaw = null;
    quranSourceMode = "custom";
    updateQuranSourceBadgeUI();
    showQuranStatus("Saved! Your updated Quran text will stay loaded after restart.", false);
  } catch (err) { showQuranStatus("Failed to save Quran text: " + (err.message || err), true); }
});

onEvt('btnResetDefaultQuran', 'click', async () => {
  await clearCustomQuranFromDB();
  pendingCustomQuranRaw = null;
  const ok = await fetchAllJSON(true);
  showQuranStatus(ok ? "Restored built-in default Quran text." : "Could not restore built-in default Quran text.", !ok);
});

onEvt('btnExportMP3Txt', 'click', async () => {
  syncFormFromModalToAppConfig();
  const lines = ["# Format: path_to_folder, Label", ...appConfig.folders.map(f => `${f.path}, ${getDisplayLabel(f)}`)];
  await exportTextFileCrossPlatform('MP3.txt', lines.join('\n') + '\n', 'text/plain', `Downloaded MP3.txt (${appConfig.folders.length} folders).`);
});

onEvt('inpImportMP3Txt', 'change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const entries = parseMP3Txt(ev.target.result);
    if (entries.length > 0) {
      mergeDiscoveredFolders(entries, true);
      renderSettingsFoldersList(); renderUI();
      showPresetStatus(`Loaded ${entries.length} folder(s) from "${file.name}".`);
    } else {
      showPresetStatus(`No valid lines found in "${file.name}".`);
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

onEvt('selArabicCompat', 'change', (e) => { appConfig.arabicCompat = e.target.value; saveConfig(); renderUI(); });

onEvt('btnSaveNamedPreset', 'click', () => {
  syncFormFromModalToAppConfig();
  const s = parseInt(document.getElementById('inpSurah')?.value, 10);
  const a = parseInt(document.getElementById('inpAyat')?.value, 10);
  if (s >= 1 && s <= 114 && a >= 1 && a <= AYAT_COUNTS[s]) { state.surah = s; state.ayat = a; }
  const nameInput = document.getElementById('inpPresetName');
  const customName = (nameInput ? nameInput.value.trim() : '') || DEFAULT_PROFILE_KEY;
  saveNamedPreset(customName);
  if (nameInput) nameInput.value = '';
  renderUI();
  showPresetStatus(`Saved settings & position (${state.surah}:${state.ayat}) as "${customName}".`);
});

onEvt('btnLoadPreset', 'click', async () => {
  const sel = document.getElementById('selSavedPresets');
  if (!sel || !namedProfiles[sel.value]) return;
  applySettingsSnapshot(namedProfiles[sel.value]);
  state.loadedTrackSignature = "";
  saveConfig();
  const inpS = document.getElementById('inpSurah');
  const inpA = document.getElementById('inpAyat');
  if (inpS) inpS.value = state.surah;
  if (inpA) inpA.value = state.ayat;
  renderSettingsFoldersList(); renderUI();
  await loadAudio(state.isPlaying);
  renderUI();
  showPresetStatus(`Loaded "${sel.value === DEFAULT_PROFILE_KEY ? 'Current Settings' : sel.value}" (${state.surah}:${state.ayat}).`);
});

onEvt('btnDeletePreset', 'click', () => {
  const sel = document.getElementById('selSavedPresets');
  if (!sel) return;
  if (sel.value === DEFAULT_PROFILE_KEY) { showPresetStatus(`"Current Settings" cannot be deleted.`); return; }
  delete namedProfiles[sel.value];
  localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(namedProfiles));
  appConfig.profileName = DEFAULT_PROFILE_KEY;
  populatePresetsDropdown(DEFAULT_PROFILE_KEY);
  showPresetStatus(`Deleted profile "${sel.value}".`);
});

onEvt('btnExportSettingsFile', 'click', async () => {
  syncFormFromModalToAppConfig();
  saveConfig();
  const dataStr = JSON.stringify(namedProfiles[DEFAULT_PROFILE_KEY], null, 2);
  const fileName = `${appConfig.profileName || DEFAULT_PROFILE_KEY}.json`;
  await exportTextFileCrossPlatform(fileName, dataStr, 'application/json', `Downloaded ${fileName}.`);
});

onEvt('inpImportSettingsFile', 'change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      applySettingsSnapshot(parsed);
      state.loadedTrackSignature = "";
      saveNamedPreset(parsed.profileName || file.name.replace('.json', '') || DEFAULT_PROFILE_KEY);
      renderSettingsFoldersList(); renderUI();
      await loadAudio(false);
      showPresetStatus(`Imported settings (${state.surah}:${state.ayat}).`);
    } catch (err) { showPresetStatus("Invalid settings JSON file."); }
  };
  reader.readAsText(file);
  e.target.value = '';
});

onEvt('btnCloseSettings', 'click', async () => {
  syncFormFromModalToAppConfig();
  saveConfig();
  if (storageAdapter) await storageAdapter.setPlaybackRate(computeEffectivePlaybackRate(appConfig.folders[state.folderIdx]));
  renderUI();
  if (dom.settingsModal) dom.settingsModal.classList.add('hidden');
});

onEvt('btnJump', 'click', async () => {
  const s = parseInt(document.getElementById('inpSurah')?.value, 10);
  const a = parseInt(document.getElementById('inpAyat')?.value, 10);
  const errEl = document.getElementById('jumpErrorMsg');
  if (s >= 1 && s <= 114 && a >= 1 && a <= AYAT_COUNTS[s]) {
    if (errEl) errEl.classList.add('hidden');
    syncFormFromModalToAppConfig();
    state.surah = s; state.ayat = a; state.peekPhase = 'NONE'; state.loadedTrackSignature = "";
    const firstContIdx = appConfig.folders.findIndex(f => f.include && f.cont);
    if (firstContIdx !== -1) { state.folderIdx = firstContIdx; state.folderPath = appConfig.folders[firstContIdx].path; }
    saveConfig(); renderUI();
    if (dom.settingsModal) dom.settingsModal.classList.add('hidden');
    await loadAudio(state.isPlaying); renderUI();
  } else if (errEl) {
    errEl.textContent = `Invalid Surah (1-114) or Ayat (1-${(s >= 1 && s <= 114) ? AYAT_COUNTS[s] : 286}).`;
    errEl.classList.remove('hidden');
  }
});

// --- Full-Folder Offline Downloader (12 Folders) ---
function setDownloadUiProgress(statusText, pct, detailText) {
  const box = document.getElementById('dlProgressBox');
  const st = document.getElementById('dlStatusText');
  const pt = document.getElementById('dlPercentText');
  const bar = document.getElementById('dlProgressBar');
  const det = document.getElementById('dlDetailText');
  if (box) box.classList.remove('hidden');
  if (st && statusText !== undefined) st.textContent = statusText;
  const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  if (pt) pt.textContent = clamped + '%';
  if (bar) bar.style.width = clamped + '%';
  if (det && detailText !== undefined) det.textContent = detailText;
}

function setDownloadMessage(msg, isError) {
  const el = document.getElementById('dlMsgText');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden', 'text-emerald-400', 'text-rose-400');
  el.classList.add(isError ? 'text-rose-400' : 'text-emerald-400');
}

function updateSurahRangeVisibility() {
  const box = document.getElementById('dlSurahRangeBox');
  if (!box) return;
  const indRadio = document.getElementById('dlModeIndividual');
  const isInd = Boolean(indRadio && indRadio.checked);
  const anyTafseer = DOWNLOAD_SOURCES.some(src => src.type === 'tafseer' && document.getElementById(src.checkboxId)?.checked);
  box.classList.toggle('hidden', !(isInd || anyTafseer));
}

function buildDownloadItemsForSource(src, fromSurah, toSurah) {
  const items = [];
  const start = Math.max(1, Math.min(114, fromSurah));
  const end = Math.max(start, Math.min(114, toSurah));
  for (let s = start; s <= end; s++) {
    const maxA = AYAT_COUNTS[s] || 0;
    for (let a = 1; a <= maxA; a++) {
      items.push({ filename: getTrackStr(s, a), urls: getOnlineCandidateUrls(src.folderName, s, a) });
    }
  }
  return items;
}

storageAdapter.onDownloadProgress((info) => {
  if (!info) return;
  if (dom.downloadModal && !dom.downloadModal.classList.contains('hidden')) {
    setDownloadUiProgress(info.status || 'Downloading...', Number(info.percent) || 0, info.detail || '');
  }
});

onEvt('btnOpenDownloadModal', 'click', () => {
  const msgEl = document.getElementById('dlMsgText');
  if (msgEl) msgEl.classList.add('hidden');
  updateSurahRangeVisibility();
  if (dom.downloadModal) dom.downloadModal.classList.remove('hidden');
});

onEvt('btnCloseDownloadModal', 'click', () => {
  if (isDownloadingMp3) { setDownloadMessage('Download is running. Tap Cancel first.', true); return; }
  if (dom.downloadModal) dom.downloadModal.classList.add('hidden');
});

onEvt('dlModeZip', 'change', updateSurahRangeVisibility);
onEvt('dlModeIndividual', 'change', updateSurahRangeVisibility);
DOWNLOAD_SOURCES.forEach(src => onEvt(src.checkboxId, 'change', updateSurahRangeVisibility));

onEvt('btnCancelDownload', 'click', async () => {
  downloadCancelRequested = true;
  setDownloadUiProgress('Cancelling...', 0, 'Stopping download...');
  await storageAdapter.cancelDownload();
});

onEvt('btnStartDownload', 'click', async () => {
  if (isDownloadingMp3) return;
  const selectedSources = DOWNLOAD_SOURCES.filter(src => document.getElementById(src.checkboxId)?.checked);
  if (selectedSources.length === 0) { setDownloadMessage('Please select at least one folder.', true); return; }

  // On Android: ensure Read+Write SAF access to Quran_Player_Data once before full folder download
  if (storageAdapter && storageAdapter.platform.isAndroid) {
    const curRoot = await storageAdapter.getSelectedRootFolder();
    if (!curRoot || !curRoot.isSafWriteReady) {
      setDownloadMessage('Please select or create "Quran_Player_Data" on Internal Storage and tap Allow...', false);
      const pick = await storageAdapter.selectRootFolder();
      if (!pick || pick.cancelled) { setDownloadMessage('Download cancelled (folder permission not granted).', true); return; }
      if (!pick.ok || pick.canWrite === false) { setDownloadMessage(pick.error || 'Write permission required on Quran_Player_Data.', true); return; }
      await refreshRootFolderStatusUI();
    }
  }

  const modeZipEl = document.getElementById('dlModeZip');
  const isZipMode = !modeZipEl || modeZipEl.checked;
  const sFrom = parseInt(document.getElementById('dlSurahFrom')?.value, 10) || 1;
  const sTo = parseInt(document.getElementById('dlSurahTo')?.value, 10) || 114;

  isDownloadingMp3 = true;
  downloadCancelRequested = false;
  const btnStart = document.getElementById('btnStartDownload');
  const btnCancel = document.getElementById('btnCancelDownload');
  const msgEl = document.getElementById('dlMsgText');
  if (btnStart) btnStart.disabled = true;
  if (btnCancel) btnCancel.classList.remove('hidden');
  if (msgEl) msgEl.classList.add('hidden');

  let completedCount = 0;
  let lastSavedPath = "";
  let lastError = "";

  try {
    for (let i = 0; i < selectedSources.length; i++) {
      if (downloadCancelRequested) break;
      const src = selectedSources[i];
      const prefix = `[${i + 1}/${selectedSources.length}] ${src.folderName}`;
      const useZipForThis = isZipMode && src.type === 'everyayah' && Boolean(src.zipUrl);

      let res;
      if (useZipForThis) {
        setDownloadUiProgress(`${prefix}: Downloading ZIP...`, 0, src.zipUrl);
        res = await storageAdapter.downloadMp3Zip(src.folderName, src.zipUrl);
      } else {
        const items = buildDownloadItemsForSource(src, sFrom, sTo);
        setDownloadUiProgress(`${prefix}: Downloading MP3s...`, 0, `${items.length} ayahs (Surah ${sFrom}-${sTo})`);
        res = await storageAdapter.downloadIndividualMp3s(src.folderName, items);
      }

      if (downloadCancelRequested || (res && res.cancelled)) { lastError = 'Download cancelled.'; break; }
      if (!res || !res.ok) { lastError = (res && res.error) || `Failed downloading ${src.folderName}.`; break; }
      if (res.savedPath) lastSavedPath = res.savedPath;
      completedCount++;
    }

    await discoverMP3Folders();
    state.loadedTrackSignature = "";
    renderSettingsFoldersList();
    renderUI();

    if (downloadCancelRequested) {
      setDownloadMessage('Download cancelled. Completed files remain saved offline.', true);
    } else if (lastError) {
      setDownloadMessage(lastError, true);
    } else {
      const locInfo = lastSavedPath ? ` in ${lastSavedPath}` : '';
      setDownloadUiProgress('All downloads complete!', 100, `Saved ${completedCount} folder(s)${locInfo}`);
      setDownloadMessage(`Success! Saved ${completedCount} folder(s)${locInfo}. Ready for offline playback.`, false);
    }
  } catch (e) {
    setDownloadMessage('Download error: ' + (e && e.message ? e.message : String(e)), true);
  } finally {
    isDownloadingMp3 = false;
    if (btnStart) btnStart.disabled = false;
    if (btnCancel) btnCancel.classList.add('hidden');
  }
});

// App Boot (Zero initial download, instant start at Surah 1, Ayat 1)
(async function initApp() {
  try {
    await loadConfig();
    await storageAdapter.init();
    detectUnsupportedArabicMarks();
    await fetchAllJSON(false);
    if (window.CustomTranslations && typeof window.CustomTranslations.init === 'function') {
      const builtInSet = {};
      Object.keys(LANG_LABELS).forEach(k => { builtInSet[k] = true; });
      await window.CustomTranslations.init({
        AYAT_COUNTS: AYAT_COUNTS,
        LANG_LABELS: LANG_LABELS,
        LANG_OPTIONS: LANG_OPTIONS,
        BUILTIN_LANG_SET: builtInSet,
        QURAN_IDB_STORE: QURAN_IDB_STORE,
        appConfig: appConfig,
        storageAdapter: storageAdapter,
        getTextDB: () => textDB,
        openQuranDB: openQuranDB,
        saveConfig: saveConfig,
        renderUI: renderUI,
        showQuranStatus: showQuranStatus,
        escapeHtml: escapeHtml
      });
    }
    await discoverMP3Folders();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        detectUnsupportedArabicMarks();
        renderUI();
      });
    }
  } catch (err) {
    console.error("App init error:", err);
    showAudioError("Startup error: " + (err && err.message ? err.message : String(err)));
  }
})();