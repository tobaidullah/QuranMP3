// storage/tafsir-import.worker.js
importScripts('db-schema.js');

const CHUNK_SIZE = 500;
const SAFETY_HEADROOM_BYTES = 25 * 1024 * 1024;

self.onmessage = async (event) => {
  const { type, payload } = event.data;
  if (type !== 'IMPORT_TAFSIR') return;

  const { tafsirId, name, language = 'ur', author = '', buffer } = payload;
  const manifestId = `tafsir:${tafsirId}`;
  let db;

  try {
    const estimatedNeeded = buffer.byteLength * 2 + SAFETY_HEADROOM_BYTES;
    const quotaOk = await hasEnoughSpace(estimatedNeeded);
    if (!quotaOk) {
      throw new Error('Insufficient storage space available for this tafseer dataset.');
    }

    self.postMessage({ type: 'status', tafsirId, stage: 'parsing' });

    const jsonString = new TextDecoder('utf-8').decode(buffer).replace(/^\uFEFF/, '');
    const rawData = JSON.parse(jsonString);
    const records = normalizeTafsirJson(rawData, tafsirId);

    if (records.length === 0) {
      throw new Error('Parsed JSON produced 0 valid tafseer entries. Check key structure.');
    }

    db = await self.QuranDB.openQuranDB();
    await putSingle(db, 'manifests', {
      id: manifestId,
      kind: 'tafsir',
      tafsirId,
      name,
      status: 'in_progress',
      processedCount: 0,
      totalCount: records.length,
      updatedAt: Date.now()
    });

    self.postMessage({ type: 'status', tafsirId, stage: 'writing', total: records.length });

    for (let i = 0; i < records.length; i += CHUNK_SIZE) {
      const chunk = records.slice(i, i + CHUNK_SIZE);
      await writeChunk(db, 'tafsir_entries', chunk);

      const processed = Math.min(i + chunk.length, records.length);
      self.postMessage({
        type: 'progress',
        tafsirId,
        processed,
        total: records.length,
        percent: Math.round((processed / records.length) * 100)
      });
    }

    const now = Date.now();
    await putSingle(db, 'tafsir_meta', {
      tafsirId,
      name,
      language,
      author,
      totalEntries: records.length,
      importedAt: now
    });

    await putSingle(db, 'manifests', {
      id: manifestId,
      kind: 'tafsir',
      tafsirId,
      name,
      status: 'complete',
      processedCount: records.length,
      totalCount: records.length,
      updatedAt: now
    });

    self.postMessage({ type: 'complete', tafsirId, totalEntries: records.length });
  } catch (err) {
    if (db) {
      await putSingle(db, 'manifests', {
        id: manifestId,
        kind: 'tafsir',
        tafsirId,
        name,
        status: 'error',
        errorMessage: err.message || String(err),
        updatedAt: Date.now()
      }).catch(() => {});
    }
    self.postMessage({ type: 'error', tafsirId, message: err.message || String(err) });
  } finally {
    if (db) db.close();
  }
};

function extractText(val) {
  if (typeof val === 'string') return val.trim();
  if (val && typeof val === 'object') {
    const candidate = val.text ?? val.tafsir ?? val.body ?? val.t ?? '';
    return typeof candidate === 'string' ? candidate.trim() : '';
  }
  return '';
}

function normalizeTafsirJson(raw, tafsirId) {
  const entries = [];
  const pushValid = (surah, ayah, text) => {
    const s = Number(surah);
    const a = Number(ayah);
    if (Number.isInteger(s) && s >= 1 && s <= 114 && Number.isInteger(a) && a >= 1 && text) {
      entries.push({ tafsirId, surah: s, ayah: a, text });
    }
  };

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const text = extractText(item);
      if (item.verse_key || item.ayah_key || item.key) {
        const key = String(item.verse_key || item.ayah_key || item.key);
        const [s, a] = key.split(':');
        pushValid(s, a, text);
      } else {
        pushValid(item.surah ?? item.sura ?? item.s, item.ayah ?? item.aya ?? item.a, text);
      }
    }
    return entries;
  }

  const rootObj = raw.ayahs || raw.verses || raw.data || raw;
  for (const [k, v] of Object.entries(rootObj)) {
    if (k.includes(':')) {
      const [s, a] = k.split(':');
      pushValid(s, a, extractText(v));
      continue;
    }

    const surahNum = Number(k);
    if (Number.isInteger(surahNum) && surahNum >= 1 && surahNum <= 114 && v && typeof v === 'object') {
      if (Array.isArray(v)) {
        v.forEach((item, idx) => {
          const ayahNum = item && typeof item === 'object' ? (item.ayah ?? idx + 1) : idx + 1;
          pushValid(surahNum, ayahNum, extractText(item));
        });
      } else {
        for (const [ayahKey, ayahVal] of Object.entries(v)) {
          pushValid(surahNum, ayahKey, extractText(ayahVal));
        }
      }
    }
  }
  return entries;
}

function writeChunk(db, storeName, items) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName], 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of items) store.put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
  });
}

function putSingle(db, storeName, item) {
  return writeChunk(db, storeName, [item]);
}

async function hasEnoughSpace(requiredBytes) {
  if (!navigator.storage || typeof navigator.storage.estimate !== 'function') return true;
  const { quota, usage } = await navigator.storage.estimate();
  if (typeof quota !== 'number' || typeof usage !== 'number') return true;
  return quota - usage >= requiredBytes;
}