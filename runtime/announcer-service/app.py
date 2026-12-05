import asyncio
import os
import queue
import re
import shutil
import sqlite3
import subprocess
import tempfile
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
import edge_tts
from flask import Flask, jsonify, request, send_file

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
os.makedirs(DATA_DIR, exist_ok=True)
DB_PATH = os.environ.get("ANNOUNCER_DB_PATH", os.path.join(DATA_DIR, "announcer.db"))

DEFAULT_VOICE = os.environ.get("ANNOUNCER_VOICE", "id-ID-GadisNeural")
TTS_VOLUME = os.environ.get("ANNOUNCER_TTS_VOLUME", "+20%")
FFMPEG_BIN = shutil.which("ffmpeg") or ""
ALLOWED_VOICES = {
    "id-ID-GadisNeural",
    "id-ID-ArdiNeural",
}
AUDIO_DIR = os.path.join(tempfile.gettempdir(), "navidrome_announcer_audio")
os.makedirs(AUDIO_DIR, exist_ok=True)
AUDIO_TTL_SECONDS = 3600
MAX_EVENTS = 50
MAX_TEXT_CHARS = int(os.environ.get("ANNOUNCER_MAX_CHARS", "4000"))
CHUNK_MAX_CHARS = int(os.environ.get("ANNOUNCER_CHUNK_CHARS", "220"))

WORK_TZ_NAME = os.environ.get("ANNOUNCER_TZ", "Asia/Jakarta")
WORK_START_STR = os.environ.get("ANNOUNCER_WORK_START", "08:00")
WORK_END_STR = os.environ.get("ANNOUNCER_WORK_END", "16:30")
WORK_DAYS = {
    int(d.strip())
    for d in os.environ.get("ANNOUNCER_WORK_DAYS", "0,1,2,3,4,5").split(",")
    if d.strip().isdigit()
}
SUMMARY_THRESHOLD = int(os.environ.get("ANNOUNCER_SUMMARY_THRESHOLD", "3"))

ABBREVIATIONS = {
    "no", "jl", "jln", "rp", "bpk", "ibu", "pt", "cv", "ud", "tbk",
    "sdr", "sdri", "dr", "drg", "prof", "kh", "hj", "h", "dll", "dsb",
    "dst", "dkk", "tsb", "tgl", "hal", "an", "co", "ltd", "inc", "mr",
    "mrs", "ms", "st", "kec", "kab", "kel", "rt", "rw",
}

app = Flask(__name__)

EVENTS_LOCK = threading.Lock()
RELEASE_LOCK = threading.Lock()
SYNTH_QUEUE = queue.Queue()
EVENTS = []


def _parse_hhmm(value, fallback):
    try:
        h, m = value.strip().split(":", 1)
        return (max(0, min(23, int(h))), max(0, min(59, int(m))))
    except Exception:
        return fallback


WORK_START_HM = _parse_hhmm(WORK_START_STR, (8, 0))
WORK_END_HM = _parse_hhmm(WORK_END_STR, (16, 30))


def _get_now():
    try:
        return datetime.now(ZoneInfo(WORK_TZ_NAME))
    except Exception:
        if WORK_TZ_NAME == "Asia/Jakarta":
            return datetime.now(timezone(timedelta(hours=7)))
        return datetime.now().astimezone()


def is_within_working_hours(dt=None):
    current = dt or _get_now()
    if current.weekday() not in WORK_DAYS:
        return False
    hm = (current.hour, current.minute)
    return WORK_START_HM <= hm <= WORK_END_HM


def _db_connect():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


def _init_db():
    with _db_connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS held_orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                text TEXT NOT NULL,
                voice TEXT NOT NULL,
                rate TEXT NOT NULL,
                chime INTEGER NOT NULL,
                created_at REAL NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS meta_state (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """
        )
        conn.execute(
            "INSERT OR IGNORE INTO meta_state (key, value) VALUES ('seq_counter', '0')"
        )
        conn.commit()


_init_db()


def _next_seq():
    with _db_connect() as conn:
        row = conn.execute(
            "SELECT value FROM meta_state WHERE key = 'seq_counter'"
        ).fetchone()
        current = int(row["value"]) if row else 0
        nxt = current + 1
        conn.execute(
            "INSERT OR REPLACE INTO meta_state (key, value) VALUES ('seq_counter', ?)",
            (str(nxt),),
        )
        conn.commit()
        return nxt


def _current_seq():
    with _db_connect() as conn:
        row = conn.execute(
            "SELECT value FROM meta_state WHERE key = 'seq_counter'"
        ).fetchone()
        return int(row["value"]) if row else 0


def _count_held_orders():
    with _db_connect() as conn:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM held_orders").fetchone()
        return int(row["cnt"]) if row else 0


def _add_held_order(text, voice, rate, chime):
    now_ts = time.time()
    with _db_connect() as conn:
        conn.execute(
            "INSERT INTO held_orders (text, voice, rate, chime, created_at) VALUES (?, ?, ?, ?, ?)",
            (text, voice, rate, 1 if chime else 0, now_ts),
        )
        cnt = conn.execute("SELECT COUNT(*) AS cnt FROM held_orders").fetchone()["cnt"]
        conn.commit()
        return int(cnt)


def _prune_old_audio():
    while True:
        time.sleep(120)
        cutoff = time.time() - AUDIO_TTL_SECONDS
        for fname in os.listdir(AUDIO_DIR):
            fpath = os.path.join(AUDIO_DIR, fname)
            try:
                if os.path.isfile(fpath) and os.path.getmtime(fpath) < cutoff:
                    os.unlink(fpath)
            except OSError:
                pass


threading.Thread(target=_prune_old_audio, daemon=True).start()


def _split_sentences(paragraph):
    sentences = []
    start = 0
    n = len(paragraph)
    i = 0
    while i < n:
        ch = paragraph[i]
        if ch in ".!?;" and (i + 1 == n or paragraph[i + 1].isspace()):
            is_abbrev = False
            if ch == ".":
                token_match = re.search(r"([A-Za-z]+)\.$", paragraph[start : i + 1])
                if token_match and token_match.group(1).lower() in ABBREVIATIONS:
                    is_abbrev = True
                elif i > start and paragraph[i - 1].isdigit() and i + 1 < n and paragraph[i + 1].isdigit():
                    is_abbrev = True
            if not is_abbrev:
                piece = paragraph[start : i + 1].strip()
                if piece:
                    sentences.append(piece)
                start = i + 1
                while start < n and paragraph[start].isspace():
                    start += 1
                i = start
                continue
        i += 1
    tail = paragraph[start:].strip()
    if tail:
        sentences.append(tail)
    return sentences


def _split_long_clause(text, max_chars):
    """Split an oversized sentence cleanly at clause punctuation, then word boundaries."""
    pieces = []
    remaining = text.strip()
    while len(remaining) > max_chars:
        window = remaining[: max_chars + 1]
        cut = -1

        # Prefer natural pauses: comma/semicolon/colon/dash near the back half
        for sep in (", ", "; ", ": ", " - ", " | ", " / "):
            idx = window.rfind(sep, max_chars // 3)
            if idx != -1:
                cut = max(cut, idx + len(sep.rstrip()))

        # Fallback: clean word boundary
        if cut <= 0:
            space_idx = window.rfind(" ")
            cut = space_idx if space_idx > 0 else max_chars

        chunk = remaining[:cut].strip()
        if chunk:
            pieces.append(chunk)
        remaining = remaining[cut:].lstrip(" ,;:-|/").strip()

    if remaining:
        pieces.append(remaining)
    return pieces


def split_text_smartly(text, max_chars=CHUNK_MAX_CHARS):
    """Split long announcement text at paragraph, sentence, clause, then word boundaries."""
    cleaned_lines = [
        re.sub(r"[ \t]+", " ", line).strip()
        for line in str(text or "").splitlines()
    ]
    paragraphs = [line for line in cleaned_lines if line]
    if not paragraphs:
        return []

    units = []
    for para in paragraphs:
        for sent in _split_sentences(para):
            if len(sent) <= max_chars:
                units.append(sent)
            else:
                units.extend(_split_long_clause(sent, max_chars))

    # Merge short adjacent units up to max_chars for natural speech pacing
    chunks = []
    current = ""
    for unit in units:
        if not current:
            current = unit
        elif len(current) + 1 + len(unit) <= max_chars:
            current = f"{current} {unit}"
        else:
            chunks.append(current)
            current = unit
    if current:
        chunks.append(current)
    return [c for c in chunks if any(ch.isalnum() for ch in c)]


def _build_text_from_payload(data):
    text = (data.get("text") or data.get("message") or "").strip()
    if text:
        return text

    customer = (data.get("customer") or data.get("nama") or "").strip()
    item = (data.get("item") or data.get("product") or data.get("produk") or "").strip()
    qty = str(data.get("qty") or data.get("jumlah") or "").strip()

    if not customer and not item and not qty:
        return ""

    parts = [f"Order Baru oleh {customer}" if customer else "Order Baru masuk"]
    detail = " ".join(p for p in (item, qty) if p)
    if detail:
        parts.append(detail)
    return ", ".join(parts)


async def _synthesize_mp3(text, voice, rate, out_path):
    last_exc = None
    for attempt in range(2):
        try:
            communicate = edge_tts.Communicate(
                text=text, voice=voice, rate=rate, volume=TTS_VOLUME
            )
            await communicate.save(out_path)
            _normalize_announcer_mp3(out_path)
            return
        except Exception as exc:
            last_exc = exc
            if attempt == 0:
                await asyncio.sleep(0.35)
    raise last_exc


def _normalize_announcer_mp3(mp3_path):
    """Boost speech RMS loudness smoothly and prevent clipping using FFmpeg."""
    if not FFMPEG_BIN or not os.path.isfile(mp3_path):
        return
    tmp_out = f"{mp3_path}.norm.mp3"
    try:
        proc = subprocess.run(
            [
                FFMPEG_BIN,
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                mp3_path,
                "-af",
                "acompressor=threshold=-18dB:ratio=3:attack=5:release=60:makeup=6dB,alimiter=limit=0.95",
                "-c:a",
                "libmp3lame",
                "-b:a",
                "128k",
                tmp_out,
            ],
            timeout=15,
            check=False,
        )
        if proc.returncode == 0 and os.path.isfile(tmp_out) and os.path.getsize(tmp_out) > 512:
            os.replace(tmp_out, mp3_path)
    except Exception:
        pass
    finally:
        if os.path.exists(tmp_out):
            try:
                os.unlink(tmp_out)
            except OSError:
                pass


async def _synthesize_group_audio(chunks, voice, rate):
    sem = asyncio.Semaphore(3)
    jobs = [(uuid.uuid4().hex, chunk_text) for chunk_text in chunks]

    async def run_one(audio_id, chunk_text):
        out_path = os.path.join(AUDIO_DIR, f"{audio_id}.mp3")
        async with sem:
            await _synthesize_mp3(chunk_text, voice, rate, out_path)
        return audio_id, chunk_text

    return await asyncio.gather(*(run_one(aid, txt) for aid, txt in jobs))


def _process_group_sync(job):
    loop = asyncio.new_event_loop()
    try:
        asyncio.set_event_loop(loop)
        results = loop.run_until_complete(
            _synthesize_group_audio(job["chunks"], job["voice"], job["rate"])
        )
    finally:
        loop.close()

    total_parts = len(results)
    created_ts = time.time()
    emitted = []
    with EVENTS_LOCK:
        for idx, (audio_id, chunk_text) in enumerate(results, start=1):
            seq = _next_seq()
            event = {
                "seq": seq,
                "id": audio_id,
                "text": chunk_text,
                "group_id": job["group_id"],
                "group_text": job["full_text"],
                "part_index": idx,
                "part_count": total_parts,
                "voice": job["voice"],
                "chime": job["chime"] if idx == 1 else False,
                "audio_url": f"/announce-api/audio/{audio_id}.mp3",
                "created_at": created_ts,
                "held_digest": job["held_digest"],
            }
            EVENTS.append(event)
            emitted.append(event)
        if len(EVENTS) > MAX_EVENTS:
            del EVENTS[: len(EVENTS) - MAX_EVENTS]
    return emitted


def _synth_worker():
    while True:
        job = SYNTH_QUEUE.get()
        try:
            _process_group_sync(job)
        except Exception as exc:
            print(f"[announcer] Synth worker error: {exc}", flush=True)
        finally:
            SYNTH_QUEUE.task_done()


threading.Thread(target=_synth_worker, daemon=True).start()


def _enqueue_announcement_async(text, voice, rate, chime, held_digest=False):
    chunks = split_text_smartly(text, CHUNK_MAX_CHARS)
    if not chunks:
        return None
    group_id = uuid.uuid4().hex
    SYNTH_QUEUE.put(
        {
            "group_id": group_id,
            "full_text": text,
            "chunks": chunks,
            "voice": voice,
            "rate": rate,
            "chime": bool(chime),
            "held_digest": bool(held_digest),
        }
    )
    return {
        "group_id": group_id,
        "text": text,
        "chunks": len(chunks),
        "chunk_texts": chunks,
        "voice": voice,
        "chime": bool(chime),
        "held_digest": bool(held_digest),
    }


def _flush_held_orders_if_ready(now_dt=None):
    if not is_within_working_hours(now_dt):
        return []

    with RELEASE_LOCK:
        if not is_within_working_hours(now_dt):
            return []

        with _db_connect() as conn:
            rows = conn.execute(
                "SELECT id, text, voice, rate, chime, created_at FROM held_orders ORDER BY id ASC"
            ).fetchall()
            if not rows:
                return []
            max_id = rows[-1]["id"]
            conn.execute("DELETE FROM held_orders WHERE id <= ?", (max_id,))
            conn.commit()

        released = []
        if len(rows) <= SUMMARY_THRESHOLD:
            for row in rows:
                info = _enqueue_announcement_async(
                    row["text"],
                    row["voice"],
                    row["rate"],
                    bool(row["chime"]),
                    held_digest=True,
                )
                if info:
                    released.append(info)
        else:
            summary_text = (
                f"Selamat pagi, terdapat {len(rows)} order baru masuk di luar jam kerja. "
                "Silakan cek daftar pesanan."
            )
            info = _enqueue_announcement_async(
                summary_text,
                DEFAULT_VOICE,
                "+0%",
                True,
                held_digest=True,
            )
            if info:
                released.append(info)
        return released


def _work_schedule_payload():
    return {
        "days": "Mon-Sat",
        "weekdays": sorted(WORK_DAYS),
        "start": f"{WORK_START_HM[0]:02d}:{WORK_START_HM[1]:02d}",
        "end": f"{WORK_END_HM[0]:02d}:{WORK_END_HM[1]:02d}",
        "timezone": WORK_TZ_NAME,
        "summary_threshold": SUMMARY_THRESHOLD,
    }


@app.route("/health", methods=["GET"])
def health():
    return jsonify(
        {
            "ok": True,
            "default_voice": DEFAULT_VOICE,
            "within_working_hours": is_within_working_hours(),
            "held_count": _count_held_orders(),
            "queue_depth": SYNTH_QUEUE.qsize(),
            "chunk_max_chars": CHUNK_MAX_CHARS,
            "max_text_chars": MAX_TEXT_CHARS,
            "work_schedule": _work_schedule_payload(),
        }
    )


@app.route("/held", methods=["GET"])
def list_held():
    with _db_connect() as conn:
        rows = conn.execute(
            "SELECT id, text, voice, rate, chime, created_at FROM held_orders ORDER BY id ASC"
        ).fetchall()
    items = [
        {
            "id": r["id"],
            "text": r["text"],
            "voice": r["voice"],
            "rate": r["rate"],
            "chime": bool(r["chime"]),
            "created_at": r["created_at"],
        }
        for r in rows
    ]
    return jsonify(
        {
            "ok": True,
            "held_count": len(items),
            "within_working_hours": is_within_working_hours(),
            "items": items,
        }
    )


@app.route("/notify", methods=["GET", "POST"])
def notify():
    if request.method == "GET":
        payload = request.args.to_dict()
    else:
        payload = (
            request.get_json(silent=True)
            or request.form.to_dict()
            or request.args.to_dict()
        )

    text = _build_text_from_payload(payload)
    if not text:
        return jsonify({"error": "text (or customer/item) is required"}), 400
    if len(text) > MAX_TEXT_CHARS:
        text = text[:MAX_TEXT_CHARS]

    voice = (payload.get("voice") or DEFAULT_VOICE).strip()
    if voice not in ALLOWED_VOICES:
        voice = DEFAULT_VOICE

    rate = (payload.get("rate") or "+0%").strip()
    chime = str(payload.get("chime", "true")).lower() not in ("false", "0", "no")
    force = str(payload.get("force", "false")).lower() in ("true", "1", "yes")

    in_hours = is_within_working_hours()
    if not in_hours and not force:
        held_count = _add_held_order(text, voice, rate, chime)
        return (
            jsonify(
                {
                    "ok": True,
                    "held": True,
                    "queued": False,
                    "status": "held_offhours",
                    "held_count": held_count,
                    "text": text,
                    "voice": voice,
                    "chime": chime,
                    "within_working_hours": False,
                    "work_schedule": _work_schedule_payload(),
                }
            ),
            202,
        )

    if in_hours:
        _flush_held_orders_if_ready()

    queued_info = _enqueue_announcement_async(text, voice, rate, chime)
    if not queued_info:
        return jsonify({"error": "text contains no speakable content"}), 400

    return (
        jsonify(
            {
                "ok": True,
                "held": False,
                "queued": True,
                "status": "queued",
                "within_working_hours": in_hours,
                **queued_info,
            }
        ),
        202,
    )


@app.route("/events", methods=["GET"])
def events():
    _flush_held_orders_if_ready()

    try:
        since = int(request.args.get("since", "0"))
    except ValueError:
        since = 0

    with EVENTS_LOCK:
        latest_seq = _current_seq()
        pending = [dict(e) for e in EVENTS if e["seq"] > since]

    return jsonify({"latest_seq": latest_seq, "events": pending})


@app.route("/audio/<audio_id>.mp3", methods=["GET"])
def serve_audio(audio_id):
    if not audio_id.isalnum():
        return jsonify({"error": "Invalid audio id"}), 400
    fpath = os.path.join(AUDIO_DIR, f"{audio_id}.mp3")
    if not os.path.isfile(fpath):
        return jsonify({"error": "Audio not found"}), 404
    return send_file(fpath, mimetype="audio/mpeg")


if __name__ == "__main__":
    port = int(os.environ.get("ANNOUNCER_PORT", "4536"))
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
