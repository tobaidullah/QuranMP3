// storage/storage-manager-ui.js
(function (root) {
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0, val = bytes;
    while (val >= 1024 && i < units.length - 1) { val /= 1024; i++; }
    return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
  }

  function slugify(name) {
    return String(name || '')
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'dataset';
  }

  class QuranStorageManagerUI {
    constructor({ audioCache, downloader, textStore, tafsir }) {
      this.audioCache = audioCache;
      this.downloader = downloader;
      this.textStore = textStore;
      this.tafsir = tafsir;
      this._mounted = false;
      this._backdrop = null;
    }

    mount({ showFloatingButton = true } = {}) {
      if (this._mounted) return;
      this._mounted = true;
      this._injectStyles();
      this._buildModal();

      const customTriggers = document.querySelectorAll('[data-open-storage-manager]');
      customTriggers.forEach((btn) => btn.addEventListener('click', () => this.open()));

      if (showFloatingButton && customTriggers.length === 0) {
        const fab = document.createElement('button');
        fab.id = 'qs-fab-btn';
        fab.type = 'button';
        fab.className = 'qs-fab';
        fab.title = 'Open Storage & Offline Data Manager';
        fab.textContent = 'Storage DB';
        fab.addEventListener('click', () => this.open());
        document.body.appendChild(fab);
      }
    }

    async open() {
      if (!this._mounted) this.mount({ showFloatingButton: false });
      this._backdrop.classList.add('qs-open');
      await this.refresh();
    }

    close() {
      if (this._backdrop) this._backdrop.classList.remove('qs-open');
    }

    setStatus(msg, isError = false) {
      const el = this._backdrop.querySelector('#qs-status-banner');
      if (!el) return;
      el.textContent = msg || '';
      el.className = 'qs-status' + (msg ? ' qs-visible' : '') + (isError ? ' qs-error' : '');
    }

    setProgress(percent, label) {
      const wrap = this._backdrop.querySelector('#qs-progress-wrap');
      const bar = this._backdrop.querySelector('#qs-progress-bar');
      const txt = this._backdrop.querySelector('#qs-progress-text');
      if (percent == null) {
        wrap.classList.remove('qs-visible');
        return;
      }
      wrap.classList.add('qs-visible');
      bar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
      txt.textContent = `${label || 'Working...'} (${percent}%)`;
    }

    async refresh() {
      try {
        const [stats, quranStatus, translations, tafseers, audioManifests] = await Promise.all([
          this.audioCache.getCacheStats(),
          this.textStore.getQuranTextStatus(),
          this.textStore.listInstalledTranslations(),
          this.tafsir.listInstalledTafseers(),
          this.downloader.listAudioManifests()
        ]);

        let quotaText = 'Quota estimate unavailable';
        let pct = 0;
        if (navigator.storage && typeof navigator.storage.estimate === 'function') {
          try {
            const { usage = 0, quota = 0 } = await navigator.storage.estimate();
            if (quota > 0) {
              pct = Math.min(100, Math.round((usage / quota) * 100));
              quotaText = `${fmtBytes(usage)} used of ${fmtBytes(quota)} (${pct}%)`;
            }
          } catch (_) {}
        }

        this._backdrop.querySelector('#qs-quota-label').textContent = quotaText;
        this._backdrop.querySelector('#qs-quota-fill').style.width = `${pct}%`;
        this._backdrop.querySelector('#qs-stat-pinned').textContent = `${stats.pinnedCount} files (${fmtBytes(stats.pinnedBytes)})`;
        this._backdrop.querySelector('#qs-stat-cached').textContent = `${stats.cachedCount} files (${fmtBytes(stats.cachedBytes)})`;
        this._backdrop.querySelector('#qs-stat-quran').textContent = quranStatus && quranStatus.status === 'complete'
          ? `${quranStatus.totalCount} ayahs indexed`
          : 'Not indexed yet';

        const incomplete = audioManifests.filter((m) => m.status !== 'complete');
        const incEl = this._backdrop.querySelector('#qs-incomplete-list');
        if (incomplete.length === 0) {
          incEl.innerHTML = '<div class="qs-empty">No paused or failed downloads.</div>';
        } else {
          incEl.innerHTML = incomplete.map((m) => `
            <div class="qs-row">
              <div>
                <div class="qs-row-title">${esc(m.id)} <span class="qs-badge qs-badge-warn">${esc(m.status)}</span></div>
                <div class="qs-row-sub">${m.completedCount || 0} / ${m.totalCount || '?'} files${m.errorMessage ? ' - ' + esc(m.errorMessage) : ''}</div>
              </div>
              <div class="qs-row-actions">
                ${m.kind === 'audio_surah' && m.baseUrl ? `<button type="button" class="qs-btn qs-btn-sm qs-btn-primary" data-resume-id="${esc(m.id)}">Resume</button>` : ''}
                <button type="button" class="qs-btn qs-btn-sm qs-btn-danger" data-discard-id="${esc(m.id)}">Discard</button>
              </div>
            </div>
          `).join('');

          incEl.querySelectorAll('[data-resume-id]').forEach((btn) => {
            btn.addEventListener('click', async () => {
              const m = incomplete.find((x) => x.id === btn.dataset.resumeId);
              if (!m) return;
              await this._handleSurahDownload(m.reciterId, m.surah, m.totalCount, m.baseUrl);
            });
          });
          incEl.querySelectorAll('[data-discard-id]').forEach((btn) => {
            btn.addEventListener('click', async () => {
              await this.downloader.deleteManifest(btn.dataset.discardId);
              await this.refresh();
            });
          });
        }

        const trEl = this._backdrop.querySelector('#qs-trans-list');
        trEl.innerHTML = translations.length === 0
          ? '<div class="qs-empty">No translations imported into IndexedDB.</div>'
          : translations.map((t) => `
            <div class="qs-row">
              <div>
                <div class="qs-row-title">${esc(t.name)} <span class="qs-badge">${esc(t.language)}</span></div>
                <div class="qs-row-sub">ID: ${esc(t.translationId)} آ· ${t.totalCount} ayahs</div>
              </div>
              <button type="button" class="qs-btn qs-btn-sm qs-btn-danger" data-del-trans="${esc(t.translationId)}">Delete</button>
            </div>
          `).join('');
        trEl.querySelectorAll('[data-del-trans]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            await this.textStore.deleteTranslation(btn.dataset.delTrans);
            this.setStatus(`Deleted translation "${btn.dataset.delTrans}".`);
            await this.refresh();
          });
        });

        const tfEl = this._backdrop.querySelector('#qs-tafsir-list');
        tfEl.innerHTML = tafseers.length === 0
          ? '<div class="qs-empty">No tafseers imported into IndexedDB.</div>'
          : tafseers.map((t) => `
            <div class="qs-row">
              <div>
                <div class="qs-row-title">${esc(t.name)} <span class="qs-badge">${esc(t.language)}</span></div>
                <div class="qs-row-sub">ID: ${esc(t.tafsirId)} آ· ${t.totalEntries} entries</div>
              </div>
              <button type="button" class="qs-btn qs-btn-sm qs-btn-danger" data-del-tafsir="${esc(t.tafsirId)}">Delete</button>
            </div>
          `).join('');
        tfEl.querySelectorAll('[data-del-tafsir]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            await this.tafsir.deleteTafseer(btn.dataset.delTafsir);
            this.setStatus(`Deleted tafseer "${btn.dataset.delTafsir}".`);
            await this.refresh();
          });
        });

        const doneAudio = audioManifests.filter((m) => m.status === 'complete');
        const auEl = this._backdrop.querySelector('#qs-audio-list');
        auEl.innerHTML = doneAudio.length === 0
          ? '<div class="qs-empty">No pinned offline surahs or ZIP packs yet.</div>'
          : doneAudio.map((m) => `
            <div class="qs-row">
              <div>
                <div class="qs-row-title">${esc(m.reciterId)} آ· ${m.kind === 'audio_surah' ? `Surah ${m.surah}` : esc(m.sourceName)}</div>
                <div class="qs-row-sub">${m.completedCount} audio files pinned</div>
              </div>
              ${m.kind === 'audio_surah'
                ? `<button type="button" class="qs-btn qs-btn-sm qs-btn-danger" data-del-surah="${esc(m.reciterId)}|${m.surah}">Remove</button>`
                : `<button type="button" class="qs-btn qs-btn-sm" data-discard-done="${esc(m.id)}">Clear Record</button>`}
            </div>
          `).join('');
        auEl.querySelectorAll('[data-del-surah]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const [reciterId, surah] = btn.dataset.delSurah.split('|');
            await this.downloader.deleteOfflineSurah(reciterId, Number(surah));
            this.setStatus(`Removed offline audio for ${reciterId} Surah ${surah}.`);
            await this.refresh();
          });
        });
        auEl.querySelectorAll('[data-discard-done]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            await this.downloader.deleteManifest(btn.dataset.discardDone);
            await this.refresh();
          });
        });
        window.dispatchEvent(new CustomEvent('quran-storage-updated'));
      } catch (err) {
        this.setStatus(`Refresh error: ${err.message}`, true);
      }
    }

    async _handleSurahDownload(reciterId, surah, ayahCount, baseUrl) {
      try {
        this.setStatus(`Downloading ${reciterId} Surah ${surah}...`);
        const res = await this.downloader.downloadSurah(reciterId, surah, ayahCount, baseUrl, {
          onProgress: (p) => this.setProgress(p.percent, `Surah ${surah} (${p.completed}/${p.total})`)
        });
        this.setProgress(null);
        this.setStatus(`Surah ${surah} finished with status: ${res.status}.`);
        await this.refresh();
      } catch (err) {
        this.setProgress(null);
        this.setStatus(`Download failed: ${err.message}`, true);
        await this.refresh();
      }
    }

    _buildModal() {
      const backdrop = document.createElement('div');
      backdrop.id = 'qs-modal-backdrop';
      backdrop.className = 'qs-backdrop';
      backdrop.innerHTML = `
        <div class="qs-panel" role="dialog" aria-modal="true" aria-label="QuranPlayer Storage Manager">
          <div class="qs-header">
            <div>
              <h2 class="qs-title">Storage & Offline Data Manager</h2>
              <div class="qs-subtitle">QuranPlayerDB (IndexedDB آ· Offline-First)</div>
            </div>
            <button type="button" class="qs-close" id="qs-close-btn" aria-label="Close">&times;</button>
          </div>

          <div class="qs-body">
            <div id="qs-status-banner" class="qs-status"></div>
            <div id="qs-progress-wrap" class="qs-progress-wrap">
              <div class="qs-progress-track"><div id="qs-progress-bar" class="qs-progress-bar"></div></div>
              <div id="qs-progress-text" class="qs-progress-text"></div>
            </div>

            <section class="qs-card">
              <div class="qs-card-head">
                <span>Storage Usage</span>
                <button type="button" class="qs-btn qs-btn-sm" id="qs-refresh-btn">Refresh</button>
              </div>
              <div id="qs-quota-label" class="qs-row-sub">Loading...</div>
              <div class="qs-quota-track"><div id="qs-quota-fill" class="qs-quota-fill"></div></div>
              <div class="qs-grid-3">
                <div class="qs-stat-box"><div class="qs-stat-k">Quran Text</div><div id="qs-stat-quran" class="qs-stat-v">-</div></div>
                <div class="qs-stat-box"><div class="qs-stat-k">Pinned Offline Audio</div><div id="qs-stat-pinned" class="qs-stat-v">-</div></div>
                <div class="qs-stat-box"><div class="qs-stat-k">Streaming Cache</div><div id="qs-stat-cached" class="qs-stat-v">-</div></div>
              </div>
              <div class="qs-btn-row">
                <button type="button" class="qs-btn qs-btn-primary" id="qs-reset-quran-btn">Reset / Index Bundled Quran.json</button>
                <button type="button" class="qs-btn qs-btn-danger" id="qs-clear-cache-btn">Clear Streaming Cache</button>
              </div>
            </section>

            <section class="qs-card">
              <div class="qs-card-head"><span>Quick Import (Runs in Web Worker)</span></div>
              <div class="qs-import-grid">
                <div class="qs-import-box">
                  <div class="qs-row-title">Import Translation (.txt / .json)</div>
                  <input type="text" id="qs-tr-lang" class="qs-input" value="ur" placeholder="Language (ur, en)">
                  <input type="file" id="qs-tr-file" class="qs-file" accept=".txt,.json">
                  <button type="button" class="qs-btn qs-btn-sm qs-btn-primary" id="qs-tr-btn">Import Translation</button>
                </div>
                <div class="qs-import-box">
                  <div class="qs-row-title">Import Tafseer (.json)</div>
                  <input type="text" id="qs-tf-lang" class="qs-input" value="ur" placeholder="Language (ur, hi, en)">
                  <input type="file" id="qs-tf-file" class="qs-file" accept=".json">
                  <button type="button" class="qs-btn qs-btn-sm qs-btn-primary" id="qs-tf-btn">Import Tafseer</button>
                </div>
                <div class="qs-import-box">
                  <div class="qs-row-title">Import Offline Audio ZIP (.zip)</div>
                  <input type="text" id="qs-zip-reciter" class="qs-input" value="Alafasy_128kbps" placeholder="Reciter ID">
                  <input type="file" id="qs-zip-file" class="qs-file" accept=".zip">
                  <button type="button" class="qs-btn qs-btn-sm qs-btn-primary" id="qs-zip-btn">Import Audio ZIP</button>
                </div>
              </div>
            </section>

            <section class="qs-card">
              <div class="qs-card-head"><span>Incomplete / Paused Downloads</span></div>
              <div id="qs-incomplete-list"></div>
            </section>

            <section class="qs-card">
              <div class="qs-card-head"><span>Installed Translations</span></div>
              <div id="qs-trans-list"></div>
            </section>

            <section class="qs-card">
              <div class="qs-card-head"><span>Installed Tafseers</span></div>
              <div id="qs-tafsir-list"></div>
            </section>

            <section class="qs-card">
              <div class="qs-card-head"><span>Pinned Offline Audio</span></div>
              <div id="qs-audio-list"></div>
            </section>
          </div>
        </div>
      `;

      backdrop.addEventListener('click', (e) => { if (e.target === backdrop) this.close(); });
      backdrop.querySelector('#qs-close-btn').addEventListener('click', () => this.close());
      backdrop.querySelector('#qs-refresh-btn').addEventListener('click', () => this.refresh());

      backdrop.querySelector('#qs-clear-cache-btn').addEventListener('click', async () => {
        const count = await this.audioCache.clearUnpinnedCache();
        this.setStatus(`Cleared ${count} unpinned cached audio files (pinned offline files untouched).`);
        await this.refresh();
      });

      backdrop.querySelector('#qs-reset-quran-btn').addEventListener('click', async () => {
        const candidates = ['./Quran.json', './data/Quran.json', './assets/Quran.json'];
        let loaded = false;
        for (const url of candidates) {
          try {
            this.setStatus(`Indexing ${url}...`);
            const res = await this.textStore.resetQuranTextFromUrl(url, (p) => {
              this.setProgress(p.percent, `Indexing Quran.json (${p.processed}/${p.total})`);
            });
            this.setProgress(null);
            this.setStatus(`Indexed ${res.totalEntries} ayahs from ${url}.`);
            loaded = true;
            break;
          } catch (_) {}
        }
        if (!loaded) {
          this.setProgress(null);
          this.setStatus('Could not auto-locate Quran.json at ./Quran.json or ./data/Quran.json.', true);
        }
        await this.refresh();
      });

      backdrop.querySelector('#qs-tr-btn').addEventListener('click', async () => {
        const file = backdrop.querySelector('#qs-tr-file').files[0];
        const lang = backdrop.querySelector('#qs-tr-lang').value.trim() || 'ur';
        if (!file) return this.setStatus('Choose a .txt or .json translation file first.', true);
        try {
          const translationId = slugify(file.name);
          const name = file.name.replace(/\.[^.]+$/, '');
          this.setStatus(`Importing translation "${name}"...`);
          const res = await this.textStore.importTranslation(file, { translationId, name, language: lang }, (p) => {
            this.setProgress(p.percent, `Importing ${name} (${p.processed}/${p.total})`);
          });
          this.setProgress(null);
          this.setStatus(`Imported ${res.totalEntries} ayahs into "${name}".`);
          await this.refresh();
        } catch (err) {
          this.setProgress(null);
          this.setStatus(`Translation import failed: ${err.message}`, true);
        }
      });

      backdrop.querySelector('#qs-tf-btn').addEventListener('click', async () => {
        const file = backdrop.querySelector('#qs-tf-file').files[0];
        const lang = backdrop.querySelector('#qs-tf-lang').value.trim() || 'ur';
        if (!file) return this.setStatus('Choose a tafseer .json file first.', true);
        try {
          const tafsirId = slugify(file.name);
          const name = file.name.replace(/\.[^.]+$/, '');
          this.setStatus(`Importing tafseer "${name}"...`);
          const res = await this.tafsir.importTafsirFile(file, { tafsirId, name, language: lang }, (p) => {
            this.setProgress(p.percent, `Importing ${name} (${p.processed}/${p.total})`);
          });
          this.setProgress(null);
          this.setStatus(`Imported ${res.totalEntries} entries into "${name}".`);
          await this.refresh();
        } catch (err) {
          this.setProgress(null);
          this.setStatus(`Tafseer import failed: ${err.message}`, true);
        }
      });

      backdrop.querySelector('#qs-zip-btn').addEventListener('click', async () => {
        const file = backdrop.querySelector('#qs-zip-file').files[0];
        const reciterId = backdrop.querySelector('#qs-zip-reciter').value.trim() || 'custom_reciter';
        if (!file) return this.setStatus('Choose an EveryAyah .zip archive first.', true);
        try {
          this.setStatus(`Extracting & pinning ${file.name}...`);
          const res = await this.downloader.importAudioZip(reciterId, file, {
            sourceName: file.name,
            onProgress: (p) => this.setProgress(p.percent, `Importing ZIP (${p.completed}/${p.total})`)
          });
          this.setProgress(null);
          this.setStatus(`ZIP done: ${res.importedCount} new pinned, ${res.skippedCount} skipped.`);
          await this.refresh();
        } catch (err) {
          this.setProgress(null);
          this.setStatus(`ZIP import failed: ${err.message}`, true);
        }
      });

      document.body.appendChild(backdrop);
      this._backdrop = backdrop;
    }

    _injectStyles() {
      if (document.getElementById('qs-styles')) return;
      const style = document.createElement('style');
      style.id = 'qs-styles';
      style.textContent = `
        .qs-fab { position:fixed; right:14px; bottom:14px; z-index:9998; background:#0f766e; color:#fff; border:none; border-radius:999px; padding:10px 14px; font:600 13px/1 system-ui,sans-serif; cursor:pointer; box-shadow:0 4px 14px rgba(0,0,0,.3); }
        .qs-fab:hover { background:#115e59; }
        .qs-backdrop { position:fixed; inset:0; z-index:9999; background:rgba(15,23,42,.68); display:none; align-items:center; justify-content:center; padding:12px; font-family:system-ui,-apple-system,sans-serif; }
        .qs-backdrop.qs-open { display:flex; }
        .qs-panel { background:#0f172a; color:#f1f5f9; width:100%; max-width:720px; max-height:90vh; border-radius:14px; border:1px solid #334155; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 20px 50px rgba(0,0,0,.5); }
        .qs-header { display:flex; justify-content:space-between; align-items:center; padding:14px 18px; border-bottom:1px solid #1e293b; background:#111827; }
        .qs-title { margin:0; font-size:17px; font-weight:700; }
        .qs-subtitle { font-size:12px; color:#94a3b8; margin-top:2px; }
        .qs-close { background:none; border:none; color:#cbd5e1; font-size:24px; cursor:pointer; line-height:1; padding:0 6px; }
        .qs-body { padding:14px 18px; overflow-y:auto; display:flex; flex-direction:column; gap:12px; }
        .qs-card { background:#1e293b; border:1px solid #334155; border-radius:10px; padding:12px 14px; }
        .qs-card-head { display:flex; justify-content:space-between; align-items:center; font-weight:700; font-size:13px; color:#5eead4; margin-bottom:8px; text-transform:uppercase; letter-spacing:.04em; }
        .qs-status { display:none; padding:9px 12px; border-radius:8px; background:#064e3b; color:#a7f3d0; font-size:13px; }
        .qs-status.qs-visible { display:block; }
        .qs-status.qs-error { background:#7f1d1d; color:#fecaca; }
        .qs-progress-wrap { display:none; }
        .qs-progress-wrap.qs-visible { display:block; }
        .qs-progress-track, .qs-quota-track { height:8px; background:#0f172a; border-radius:99px; overflow:hidden; margin:6px 0; }
        .qs-progress-bar, .qs-quota-fill { height:100%; width:0%; background:#14b8a6; transition:width .15s ease; }
        .qs-progress-text { font-size:12px; color:#cbd5e1; }
        .qs-grid-3 { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:8px; margin:10px 0; }
        .qs-stat-box { background:#0f172a; border-radius:8px; padding:8px 10px; }
        .qs-stat-k { font-size:11px; color:#94a3b8; }
        .qs-stat-v { font-size:13px; font-weight:600; margin-top:2px; }
        .qs-btn-row { display:flex; flex-wrap:wrap; gap:8px; margin-top:8px; }
        .qs-import-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:10px; }
        .qs-import-box { background:#0f172a; border-radius:8px; padding:10px; display:flex; flex-direction:column; gap:7px; }
        .qs-input, .qs-file { width:100%; box-sizing:border-box; font-size:12px; padding:6px 8px; border-radius:6px; border:1px solid #334155; background:#1e293b; color:#f1f5f9; }
        .qs-row { display:flex; justify-content:space-between; align-items:center; gap:10px; padding:8px 0; border-top:1px solid #334155; }
        .qs-row:first-child { border-top:none; padding-top:2px; }
        .qs-row-title { font-size:13px; font-weight:600; word-break:break-word; }
        .qs-row-sub { font-size:12px; color:#94a3b8; }
        .qs-row-actions { display:flex; gap:6px; flex-shrink:0; }
        .qs-badge { display:inline-block; padding:2px 6px; font-size:11px; border-radius:99px; background:#0f766e; color:#fff; margin-left:4px; }
        .qs-badge-warn { background:#b45309; }
        .qs-empty { font-size:12px; color:#94a3b8; padding:4px 0; }
        .qs-btn { background:#334155; color:#f8fafc; border:none; border-radius:7px; padding:8px 12px; font-size:12px; font-weight:600; cursor:pointer; }
        .qs-btn:hover { filter:brightness(1.12); }
        .qs-btn-sm { padding:5px 9px; font-size:11px; }
        .qs-btn-primary { background:#0d9488; }
        .qs-btn-danger { background:#dc2626; }
      `;
      document.head.appendChild(style);
    }
  }

  root.QuranStorageManagerUI = QuranStorageManagerUI;
})(typeof self !== 'undefined' ? self : window);