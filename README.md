# Multi-Folder Quran Study & MP3 Player

A free, personal, and educational **Ayah-by-Ayah multi-folder Quran MP3 & study player** available as an **Online Web Player**, **Android App (APK)**, and **Windows Desktop App (EXE)**.

Built with the assistance of AI to help learners study Arabic and deeply understand the Quran by listening sequentially to Arabic recitation, multiple translations, word-by-word meanings, and Tafseer from different scholars for the *exact same Ayah* before moving on to the next.

---

## Why This Application Was Made

Most standard Quran players only allow you to listen to a single reciter or a single translation at a time. When studying the Quran deeply—especially while learning Arabic—it is far more effective to hear **one Ayah at a time** across multiple sources in sequence:

1. **Arabic Recitation** (with your choice of reciter)
2. **Translation** (Urdu, English, or Word-by-Word)
3. **Tafseer / Explanation** of that exact same Ayah from one or more scholars

Once all selected sources finish playing for that Ayah, the player automatically advances to the next Ayah and repeats the sequence.

---

## Platforms & Quick Links

* **Online Web Player:** Open `./player/index.html` directly in any phone or PC browser to stream online immediately (no installation required).
* **Tutorial & Help:** Open `./tutorial.html` for the visual step-by-step user guide.
* **Windows Desktop App (`.exe`):** Available as both a **Windows Installer (`Setup .exe`)** (with separate Application Path and `Quran_Player_Data` storage location) and a **Portable `.exe`**.
* **Android App (`.apk`):** Signed `arm64-v8a` Android APK with native Storage Access Framework (SAF) folder access and uninterrupted background/lock-screen playback.
* **Quran Offline Data:** Open `./offline-data.html` for direct links to full-Quran MP3 ZIP packages, Tafseer audio folders, and extra text translations.

---

## Key Features

### 1. Verse-by-Verse Multi-Source Sequential Playback
* Uses the standard `SSSAAA.mp3` naming convention (e.g., `001001.mp3`, `002003.mp3`, `114006.mp3`).
* Plays the current Ayah across all enabled **Continuous Play (`Cont`)** folders in your custom order before automatically moving to the next Ayah.

### 2. Dual-Panel Quran Text Display
* Responsive layout that adapts cleanly to **Portrait** and **Landscape** modes on phones, tablets, and desktops.
* **Display 1 & Display 2:** Two independent text panels with dropdowns supporting:
  * Arabic (with Indo-Pak/Uthmani glyph normalization for clean rendering)
  * Urdu, Dr. Israr, Urd-Tafsir-e-Usmani, Hindi, Hinglish, English, Transliteration
  * Word-by-Word (Arabic + Urdu / English / Hindi / Hinglish / Transliteration)
  * **Show All** mode
* Automatic right-to-left (RTL) rendering with bundled **Scheherazade New**, **Noto Naskh Arabic**, and **Noto Nastaliq Urdu** fonts.

### 3. Peek-and-Return Navigation & Touch Gestures
* **Left / Right (or Swipe Left / Right):** Jump to the Previous or Next Ayah.
* **Folder Up / Down (or Swipe Up / Down):** Temporarily **peek** at another reciter, translation, or scholar (even one not in your Continuous Play list) for the *current* Ayah. Once that track finishes, the player automatically returns to your Continuous Play rotation.

### 4. Custom Play Order & Combined Speed Controls
* Tap the serial number boxes (`1`, `2`, `3`...) under the **Cont** column in **Settings** to toggle Continuous Play for any folder.
* Reorder your playback sequence anytime using the `▲` / `▼` buttons.
* Set an independent **Per-Folder Speed** (`0.5x` to `2.0x`) that combines with the **Main Screen Speed**:
  $$\text{Effective Speed} = \text{Main Speed} + (\text{Folder Speed} - 1.0)$$
  *(For example, Main Speed `1.25x` + Folder Speed `1.25x` = `1.5x` effective playback speed.)*

### 5. Local-First Playback, Rolling Cache & 100% Offline Mode
* **Local-First + Online Fallback:** Checks your local `Quran_Player_Data` folder first for instant offline playback; if a file is missing, it streams online immediately.
* **Rolling Background Cache:** Automatically caches nearby Ayahs (`-1`, current, `+1`, `+2`, `+3`) silently in the background while you listen.
* **Full-Folder Offline Downloads:** Download full Quran ZIPs (auto-extracted) or individual Surah ranges directly into `Quran_Player_Data` on Android and Windows.
* **Silence Audio Fallback (`000000.mp3`):** If a specific Ayah MP3 is missing both locally and online (common in merged Tafseer recordings), the player automatically plays `000000.mp3` without showing an error banner so continuous playback never stops.

### 6. Custom Translations & Tafsir Manager
Inside **Settings → Quran Text**:
* **Add Trans/Tafsir:** Import local pipe-delimited `.txt` (`1|1|Text`) or QUL/Tarteel `.json` Tafsir files.
* **Download Trans:** Browse and download translations directly from **Tanzil.net** into offline storage (`IndexedDB`).
* **Download Tafsir:** Download and auto-convert Tafsir `.json` files via the modular `www/js/tafsir-downloader.js` engine (saved locally in `Quran_Player_Data/Tafsir/` and `IndexedDB`).

### 7. Background Playback & Saved Profiles
* **Android Lock-Screen Playback:** Powered by AndroidX Media3 (ExoPlayer) and a native Foreground `MediaPlaybackService` so audio continues playing when the screen is off or the app is minimized.
* **Named Profiles & Native Export:** Save multiple study presets (active Surah/Ayat, folder order, speeds, and display languages) and export/import settings using native "Save As..." file dialogs.

---

## Supported Audio Folders & Offline Data Structure

To keep the Android APK and Windows EXE lightweight, the 5 GB+ MP3 collection is stored externally in `Quran_Player_Data/` (one immediate subfolder per reciter/scholar):

```text
Quran_Player_Data/
├── Arabic_Abdul_Basit/         # EveryAyah (Abdul Basit Murattal 64kbps)
│   ├── 000000.mp3              # Optional silence fallback
│   ├── 001001.mp3
│   └── ...
├── Arabic_Khalifa_Tunaiji/     # EveryAyah (Khalifa Al-Tunaiji 64kbps)
├── Urdu_Mohd_Jalandhari/       # EveryAyah (Shamshad Ali Khan 46kbps)
├── Urdu_W2W_Farhat_Hashmi/     # EveryAyah (Dr. Farhat Hashmi Word-by-Word)
├── English_Sahih_Intnl_Ibrahim/# EveryAyah (Sahih International 192kbps)
├── Dr.Israr.Ahmad/             # QuranAcademy Tafseer (Media-1)
├── Eng.Naveed.Ahmad/           # QuranAcademy Tafseer (Media-2)
├── Hafiz.Akif.Sayeed/          # QuranAcademy Tafseer (Media-3)
├── Shujauddin.Shaikh/          # QuranAcademy Tafseer (Media-4)
├── Dr.Arif.Rasheed/            # QuranAcademy Tafseer (Media-5)
├── Dr.IsrarAhmad_Eng/          # QuranAcademy Tafseer (Media-6)
├── Aijaz.Lateef/               # QuranAcademy Tafseer (Media-7)
└── Tafsir/                     # Auto-converted offline Tafsir .txt files
```

---

## Quick Usage Guide

1. **Select Surah & Ayat:** Enter a Surah number and Ayat number at the top (blank fields default to `001`, so leaving both blank starts at `001001.mp3`).
2. **Choose Display Languages:** Use the **Display 1** and **Display 2** dropdowns to view Arabic alongside any translation, Word-by-Word breakdown, or Tafsir.
3. **Configure Play Order:** Open **Settings (⚙️)**, tap the serial numbers (`1`, `2`, `3`...) under **Cont** to choose which folders play sequentially, and adjust individual folder speeds.
4. **Set Up Offline Storage (Android & Windows):**
   * **Android:** Go to **Settings → Select `Quran_Player_Data`**, pick your visible folder (e.g., `Internal Storage/Quran_Player_Data`), and tap **Use this folder → Allow**.
   * **Windows:** Choose your `Quran_Player_Data` folder during installation or via **Settings**.

---

## Project Structure

```text
QuranPlayer/
├── www/                        # Shared core web app (Web, Android, Windows)
│   ├── index.html
│   ├── Quran.json              # Bundled Quran text & word-by-word database
│   ├── Current_Settings.json   # Default player configuration
│   ├── css/                    # Bundled offline styles & font definitions
│   ├── fonts/                  # Local Arabic, Urdu Nastaliq & UI fonts
│   └── js/
│       ├── app.js              # Core player UI & playback engine
│       ├── storage-adapter.js  # Cross-platform storage abstraction
│       ├── platform-detection.js
│       ├── custom-translations.js
│       └── tafsir-downloader.js# Modular QUL/Tarteel Tafsir downloader & converter
├── android-plugin/             # Native Android Capacitor SAF + Media3 ExoPlayer plugin
├── electron/                   # Windows Electron main, preload, IPC & NSIS installer
├── website/                    # Static website (index.html, tutorial.html, offline-data.html, player/)
├── scripts/                    # Build & packaging safety scripts
├── package.json
└── capacitor.config.json
```

---

## Building from Source (Windows PowerShell)

### Prerequisites
* **Node.js** (LTS)
* **Android Studio & JDK 17+** (only required for building the Android APK)

### Build Commands
```powershell
# 1. Install dependencies
npm install

# 2. Run local Web Player
npm run start:web

# 3. Build Windows Installer & Portable EXE (output: dist-windows/)
npm run build:win

# 4. Build Signed Android Release APK (output: android/app/build/outputs/apk/release/)
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
npm run android:release

# 5. Sync & Build Static Website (output: website/)
powershell -ExecutionPolicy Bypass -File build-website.ps1
```

---

## Open-Source Attribution & Disclaimer

The developer of this application **did not author or create** any of the Quran text, translations, word-by-word meanings, or audio recitations. All Quranic data and MP3 recordings are sourced from publicly available, non-commercial Islamic resources:

* **Tanzil Project** ([https://tanzil.net/trans/](https://tanzil.net/trans/)) — Quran text and multi-language translations
* **QUL / Tarteel AI** ([https://qul.tarteel.ai/resources?language=ur](https://qul.tarteel.ai/resources?language=ur)) — Quranic linguistic, Urdu, and Tafsir resources
* **Awesome-Muslims** ([https://github.com/fawazahmed0/Awesome-Muslims](https://github.com/fawazahmed0/Awesome-Muslims)) — Open Islamic datasets
* **EveryAyah.com** ([https://everyayah.com/](https://everyayah.com/)) — Verse-by-verse Arabic, Urdu, English, and Word-by-Word MP3 recitations
* **QuranAcademy.com** ([https://data.quranacademy.com/](https://data.quranacademy.com/)) — Verse-by-verse Tafseer audio lectures

**Disclaimer:** This project is intended strictly for free, non-commercial, personal, and educational use. No translation or explanation can fully replace the original Arabic Quran; please refer to the original sources above for updates and scholarly verification.