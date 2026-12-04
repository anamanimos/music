import asyncio
import os
import sqlite3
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
ALLOWED_VOICES = {
    "id-ID-GadisNeural",
    "id-ID-ArdiNeural",
}
AUDIO_DIR = os.path.join(tempfile.gettempdir(), "navidrome_announcer_audio")
os.makedirs(AUDIO_DIR, exist_ok=True)
AUDIO_TTL_SECONDS = 3600
MAX_EVENTS = 50

WORK_TZ_NAME = os.environ.get("ANNOUNCER_TZ", "Asia/Jakarta")
WORK_START_STR = os.environ.get("ANNOUNCER_WORK_START", "08:00")
WORK_END_STR = os.environ.get("ANNOUNCER_WORK_END", "16:30")
WORK_DAYS = {
    int(d.strip())
    for d in os.environ.get("ANNOUNCER_WORK_DAYS", "0,1,2,3,4,5").split(",")
    if d.strip().isdigit()
}
SUMMARY_THRESHOLD = int(os.environ.get("ANNOUNCER_SUMMARY_THRESHOLD", "3"))

app = Flask(__name__)

EVENTS_LOCK = threading.Lock()
RELEASE_LOCK = threading.Lock()
SYNTH_LOCK = threading.Lock()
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
    communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
    await communicate.save(out_path)


def _generate_audio(text, voice, rate, out_path):
    loop = asyncio.new_event_loop()
    try:
        asyncio.set_event_loop(loop)
        loop.run_until_complete(_synthesize_mp3(text, voice, rate, out_path))
    finally:
        loop.close()


def _enqueue_live_announcement(text, voice, rate, chime, held_digest=False):
    audio_id = uuid.uuid4().hex
    out_path = os.path.join(AUDIO_DIR, f"{audio_id}.mp3")
    with SYNTH_LOCK:
        _generate_audio(text, voice, rate, out_path)

        with EVENTS_LOCK:
            seq = _next_seq()
            event = {
                "seq": seq,
                "id": audio_id,
                "text": text,
                "voice": voice,
                "chime": chime,
                "audio_url": f"/announce-api/audio/{audio_id}.mp3",
                "created_at": time.time(),
                "held_digest": held_digest,
            }
            EVENTS.append(event)
            if len(EVENTS) > MAX_EVENTS:
                del EVENTS[: len(EVENTS) - MAX_EVENTS]
    return event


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
                try:
                    evt = _enqueue_live_announcement(
                        row["text"],
                        row["voice"],
                        row["rate"],
                        bool(row["chime"]),
                        held_digest=True,
                    )
                    released.append(evt)
                except Exception:
                    continue
        else:
            summary_text = (
                f"Selamat pagi, terdapat {len(rows)} order baru masuk di luar jam kerja. "
                "Silakan cek daftar pesanan."
            )
            try:
                evt = _enqueue_live_announcement(
                    summary_text,
                    DEFAULT_VOICE,
                    "+0%",
                    True,
                    held_digest=True,
                )
                released.append(evt)
            except Exception:
                pass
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
    if len(text) > 500:
        text = text[:500]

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

    try:
        event = _enqueue_live_announcement(text, voice, rate, chime)
    except Exception as exc:
        return jsonify({"error": f"Edge TTS failed: {exc}"}), 500

    return (
        jsonify(
            {
                "ok": True,
                "held": False,
                "status": "announced",
                "within_working_hours": in_hours,
                **event,
            }
        ),
        201,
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
