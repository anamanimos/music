import asyncio
import os
import tempfile
import threading
import time
import uuid
import edge_tts
from flask import Flask, jsonify, request, send_file

DEFAULT_VOICE = os.environ.get("ANNOUNCER_VOICE", "id-ID-GadisNeural")
ALLOWED_VOICES = {
    "id-ID-GadisNeural",
    "id-ID-ArdiNeural",
}
AUDIO_DIR = os.path.join(tempfile.gettempdir(), "navidrome_announcer_audio")
os.makedirs(AUDIO_DIR, exist_ok=True)
AUDIO_TTL_SECONDS = 3600
MAX_EVENTS = 50

app = Flask(__name__)

EVENTS_LOCK = threading.Lock()
EVENTS = []
SEQ_COUNTER = 0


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

    parts = []
    if customer:
        parts.append(f"Order Baru oleh {customer}")
    else:
        parts.append("Order Baru masuk")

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


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"ok": True, "default_voice": DEFAULT_VOICE})


@app.route("/notify", methods=["GET", "POST"])
def notify():
    global SEQ_COUNTER

    if request.method == "GET":
        payload = request.args.to_dict()
    else:
        payload = request.get_json(silent=True) or request.form.to_dict() or request.args.to_dict()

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

    audio_id = uuid.uuid4().hex
    out_path = os.path.join(AUDIO_DIR, f"{audio_id}.mp3")

    try:
        _generate_audio(text, voice, rate, out_path)
    except Exception as exc:
        return jsonify({"error": f"Edge TTS failed: {exc}"}), 500

    with EVENTS_LOCK:
        SEQ_COUNTER += 1
        event = {
            "seq": SEQ_COUNTER,
            "id": audio_id,
            "text": text,
            "voice": voice,
            "chime": chime,
            "audio_url": f"/announce-api/audio/{audio_id}.mp3",
            "created_at": time.time(),
        }
        EVENTS.append(event)
        if len(EVENTS) > MAX_EVENTS:
            del EVENTS[: len(EVENTS) - MAX_EVENTS]

    return jsonify({"ok": True, **event}), 201


@app.route("/events", methods=["GET"])
def events():
    try:
        since = int(request.args.get("since", "0"))
    except ValueError:
        since = 0

    with EVENTS_LOCK:
        latest_seq = SEQ_COUNTER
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
