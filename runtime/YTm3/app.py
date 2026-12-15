import os
import re
import glob
import time
import uuid
import shutil
import tempfile
import logging
import threading
from flask import Flask, request, jsonify, send_from_directory, send_file
from flask_cors import CORS
import yt_dlp
from imageio_ffmpeg import get_ffmpeg_exe
from metadata import enrich_metadata, parse_youtube_metadata, tag_and_save_mp3

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_LIBRARY_DIR = os.path.abspath(
    os.path.join(BASE_DIR, "..", "..", "library")
)
LIBRARY_DIR = os.environ.get("NAVIDROME_LIBRARY_DIR", DEFAULT_LIBRARY_DIR)

AUDIO_DIR = os.path.join(tempfile.gettempdir(), "ytm3_audio")
os.makedirs(AUDIO_DIR, exist_ok=True)
os.makedirs(LIBRARY_DIR, exist_ok=True)

AUDIO_FILES = {}
AUDIO_TTL_SECONDS = 3 * 60 * 60
FFMPEG_PATH = get_ffmpeg_exe()

QUEUE_LOCK = threading.Lock()
QUEUE_EVENT = threading.Event()
QUEUE_JOBS = []
ACTIVE_JOB_STATUSES = {"queued", "retrying", "enriching", "downloading", "tagging"}
MAX_SAVE_RETRIES = int(os.environ.get("YTM3_MAX_RETRIES", "3"))
RETRY_DELAYS_SEC = (4, 8, 12)
NON_RETRYABLE_HINTS = (
    "sign-in",
    "sign in",
    "geo-restricted",
    "private video",
    "video unavailable",
    "removed by the uploader",
)

app = Flask(__name__, static_folder=BASE_DIR, static_url_path="")
CORS(
    app,
    origins=[
        "http://localhost:5000",
        "http://127.0.0.1:5000",
        "http://music.test",
        "https://music.test",
    ],
)

AUDIO_MIMETYPES = {
    "m4a": "audio/mp4",
    "mp4": "audio/mp4",
    "webm": "audio/webm",
    "opus": "audio/ogg",
    "ogg": "audio/ogg",
    "mp3": "audio/mpeg",
    "aac": "audio/aac",
    "flac": "audio/flac",
    "wav": "audio/wav",
}


@app.route("/")
def index():
    return send_from_directory(BASE_DIR, "index.html")


def _base_ydl_opts(format_selector=None):
    node_path = os.environ.get("YTM3_NODE_PATH") or shutil.which("node")
    opts = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "js_runtimes": {
            "deno": {"path": None},
            "node": {"path": node_path},
        },
        "remote_components": ["ejs:github"],
    }
    if format_selector:
        opts["format"] = format_selector
    return opts


def _safe_filename(name):
    return re.sub(r'[\\/:*?"<>|\x00-\x1f]+', "_", name).strip() or "audio"


def _audio_mimetype(ext):
    return AUDIO_MIMETYPES.get(ext.lower(), "application/octet-stream")


def _prune_audio_files():
    while True:
        time.sleep(60)
        now = time.time()
        expired = [
            k for k, v in AUDIO_FILES.items() if now - v["created"] > AUDIO_TTL_SECONDS
        ]
        for key in expired:
            entry = AUDIO_FILES.pop(key, None)
            if entry:
                try:
                    os.unlink(entry["path"])
                except OSError:
                    pass


threading.Thread(target=_prune_audio_files, daemon=True).start()


def format_duration(seconds):
    if not seconds:
        return "00:00"
    m, s = divmod(int(seconds), 60)
    h, m = divmod(m, 60)
    if h > 0:
        return f"{h:02d}:{m:02d}:{s:02d}"
    return f"{m:02d}:{s:02d}"


ERROR_GUESS = {
    "sign in": "This video requires YouTube sign-in, which is not supported without cookies. Try another video.",
    "not a bot": "YouTube is blocking the request. Wait a moment and try again, or try another video.",
    "no video formats": "No downloadable formats found for this video.",
    "no audio stream": "No audio stream is available for this video.",
    "requested format": "The requested format is not available. Trying alternative sources...",
    "geo": "This video is geo-restricted and cannot be accessed from your location.",
}


def friendly_error(msg):
    lower = msg.lower()
    for key, hint in ERROR_GUESS.items():
        if key in lower:
            return hint
    return None


def _extract_info(url, format_selector=None):
    ydl_opts = _base_ydl_opts(format_selector=format_selector)
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=False)
        if "entries" in info and len(info["entries"]) > 0:
            info = info["entries"][0]
        return info


@app.route("/api/status")
def api_status():
    return jsonify({"status": "ok"})


@app.route("/api/info", methods=["POST"])
def get_info():
    data = request.get_json() or {}
    url = data.get("url", "").strip()
    if not url:
        return jsonify({"error": "URL is required"}), 400

    try:
        info = _extract_info(url)

        video_id = info.get("id")
        title = info.get("title")
        uploader = info.get("uploader") or info.get("channel") or "YouTube Creator"
        duration_str = format_duration(info.get("duration"))
        thumbnail = (
            info.get("thumbnail") or f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
        )

        return jsonify(
            {
                "id": video_id,
                "title": title,
                "author": uploader,
                "duration": duration_str,
                "thumbnail": thumbnail,
            }
        )
    except Exception as e:
        err = friendly_error(str(e)) or str(e)
        return jsonify({"error": err}), 500


@app.route("/api/download", methods=["POST"])
def download_audio():
    data = request.get_json() or {}
    url = data.get("url", "").strip()
    if not url:
        return jsonify({"error": "URL is required"}), 400

    token = uuid.uuid4().hex
    opts = _base_ydl_opts(format_selector="bestaudio/best")
    opts["outtmpl"] = os.path.join(AUDIO_DIR, token + ".%(ext)s")
    opts["ffmpeg_location"] = FFMPEG_PATH
    opts["postprocessors"] = [
        {
            "key": "FFmpegExtractAudio",
            "preferredcodec": "mp3",
            "preferredquality": "0",
        }
    ]

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=True)
            if "entries" in info and len(info["entries"]) > 0:
                info = info["entries"][0]

        produced = glob.glob(os.path.join(AUDIO_DIR, token + ".*"))
        if not produced:
            raise RuntimeError("No audio file was produced.")
        filepath = max(produced, key=os.path.getmtime)

        ext = os.path.splitext(filepath)[1].lstrip(".") or "mp3"
        filename = f"{_safe_filename(info.get('title') or 'audio')}.{ext}"
        AUDIO_FILES[token] = {
            "path": filepath,
            "filename": filename,
            "ext": ext,
            "created": time.time(),
        }

        return jsonify(
            {
                "file_id": token,
                "filename": filename,
                "ext": ext,
                "size": os.path.getsize(filepath),
            }
        )
    except Exception as e:
        err = friendly_error(str(e)) or str(e)
        return jsonify({"error": err}), 500


@app.route("/api/metadata", methods=["POST"])
def get_enriched_metadata():
    data = request.get_json() or {}
    url = data.get("url", "").strip()
    if not url:
        return jsonify({"error": "URL is required"}), 400

    try:
        info = _extract_info(url)
        merged, candidates = enrich_metadata(info)
        merged["duration"] = format_duration(info.get("duration"))
        merged["candidates"] = candidates
        return jsonify(merged)
    except Exception as e:
        err = friendly_error(str(e)) or str(e)
        return jsonify({"error": err}), 500


def _download_and_save_mp3(url, meta_overrides=None, on_stage=None):
    overrides = meta_overrides or {}
    token = uuid.uuid4().hex
    opts = _base_ydl_opts(format_selector="bestaudio/best")
    opts["outtmpl"] = os.path.join(AUDIO_DIR, token + ".%(ext)s")
    opts["ffmpeg_location"] = FFMPEG_PATH
    opts["postprocessors"] = [
        {
            "key": "FFmpegExtractAudio",
            "preferredcodec": "mp3",
            "preferredquality": "0",
        }
    ]

    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=True)
        if "entries" in info and len(info["entries"]) > 0:
            info = info["entries"][0]

    produced = glob.glob(os.path.join(AUDIO_DIR, token + ".*"))
    if not produced:
        raise RuntimeError("No audio file was produced.")
    filepath = max(produced, key=os.path.getmtime)

    if on_stage:
        on_stage("tagging")

    meta = {
        "title": overrides.get("title") or info.get("title") or "Unknown Title",
        "artist": overrides.get("artist") or info.get("uploader") or "Unknown Artist",
        "album_artist": overrides.get("album_artist")
        or overrides.get("artist")
        or info.get("uploader")
        or "Unknown Artist",
        "album": overrides.get("album") or "Singles",
        "year": overrides.get("year") or "",
        "cover_url": overrides.get("cover_url") or "",
        "fallback_cover_url": overrides.get("fallback_cover_url")
        or info.get("thumbnail")
        or "",
    }
    saved = tag_and_save_mp3(filepath, meta, LIBRARY_DIR)
    return {"ok": True, **meta, **saved}


def _update_job(job_id, **fields):
    with QUEUE_LOCK:
        for job in QUEUE_JOBS:
            if job["id"] == job_id:
                job.update(fields)
                job["updated_at"] = time.time()
                return job
    return None


def _is_non_retryable(err_msg):
    lower = (err_msg or "").lower()
    return any(hint in lower for hint in NON_RETRYABLE_HINTS)


def _process_queue_job(job):
    job_id = job["id"]
    url = job["url"]
    retry_count = int(job.get("retry_count") or 0)
    try:
        meta_overrides = {
            "title": job.get("title"),
            "artist": job.get("artist"),
            "album_artist": job.get("album_artist"),
            "album": job.get("album"),
            "year": job.get("year"),
            "cover_url": job.get("cover_url"),
            "fallback_cover_url": job.get("fallback_cover_url"),
        }

        if job.get("auto_enrich"):
            _update_job(job_id, status="enriching", error="")
            info = _extract_info(url)
            yt_meta = parse_youtube_metadata(info)
            meta_overrides = {
                "title": yt_meta.get("title") or meta_overrides.get("title"),
                "artist": yt_meta.get("artist") or meta_overrides.get("artist"),
                "album_artist": yt_meta.get("album_artist")
                or yt_meta.get("artist")
                or meta_overrides.get("album_artist"),
                "album": yt_meta.get("album") or meta_overrides.get("album") or "Singles",
                "year": yt_meta.get("year") or meta_overrides.get("year") or "",
                "cover_url": yt_meta.get("cover_url")
                or meta_overrides.get("cover_url")
                or "",
                "fallback_cover_url": yt_meta.get("fallback_cover_url")
                or meta_overrides.get("fallback_cover_url")
                or "",
            }
            _update_job(job_id, **meta_overrides)

        _update_job(job_id, status="downloading", error="")
        result = _download_and_save_mp3(
            url,
            meta_overrides=meta_overrides,
            on_stage=lambda stage: _update_job(job_id, status=stage),
        )
        _update_job(
            job_id,
            status="done",
            title=result.get("title"),
            artist=result.get("artist"),
            album_artist=result.get("album_artist"),
            album=result.get("album"),
            year=result.get("year"),
            relative_path=result.get("relative_path"),
            has_cover=result.get("has_cover"),
            next_retry_at=0,
            error="",
        )
    except Exception as e:
        err = friendly_error(str(e)) or str(e)
        if not _is_non_retryable(err) and retry_count < MAX_SAVE_RETRIES:
            next_attempt = retry_count + 1
            delay = RETRY_DELAYS_SEC[min(retry_count, len(RETRY_DELAYS_SEC) - 1)]
            logger.warning(
                "Job %s failed (%s). Scheduling retry %s/%s in %ss",
                job_id,
                err,
                next_attempt,
                MAX_SAVE_RETRIES,
                delay,
            )
            _update_job(
                job_id,
                status="retrying",
                retry_count=next_attempt,
                next_retry_at=time.time() + delay,
                error=f"{err} (retrying {next_attempt}/{MAX_SAVE_RETRIES} in {delay}s)",
            )
        else:
            _update_job(job_id, status="error", next_retry_at=0, error=err)


def _queue_worker_loop():
    while True:
        next_job = None
        now = time.time()
        with QUEUE_LOCK:
            for job in QUEUE_JOBS:
                status = job["status"]
                if status == "queued" or (
                    status == "retrying" and float(job.get("next_retry_at") or 0) <= now
                ):
                    next_job = dict(job)
                    break
        if next_job:
            _process_queue_job(next_job)
        else:
            QUEUE_EVENT.wait(timeout=0.5)
            QUEUE_EVENT.clear()


threading.Thread(target=_queue_worker_loop, daemon=True).start()


@app.route("/api/save-library", methods=["POST"])
def save_to_library():
    data = request.get_json() or {}
    url = data.get("url", "").strip()
    if not url:
        return jsonify({"error": "URL is required"}), 400

    last_err = ""
    for attempt in range(2):
        try:
            result = _download_and_save_mp3(url, meta_overrides=data)
            return jsonify(result)
        except Exception as e:
            last_err = friendly_error(str(e)) or str(e)
            if attempt == 0 and not _is_non_retryable(last_err):
                time.sleep(3)
                continue
            break
    return jsonify({"error": last_err}), 500


@app.route("/api/queue", methods=["GET"])
def list_queue():
    with QUEUE_LOCK:
        jobs = [dict(j) for j in QUEUE_JOBS]
    return jsonify(
        {
            "jobs": jobs,
            "active_count": sum(1 for j in jobs if j["status"] in ACTIVE_JOB_STATUSES),
            "queued_count": sum(1 for j in jobs if j["status"] == "queued"),
            "done_count": sum(1 for j in jobs if j["status"] == "done"),
            "error_count": sum(1 for j in jobs if j["status"] == "error"),
        }
    )


@app.route("/api/queue", methods=["POST"])
def enqueue_download():
    data = request.get_json() or {}
    url = (data.get("url") or "").strip()
    if not url:
        return jsonify({"error": "URL is required"}), 400

    video_id = (data.get("video_id") or "").strip()
    with QUEUE_LOCK:
        for existing in QUEUE_JOBS:
            same_target = (video_id and existing.get("video_id") == video_id) or (
                existing.get("url") == url
            )
            if same_target and existing.get("status") in ACTIVE_JOB_STATUSES:
                return jsonify({"job": dict(existing), "already_queued": True}), 200

        job = {
            "id": uuid.uuid4().hex,
            "video_id": video_id,
            "url": url,
            "status": "queued",
            "retry_count": 0,
            "max_retries": MAX_SAVE_RETRIES,
            "next_retry_at": 0,
            "auto_enrich": bool(data.get("auto_enrich", True)),
            "title": (data.get("title") or "").strip(),
            "artist": (data.get("artist") or "").strip(),
            "album_artist": (data.get("album_artist") or data.get("artist") or "").strip(),
            "album": (data.get("album") or "").strip(),
            "year": (data.get("year") or "").strip(),
            "cover_url": (data.get("cover_url") or "").strip(),
            "fallback_cover_url": (data.get("fallback_cover_url") or "").strip(),
            "relative_path": "",
            "has_cover": False,
            "error": "",
            "created_at": time.time(),
            "updated_at": time.time(),
        }
        QUEUE_JOBS.append(job)

    QUEUE_EVENT.set()
    return jsonify({"job": job, "already_queued": False}), 201


@app.route("/api/queue/<job_id>", methods=["DELETE"])
def remove_queue_job(job_id):
    with QUEUE_LOCK:
        for idx, job in enumerate(QUEUE_JOBS):
            if job["id"] == job_id:
                if job["status"] in {"enriching", "downloading", "tagging"}:
                    return jsonify({"error": "Cannot remove active job"}), 409
                QUEUE_JOBS.pop(idx)
                return jsonify({"ok": True})
    return jsonify({"error": "Job not found"}), 404


@app.route("/api/queue/clear", methods=["POST"])
def clear_finished_queue():
    with QUEUE_LOCK:
        QUEUE_JOBS[:] = [
            j for j in QUEUE_JOBS if j["status"] in ACTIVE_JOB_STATUSES
        ]
    return jsonify({"ok": True})


@app.route("/api/file/<file_id>")
def serve_audio(file_id):
    entry = AUDIO_FILES.get(file_id)
    if not entry or not os.path.isfile(entry["path"]):
        return jsonify({"error": "Audio file expired or not found. Try again."}), 404

    download = request.args.get("download") == "1"
    return send_file(
        entry["path"],
        mimetype=_audio_mimetype(entry["ext"]),
        as_attachment=download,
        download_name=entry["filename"],
        conditional=True,
    )


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False, threaded=True)
