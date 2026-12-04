# Navidrome Studio + YSearch + Order Voice Announcer

Self-hosted music streaming server powered by **Navidrome** with a custom **Navidrome Studio** UI, dedicated **YouTube Search (`/ysearch`)** & **YTm3** audio downloader/ID3 tagger (MusicBrainz + Cover Art Archive), and an **Edge TTS Order Voice Announcer** with automatic audio ducking.

## Components

- `navidrome/` — Navidrome source with custom **Navidrome Studio** React UI (`navidrome/ui`)
- `runtime/ysearch-service/` — Node.js YouTube Search API service (`127.0.0.1:4534`) using `youtube-search-api`
- `runtime/YTm3/` — Python Flask + `yt-dlp` + `mutagen` + `Pillow` service (`127.0.0.1:5000`) for MusicBrainz lookup, Cover Art embedding, ID3 tagging, and background download queue
- `runtime/announcer-service/` — Python Flask + `edge-tts` service (`127.0.0.1:4536`) for Indonesian voice order announcements with music ducking
- `docs/navidrome_design_system.md` & `GEMINI.md` — Canonical **Navidrome Studio** design system & UI rules

## Setup

### 1. Navidrome Binary & Frontend UI
1. Place `navidrome.exe` (Windows AMD64 release) in `runtime/navidrome.exe`.
2. Build the Navidrome Studio frontend:
   ```bash
   cd navidrome/ui
   npm ci --ignore-scripts
   npm run build
   ```
3. Run `runtime/start-navidrome.bat` (listens on `127.0.0.1:4533`).

### 2. YouTube Search Service (`ysearch-service`)
```bash
cd runtime/ysearch-service
npm install
node server.js
```

### 3. YTm3 Downloader & ID3 Tagger
```bash
cd runtime/YTm3
python -m venv venv
venv\Scripts\pip install -r requirements.txt
venv\Scripts\python app.py
```

### 4. Order Voice Announcer (`announcer-service`)
```bash
cd runtime/announcer-service
python -m venv venv
venv\Scripts\pip install -r requirements.txt
venv\Scripts\python app.py
```

Webhook example:
```http
POST http://music.test/announce-api/notify
Content-Type: application/json

{
  "text": "Order Baru oleh Bapak Suryo, Kemeja Arema 50 pisis"
}
```
