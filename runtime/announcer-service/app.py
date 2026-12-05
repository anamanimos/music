import asyncio
import hashlib
import json
import os
import queue
import random
import re
import shutil
import sqlite3
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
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
NAVIDROME_URL = os.environ.get("NAVIDROME_URL", "http://127.0.0.1:4533").rstrip("/")
CACHE_DIR = os.path.join(DATA_DIR, "cache")
os.makedirs(CACHE_DIR, exist_ok=True)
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
SCHED_LOCK = threading.Lock()
SYNTH_QUEUE = queue.Queue()
EVENTS = []

DAY_NAMES_ID = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
MONTH_NAMES_ID = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]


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
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS scheduled_announcements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                schedule_type TEXT NOT NULL DEFAULT 'interval',
                interval_value INTEGER NOT NULL DEFAULT 60,
                interval_unit TEXT NOT NULL DEFAULT 'minutes',
                working_hours_only INTEGER NOT NULL DEFAULT 1,
                days_of_week TEXT NOT NULL DEFAULT '0,1,2,3,4,5',
                time_of_day TEXT NOT NULL DEFAULT '09:00',
                messages_json TEXT NOT NULL,
                rotation_mode TEXT NOT NULL DEFAULT 'random',
                last_index INTEGER NOT NULL DEFAULT -1,
                voice TEXT NOT NULL DEFAULT 'id-ID-GadisNeural',
                rate TEXT NOT NULL DEFAULT '+0%',
                chime INTEGER NOT NULL DEFAULT 1,
                last_run_at REAL,
                last_run_slot TEXT NOT NULL DEFAULT '',
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL
            )
            """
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


async def _synthesize_raw_mp3(text, voice, rate, out_path):
    last_exc = None
    for attempt in range(2):
        try:
            communicate = edge_tts.Communicate(
                text=text, voice=voice, rate=rate, volume=TTS_VOLUME
            )
            await communicate.save(out_path)
            return
        except Exception as exc:
            last_exc = exc
            if attempt == 0:
                await asyncio.sleep(0.35)
    raise last_exc


def _normalize_announcer_mp3(mp3_path):
    """Boost speech RMS loudness smoothly and prevent clipping using FFmpeg."""
    if not FFMPEG_BIN or not os.path.isfile(mp3_path):
        return False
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
            timeout=30,
            check=False,
        )
        if proc.returncode == 0 and os.path.isfile(tmp_out) and os.path.getsize(tmp_out) > 512:
            os.replace(tmp_out, mp3_path)
            return True
    except Exception:
        pass
    finally:
        if os.path.exists(tmp_out):
            try:
                os.unlink(tmp_out)
            except OSError:
                pass
    return False


def _merge_chunks_to_single_mp3(chunk_paths, final_path):
    """Concatenate and normalize multiple synthesized chunk MP3s into 1 seamless MP3."""
    if not FFMPEG_BIN or not chunk_paths:
        return False
    if len(chunk_paths) == 1:
        shutil.copy2(chunk_paths[0], final_path)
        _normalize_announcer_mp3(final_path)
        return os.path.isfile(final_path) and os.path.getsize(final_path) > 512

    cmd = [FFMPEG_BIN, "-hide_banner", "-loglevel", "error", "-y"]
    for p in chunk_paths:
        cmd.extend(["-i", p])
    inputs_tag = "".join(f"[{i}:a]" for i in range(len(chunk_paths)))
    filter_expr = (
        f"{inputs_tag}concat=n={len(chunk_paths)}:v=0:a=1,"
        "acompressor=threshold=-18dB:ratio=3:attack=5:release=60:makeup=6dB,"
        "alimiter=limit=0.95"
    )
    tmp_out = f"{final_path}.merged.mp3"
    cmd.extend(["-filter_complex", filter_expr, "-c:a", "libmp3lame", "-b:a", "128k", tmp_out])
    try:
        proc = subprocess.run(cmd, timeout=45, check=False)
        if proc.returncode == 0 and os.path.isfile(tmp_out) and os.path.getsize(tmp_out) > 512:
            os.replace(tmp_out, final_path)
            return True
    except Exception:
        pass
    finally:
        if os.path.exists(tmp_out):
            try:
                os.unlink(tmp_out)
            except OSError:
                pass
    return False


async def _synthesize_mp3(text, voice, rate, out_path):
    await _synthesize_raw_mp3(text, voice, rate, out_path)
    _normalize_announcer_mp3(out_path)


async def _synthesize_group_audio(chunks, voice, rate):
    sem = asyncio.Semaphore(3)
    jobs = [(uuid.uuid4().hex, chunk_text) for chunk_text in chunks]

    async def run_one(audio_id, chunk_text):
        out_path = os.path.join(AUDIO_DIR, f"{audio_id}.mp3")
        async with sem:
            await _synthesize_raw_mp3(chunk_text, voice, rate, out_path)
        return audio_id, chunk_text, out_path

    return await asyncio.gather(*(run_one(aid, txt) for aid, txt in jobs))


def _save_to_cache(src_path, cache_path):
    tmp_cache = f"{cache_path}.{uuid.uuid4().hex}.tmp"
    try:
        shutil.copy2(src_path, tmp_cache)
        os.replace(tmp_cache, cache_path)
    except Exception:
        if os.path.exists(tmp_cache):
            try:
                os.unlink(tmp_cache)
            except OSError:
                pass


def _process_group_sync(job):
    full_text = job["full_text"]
    voice = job["voice"]
    rate = job["rate"]

    cache_key = hashlib.sha256(
        f"v2|{voice}|{rate}|{TTS_VOLUME}|{full_text}".encode("utf-8")
    ).hexdigest()[:24]
    cached_path = os.path.join(CACHE_DIR, f"{cache_key}.mp3")

    if os.path.isfile(cached_path) and os.path.getsize(cached_path) > 512:
        final_id = uuid.uuid4().hex
        final_path = os.path.join(AUDIO_DIR, f"{final_id}.mp3")
        shutil.copy2(cached_path, final_path)
        created_ts = time.time()
        with EVENTS_LOCK:
            seq = _next_seq()
            event = {
                "seq": seq,
                "id": final_id,
                "text": full_text,
                "group_id": job["group_id"],
                "group_text": full_text,
                "part_index": 1,
                "part_count": 1,
                "voice": voice,
                "chime": job["chime"],
                "audio_url": f"/announce-api/audio/{final_id}.mp3",
                "created_at": created_ts,
                "held_digest": job["held_digest"],
            }
            EVENTS.append(event)
            if len(EVENTS) > MAX_EVENTS:
                del EVENTS[: len(EVENTS) - MAX_EVENTS]
        return [event]

    loop = asyncio.new_event_loop()
    try:
        asyncio.set_event_loop(loop)
        results = loop.run_until_complete(
            _synthesize_group_audio(job["chunks"], voice, rate)
        )
    finally:
        loop.close()

    chunk_paths = [item[2] for item in results]
    final_id = uuid.uuid4().hex
    final_path = os.path.join(AUDIO_DIR, f"{final_id}.mp3")
    merged_ok = _merge_chunks_to_single_mp3(chunk_paths, final_path)

    if merged_ok:
        for p in chunk_paths:
            try:
                os.unlink(p)
            except OSError:
                pass
        _save_to_cache(final_path, cached_path)
        created_ts = time.time()
        with EVENTS_LOCK:
            seq = _next_seq()
            event = {
                "seq": seq,
                "id": final_id,
                "text": full_text,
                "group_id": job["group_id"],
                "group_text": full_text,
                "part_index": 1,
                "part_count": 1,
                "voice": voice,
                "chime": job["chime"],
                "audio_url": f"/announce-api/audio/{final_id}.mp3",
                "created_at": created_ts,
                "held_digest": job["held_digest"],
            }
            EVENTS.append(event)
            if len(EVENTS) > MAX_EVENTS:
                del EVENTS[: len(EVENTS) - MAX_EVENTS]
        return [event]

    # Fallback when FFmpeg is absent: normalize individually and emit ordered chunks
    for p in chunk_paths:
        _normalize_announcer_mp3(p)

    total_parts = len(results)
    created_ts = time.time()
    emitted = []
    with EVENTS_LOCK:
        for idx, (audio_id, chunk_text, _) in enumerate(results, start=1):
            seq = _next_seq()
            event = {
                "seq": seq,
                "id": audio_id,
                "text": chunk_text,
                "group_id": job["group_id"],
                "group_text": full_text,
                "part_index": idx,
                "part_count": total_parts,
                "voice": voice,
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


def _count_enabled_schedules():
    with _db_connect() as conn:
        row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM scheduled_announcements WHERE enabled = 1"
        ).fetchone()
        return int(row["cnt"]) if row else 0


def _parse_days(raw_days):
    if isinstance(raw_days, list):
        items = raw_days
    else:
        items = str(raw_days or "").split(",")
    valid = sorted({int(x) for x in items if str(x).strip().isdigit() and 0 <= int(x) <= 6})
    return valid if valid else [0, 1, 2, 3, 4, 5]


def _normalize_time_hhmm(raw_time):
    hh, mm = _parse_hhmm(str(raw_time or "09:00"), (9, 0))
    return f"{hh:02d}:{mm:02d}"


def _clean_messages(raw_messages):
    if isinstance(raw_messages, str):
        blocks = re.split(r"\r?\n\s*---+\s*\r?\n", raw_messages)
    elif isinstance(raw_messages, list):
        blocks = [str(m) for m in raw_messages]
    else:
        blocks = []

    cleaned = []
    for block in blocks:
        lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in block.splitlines()]
        joined = "\n".join(ln for ln in lines if ln).strip()[:MAX_TEXT_CHARS]
        if joined:
            cleaned.append(joined)
    return cleaned


def _pick_variation(messages, rotation_mode, last_index):
    count = len(messages)
    if count == 0:
        return -1, ""
    if count == 1:
        return 0, messages[0]
    if rotation_mode == "sequential":
        idx = (int(last_index) + 1) % count
        return idx, messages[idx]
    choices = [i for i in range(count) if i != int(last_index)]
    idx = random.choice(choices) if choices else 0
    return idx, messages[idx]


def _render_schedule_text(template, now_dt=None):
    cur = now_dt or _get_now()
    hari = DAY_NAMES_ID[cur.weekday()]
    bulan = MONTH_NAMES_ID[cur.month - 1]
    tanggal = f"{cur.day:02d} {bulan} {cur.year}"
    jam = cur.strftime("%H:%M")
    rendered = re.sub(r"\{jam\}", jam, template, flags=re.IGNORECASE)
    rendered = re.sub(r"\{hari\}", hari, rendered, flags=re.IGNORECASE)
    rendered = re.sub(r"\{tanggal\}", tanggal, rendered, flags=re.IGNORECASE)
    return rendered


def _serialize_schedule(row):
    try:
        messages = json.loads(row["messages_json"] or "[]")
    except Exception:
        messages = []
    return {
        "id": row["id"],
        "name": row["name"],
        "enabled": bool(row["enabled"]),
        "schedule_type": row["schedule_type"],
        "interval_value": row["interval_value"],
        "interval_unit": row["interval_unit"],
        "working_hours_only": bool(row["working_hours_only"]),
        "days_of_week": _parse_days(row["days_of_week"]),
        "time_of_day": row["time_of_day"],
        "messages": messages,
        "rotation_mode": row["rotation_mode"],
        "last_index": row["last_index"],
        "voice": row["voice"],
        "rate": row["rate"],
        "chime": bool(row["chime"]),
        "last_run_at": row["last_run_at"],
        "last_run_slot": row["last_run_slot"] or "",
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _trigger_schedule_row(row, now_dt=None, force_emit=False):
    cur = now_dt or _get_now()
    try:
        messages = json.loads(row["messages_json"] or "[]")
    except Exception:
        messages = []
    if not messages:
        return None
    next_idx, raw_text = _pick_variation(messages, row["rotation_mode"], row["last_index"])
    rendered = _render_schedule_text(raw_text, cur)
    voice = row["voice"] if row["voice"] in ALLOWED_VOICES else DEFAULT_VOICE
    info = _enqueue_announcement_async(
        rendered,
        voice,
        row["rate"] or "+0%",
        bool(row["chime"]),
        held_digest=False,
    )
    if not info:
        return None
    slot_key = cur.strftime("%Y-%m-%d ") + (row["time_of_day"] or cur.strftime("%H:%M"))
    now_ts = cur.timestamp()
    with _db_connect() as conn:
        if force_emit:
            conn.execute(
                "UPDATE scheduled_announcements SET last_index = ?, last_run_at = ?, updated_at = ? WHERE id = ?",
                (next_idx, now_ts, now_ts, row["id"]),
            )
        else:
            conn.execute(
                "UPDATE scheduled_announcements SET last_index = ?, last_run_at = ?, last_run_slot = ?, updated_at = ? WHERE id = ?",
                (next_idx, now_ts, slot_key, now_ts, row["id"]),
            )
        conn.commit()
    return info


def _run_due_schedules(now_dt=None):
    cur = now_dt or _get_now()
    now_ts = cur.timestamp()
    with SCHED_LOCK:
        # Yield to any active/queued ERP order synthesis so orders always take priority
        if not SYNTH_QUEUE.empty():
            return []
        with _db_connect() as conn:
            rows = conn.execute(
                "SELECT * FROM scheduled_announcements WHERE enabled = 1 ORDER BY id ASC"
            ).fetchall()

        fired = []
        for row in rows:
            stype = row["schedule_type"]
            if stype == "interval":
                if row["working_hours_only"] and not is_within_working_hours(cur):
                    continue
                unit_sec = 3600 if row["interval_unit"] == "hours" else 60
                period_sec = max(60, int(row["interval_value"] or 1) * unit_sec)
                base_ts = row["last_run_at"] if row["last_run_at"] is not None else row["created_at"]
                if now_ts - float(base_ts) >= period_sec:
                    info = _trigger_schedule_row(row, cur, force_emit=False)
                    if info:
                        fired.append(info)
            elif stype == "weekly":
                allowed_days = set(_parse_days(row["days_of_week"]))
                if cur.weekday() not in allowed_days:
                    continue
                hh, mm = _parse_hhmm(row["time_of_day"], (9, 0))
                target_dt = cur.replace(hour=hh, minute=mm, second=0, microsecond=0)
                diff = (cur - target_dt).total_seconds()
                slot_key = target_dt.strftime("%Y-%m-%d %H:%M")
                if 0 <= diff < 90 and (row["last_run_slot"] or "") != slot_key:
                    info = _trigger_schedule_row(row, cur, force_emit=False)
                    if info:
                        fired.append(info)
        return fired


def _scheduler_loop():
    while True:
        try:
            _run_due_schedules()
        except Exception as exc:
            print(f"[announcer] Scheduler error: {exc}", flush=True)
        time.sleep(5)


threading.Thread(target=_scheduler_loop, daemon=True).start()


def _require_admin():
    auth_hdr = (
        request.headers.get("X-ND-Authorization")
        or request.headers.get("Authorization")
        or ""
    ).strip()
    if not auth_hdr:
        return False, (jsonify({"error": "Authentication required"}), 401)
    req = urllib.request.Request(
        f"{NAVIDROME_URL}/api/user?_end=1&_start=0",
        headers={"X-ND-Authorization": auth_hdr},
    )
    try:
        with urllib.request.urlopen(req, timeout=4) as resp:
            if resp.status == 200:
                return True, None
    except urllib.error.HTTPError as err:
        return False, (
            jsonify({"error": "Admin privileges required"}),
            403 if err.code == 403 else 401,
        )
    except Exception:
        return False, (jsonify({"error": "Unable to verify admin session"}), 503)
    return False, (jsonify({"error": "Admin privileges required"}), 403)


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
            "schedule_count": _count_enabled_schedules(),
            "queue_depth": SYNTH_QUEUE.qsize(),
            "chunk_max_chars": CHUNK_MAX_CHARS,
            "max_text_chars": MAX_TEXT_CHARS,
            "work_schedule": _work_schedule_payload(),
        }
    )


@app.route("/schedules", methods=["GET"])
def list_schedules():
    ok, err_resp = _require_admin()
    if not ok:
        return err_resp
    with _db_connect() as conn:
        rows = conn.execute(
            "SELECT * FROM scheduled_announcements ORDER BY id DESC"
        ).fetchall()
    now_dt = _get_now()
    return jsonify(
        {
            "ok": True,
            "items": [_serialize_schedule(r) for r in rows],
            "server_time": now_dt.strftime("%H:%M"),
            "timezone": WORK_TZ_NAME,
            "within_working_hours": is_within_working_hours(now_dt),
        }
    )


@app.route("/schedules", methods=["POST"])
def create_schedule():
    ok, err_resp = _require_admin()
    if not ok:
        return err_resp
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()[:80]
    messages = _clean_messages(data.get("messages"))
    if not name:
        return jsonify({"error": "Nama jadwal wajib diisi"}), 400
    if not messages:
        return jsonify({"error": "Minimal 1 teks pengumuman wajib diisi"}), 400

    schedule_type = data.get("schedule_type")
    if schedule_type not in ("interval", "weekly"):
        schedule_type = "interval"
    try:
        interval_value = max(1, min(1440, int(data.get("interval_value") or 60)))
    except (TypeError, ValueError):
        interval_value = 60
    interval_unit = "hours" if data.get("interval_unit") == "hours" else "minutes"
    working_hours_only = 1 if data.get("working_hours_only", True) else 0
    days_csv = ",".join(str(d) for d in _parse_days(data.get("days_of_week")))
    time_of_day = _normalize_time_hhmm(data.get("time_of_day"))
    rotation_mode = "sequential" if data.get("rotation_mode") == "sequential" else "random"
    voice = (data.get("voice") or DEFAULT_VOICE).strip()
    if voice not in ALLOWED_VOICES:
        voice = DEFAULT_VOICE
    chime = 1 if data.get("chime", True) else 0
    enabled = 1 if data.get("enabled", True) else 0
    now_ts = time.time()

    with _db_connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO scheduled_announcements (
                name, enabled, schedule_type, interval_value, interval_unit,
                working_hours_only, days_of_week, time_of_day, messages_json,
                rotation_mode, last_index, voice, rate, chime, last_run_at,
                last_run_slot, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, -1, ?, '+0%', ?, NULL, '', ?, ?)
            """,
            (
                name,
                enabled,
                schedule_type,
                interval_value,
                interval_unit,
                working_hours_only,
                days_csv,
                time_of_day,
                json.dumps(messages, ensure_ascii=False),
                rotation_mode,
                voice,
                chime,
                now_ts,
                now_ts,
            ),
        )
        new_id = cur.lastrowid
        row = conn.execute(
            "SELECT * FROM scheduled_announcements WHERE id = ?", (new_id,)
        ).fetchone()
        conn.commit()
    return jsonify({"ok": True, "item": _serialize_schedule(row)}), 201


@app.route("/schedules/<int:sched_id>", methods=["PUT"])
def update_schedule(sched_id):
    ok, err_resp = _require_admin()
    if not ok:
        return err_resp
    data = request.get_json(silent=True) or {}
    with _db_connect() as conn:
        row = conn.execute(
            "SELECT * FROM scheduled_announcements WHERE id = ?", (sched_id,)
        ).fetchone()
        if not row:
            return jsonify({"error": "Jadwal tidak ditemukan"}), 404

        name = (data["name"].strip()[:80] if "name" in data else row["name"])
        if not name:
            return jsonify({"error": "Nama jadwal wajib diisi"}), 400

        if "messages" in data:
            messages = _clean_messages(data.get("messages"))
            if not messages:
                return jsonify({"error": "Minimal 1 teks pengumuman wajib diisi"}), 400
            messages_json = json.dumps(messages, ensure_ascii=False)
        else:
            messages_json = row["messages_json"]

        schedule_type = (
            data["schedule_type"]
            if data.get("schedule_type") in ("interval", "weekly")
            else row["schedule_type"]
        )
        try:
            interval_value = (
                max(1, min(1440, int(data["interval_value"])))
                if "interval_value" in data
                else row["interval_value"]
            )
        except (TypeError, ValueError):
            interval_value = row["interval_value"]
        interval_unit = (
            ("hours" if data["interval_unit"] == "hours" else "minutes")
            if "interval_unit" in data
            else row["interval_unit"]
        )
        working_hours_only = (
            (1 if data["working_hours_only"] else 0)
            if "working_hours_only" in data
            else row["working_hours_only"]
        )
        days_csv = (
            ",".join(str(d) for d in _parse_days(data["days_of_week"]))
            if "days_of_week" in data
            else row["days_of_week"]
        )
        time_of_day = (
            _normalize_time_hhmm(data["time_of_day"])
            if "time_of_day" in data
            else row["time_of_day"]
        )
        rotation_mode = (
            ("sequential" if data["rotation_mode"] == "sequential" else "random")
            if "rotation_mode" in data
            else row["rotation_mode"]
        )
        voice = row["voice"]
        if "voice" in data and data["voice"] in ALLOWED_VOICES:
            voice = data["voice"]
        chime = (1 if data["chime"] else 0) if "chime" in data else row["chime"]
        enabled = (1 if data["enabled"] else 0) if "enabled" in data else row["enabled"]
        now_ts = time.time()

        # Reset run slot if weekly time changed so updated time fires cleanly today
        last_run_slot = "" if time_of_day != row["time_of_day"] else row["last_run_slot"]

        conn.execute(
            """
            UPDATE scheduled_announcements
            SET name = ?, enabled = ?, schedule_type = ?, interval_value = ?,
                interval_unit = ?, working_hours_only = ?, days_of_week = ?,
                time_of_day = ?, messages_json = ?, rotation_mode = ?,
                voice = ?, chime = ?, last_run_slot = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                name,
                enabled,
                schedule_type,
                interval_value,
                interval_unit,
                working_hours_only,
                days_csv,
                time_of_day,
                messages_json,
                rotation_mode,
                voice,
                chime,
                last_run_slot,
                now_ts,
                sched_id,
            ),
        )
        updated = conn.execute(
            "SELECT * FROM scheduled_announcements WHERE id = ?", (sched_id,)
        ).fetchone()
        conn.commit()
    return jsonify({"ok": True, "item": _serialize_schedule(updated)})


@app.route("/schedules/<int:sched_id>", methods=["DELETE"])
def delete_schedule(sched_id):
    ok, err_resp = _require_admin()
    if not ok:
        return err_resp
    with _db_connect() as conn:
        cur = conn.execute(
            "DELETE FROM scheduled_announcements WHERE id = ?", (sched_id,)
        )
        conn.commit()
        if cur.rowcount == 0:
            return jsonify({"error": "Jadwal tidak ditemukan"}), 404
    return jsonify({"ok": True})


@app.route("/schedules/<int:sched_id>/run", methods=["POST"])
def run_schedule_now(sched_id):
    ok, err_resp = _require_admin()
    if not ok:
        return err_resp
    with SCHED_LOCK:
        with _db_connect() as conn:
            row = conn.execute(
                "SELECT * FROM scheduled_announcements WHERE id = ?", (sched_id,)
            ).fetchone()
        if not row:
            return jsonify({"error": "Jadwal tidak ditemukan"}), 404
        info = _trigger_schedule_row(row, _get_now(), force_emit=True)
        if not info:
            return jsonify({"error": "Teks variasi kosong"}), 400
    return jsonify({"ok": True, "queued": True, **info}), 202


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
