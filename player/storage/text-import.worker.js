// storage/text-import.worker.js
importScripts('db-schema.js');

const CHUNK_SIZE = 500;

self.onmessage = async (event) => {
  const { type, payload } = event.data;
  if (type !== 'IMPORT_QURAN_TEXT' && type !== 'IMPORT_TRANSLATION') return;

  const isQuran = type === 'IMPORT_QURAN_TEXT';
  const targetStore = isQuran ? 'quran_text' : 'translations';
  const manifestId = isQuran ? 'quran_text:primary' : `translation:${payload.translationId}`;
  let db;

  try {
    self.postMessage({ type: 'status', manifestId, stage: 'parsing' });

    const rawText = new TextDecoder('utf-8').decode(payload.buffer).replace(/^\uFEFF/, '').trim();
    const records = parseTextDataset(rawText, {
      format: payload.format || 'auto',
      translationId: isQuran ? null : payload.translationId
    });

    if (records.length === 0) {
      throw new Error('Parsed 0 valid ayahs. Verify file encoding (UTF-8) and format.');
    }

    db = await self.QuranDB.openQuranDB();

    const metaFields = {
      id: manifestId,
      kind: isQuran ? 'quran_text' : 'translation',
      translationId: isQuran ? undefined : payload.translationId,
      name: payload.name || (isQuran ? 'Quran Text' : payload.translationId),
      language: payload.language || (isQuran ? 'ar' : 'unknown'),
      translator: payload.translator || '',
      direction: payload.direction || (payload.language === 'ar' || payload.language === 'ur' ? 'rtl' : 'ltr'),
      totalCount: records.length
    };

    await putSingle(db, 'manifests', Object.assign({}, metaFields, {
      status: 'in_progress', processedCount: 0, updatedAt: Date.now()
    }));

    if (isQuran && payload.clearFirst) {
      await clearStore(db, 'quran_text');
    }

    self.postMessage({ type: 'status', manifestId, stage: 'writing', total: records.length });

    for (let i = 0; i < records.length; i += CHUNK_SIZE) {
      const chunk = records.slice(i, i + CHUNK_SIZE);
      await writeChunk(db, targetStore, chunk);
      const processed = Math.min(i + chunk.length, records.length);
      self.postMessage({
        type: 'progress',
        manifestId,
        processed,
        total: records.length,
        percent: Math.round((processed / records.length) * 100)
      });
    }

    await putSingle(db, 'manifests', Object.assign({}, metaFields, {
      status: 'complete', processedCount: records.length, updatedAt: Date.now()
    }));

    self.postMessage({ type: 'complete', manifestId, totalEntries: records.length });
  } catch (err) {
    if (db) {
      await putSingle(db, 'manifests', {
        id: manifestId,
        kind: isQuran ? 'quran_text' : 'translation',
        status: 'error',
        errorMessage: err.message || String(err),
        updatedAt: Date.now()
      }).catch(() => {});
    }
    self.postMessage({ type: 'error', manifestId, message: err.message || String(err) });
  } finally {
    if (db) db.close();
  }
};

function parseTextDataset(rawText, { format, translationId }) {
  const isJson = format === 'json' || (format === 'auto' && (rawText.startsWith('{') || rawText.startsWith('[')));
  const entries = [];

  const pushValid = (surah, ayah, text, extra = null) => {
    const s = Number(surah);
    const a = Number(ayah);
    const clean = typeof text === 'string' ? text.trim() : '';
    if (!Number.isInteger(s) || s < 1 || s > 114 || !Number.isInteger(a) || a < 1 || !clean) return;

    if (translationId) {
      entries.push({ translationId, surah: s, ayah: a, text: clean });
    } else {
      const rec = { surah: s, ayah: a, text: clean };
      if (extra) {
        if (extra.surahName) rec.surahName = extra.surahName;
        if (extra.juz) rec.juz = Number(extra.juz);
        if (extra.page) rec.page = Number(extra.page);
      }
      entries.push(rec);
    }
  };

  if (!isJson) {
    for (const line of rawText.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const p1 = trimmed.indexOf('|');
      const p2 = p1 !== -1 ? trimmed.indexOf('|', p1 + 1) : -1;
      if (p1 === -1 || p2 === -1) continue;
      pushValid(trimmed.slice(0, p1), trimmed.slice(p1 + 1, p2), trimmed.slice(p2 + 1));
    }
    return entries;
  }

  const raw = JSON.parse(rawText);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const nestedVerses = item.verses || item.ayahs;
      if (Array.isArray(nestedVerses)) {
        const surahNum = item.id ?? item.surah ?? item.number;
        const surahName = item.name || item.transliteration || '';
        for (const v of nestedVerses) {
          if (!v || typeof v !== 'object') continue;
          pushValid(surahNum, v.id ?? v.ayah ?? v.numberInSurah ?? v.number, v.text ?? v.arabic ?? v.uthmani ?? v.content ?? '', {
            surahName, juz: v.juz, page: v.page
          });
        }
        continue;
      }
      const text = item.text ?? item.translation ?? item.arabic ?? item.content ?? '';
      if (item.verse_key || item.ayah_key || item.key) {
        const [s, a] = String(item.verse_key || item.ayah_key || item.key).split(':');
        pushValid(s, a, text, item);
      } else {
        pushValid(item.surah ?? item.sura ?? item.chapter ?? item.s, item.ayah ?? item.aya ?? item.verse ?? item.a, text, item);
      }
    }
    return entries;
  }

  const rootObj = raw.quran || raw.ayahs || raw.verses || raw.data || raw;
  for (const [k, v] of Object.entries(rootObj)) {
    if (k.includes(':')) {
      const [s, a] = k.split(':');
      const text = typeof v === 'string' ? v : (v && (v.text ?? v.translation ?? v.content));
      pushValid(s, a, text, typeof v === 'object' ? v : null);
      continue;
    }
    const surahNum = Number(k);
    if (Number.isInteger(surahNum) && surahNum >= 1 && surahNum <= 114 && v && typeof v === 'object') {
      if (Array.isArray(v)) {
        v.forEach((item, idx) => {
          const ayahNum = item && typeof item === 'object' ? (item.ayah ?? item.id ?? idx + 1) : idx + 1;
          const text = typeof item === 'string' ? item : (item && (item.text ?? item.translation));
          pushValid(surahNum, ayahNum, text, typeof item === 'object' ? item : null);
        });
      } else {
        for (const [ayahKey, ayahVal] of Object.entries(v)) {
          const text = typeof ayahVal === 'string' ? ayahVal : (ayahVal && (ayahVal.text ?? ayahVal.translation));
          pushValid(surahNum, ayahKey, text, typeof ayahVal === 'object' ? ayahVal : null);
        }
      }
    }
  }
  return entries;
}

function clearStore(db, storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName], 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function writeChunk(db, storeName, items) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName], 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of items) store.put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Text write transaction aborted.'));
  });
}

function putSingle(db, storeName, item) {
  return writeChunk(db, storeName, [item]);
}