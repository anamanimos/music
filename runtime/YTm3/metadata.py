import io
import os
import re
import shutil
from difflib import SequenceMatcher
import requests
from PIL import Image
from mutagen.id3 import ID3, ID3NoHeaderError, TIT2, TPE1, TPE2, TALB, TDRC, TRCK, APIC

MB_HEADERS = {
    "User-Agent": "NavidromeStudioYTm3/1.0 (http://music.test)",
    "Accept": "application/json",
}

NOISE_PATTERN = re.compile(
    r"\s*[\(\[]"
    r"(?:official\s*(?:music\s*)?(?:video|audio|lyric(?:s)?(?:\s*video)?|visualizer|mv|live|performance)|"
    r"lyric(?:s)?(?:\s*video)?|audio(?:\s*only)?|music\s*video|hd|4k|hq|remastered(?:\s*\d{4})?|"
    r"full\s*(?:album|version|song)|video\s*(?:klip|clip|lirik)|lirik(?:\s*lagu)?)"
    r"[\)\]]",
    re.IGNORECASE,
)

SUFFIX_NOISE_PATTERN = re.compile(
    r"\s*(?:\||//)\s*(?:official|lyric|audio|mv|hd|4k).*$",
    re.IGNORECASE,
)


def clean_text(value):
    if not value:
        return ""
    text = NOISE_PATTERN.sub("", value)
    text = SUFFIX_NOISE_PATTERN.sub("", text)
    return re.sub(r"\s{2,}", " ", text).strip(" -–—|")


def clean_uploader(uploader):
    if not uploader:
        return ""
    name = re.sub(r"\s*-\s*Topic$", "", uploader, flags=re.IGNORECASE)
    name = re.sub(r"(Official|VEVO)$", "", name, flags=re.IGNORECASE).strip(" -")
    return name or uploader.strip()


def sanitize_path_part(value, fallback):
    cleaned = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', "_", (value or "").strip())
    cleaned = cleaned.strip(". ")
    return cleaned or fallback


def extract_year(info):
    for key in ("release_year",):
        if info.get(key):
            return str(info[key])[:4]
    for key in ("release_date", "upload_date"):
        val = str(info.get(key) or "")
        if len(val) >= 4 and val[:4].isdigit():
            return val[:4]
    return ""


def _norm_cmp(value):
    text = re.sub(r"[^a-z0-9\s]+", " ", (value or "").lower())
    return re.sub(r"\s{2,}", " ", text).strip()


def _similar_entity(a, b, threshold=0.8):
    na = _norm_cmp(a)
    nb = _norm_cmp(b)
    if not na or not nb:
        return False
    if na == nb or na in nb or nb in na:
        return True
    return SequenceMatcher(None, na, nb).ratio() >= threshold


def parse_youtube_metadata(info):
    raw_title = info.get("title") or ""
    uploader = clean_uploader(info.get("uploader") or info.get("channel") or "")
    yt_track = clean_text(info.get("track") or "")
    yt_artist = clean_text(info.get("artist") or info.get("creator") or "")
    yt_album = clean_text(info.get("album") or "")
    year = extract_year(info)

    title = yt_track
    artist = yt_artist

    if not title or not artist:
        cleaned = clean_text(raw_title)
        parts = re.split(r"\s+[-–—]\s+", cleaned, maxsplit=1)
        if len(parts) == 2 and parts[0].strip() and parts[1].strip():
            left = parts[0].strip()
            right = parts[1].strip()
            # Handle "Title - Artist" videos when right side clearly matches channel/uploader
            if (
                uploader
                and _similar_entity(right, uploader, threshold=0.75)
                and not _similar_entity(left, uploader, threshold=0.75)
            ):
                title = title or left
                artist = artist or right
            else:
                artist = artist or left
                title = title or right
        else:
            title = title or cleaned or raw_title or "Unknown Title"
            artist = artist or uploader or "Unknown Artist"

    video_id = info.get("id") or ""
    fallback_cover = (
        info.get("thumbnail")
        or (f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg" if video_id else "")
    )

    return {
        "id": video_id,
        "title": title,
        "artist": artist,
        "album_artist": artist,
        "album": yt_album or "Singles",
        "year": year,
        "cover_url": fallback_cover,
        "fallback_cover_url": fallback_cover,
        "source": "youtube_music" if (yt_track and yt_album) else "youtube",
    }


def _check_cover_art(release_id, release_group_id=None):
    urls = []
    if release_id:
        urls.append(f"https://coverartarchive.org/release/{release_id}/front-500")
    if release_group_id:
        urls.append(
            f"https://coverartarchive.org/release-group/{release_group_id}/front-500"
        )
    for url in urls:
        try:
            resp = requests.head(url, headers=MB_HEADERS, allow_redirects=True, timeout=4)
            if resp.status_code == 200:
                return resp.url or url
        except requests.RequestException:
            continue
    return ""


def _build_candidate(rec, rel):
    artists = rec.get("artist-credit") or []
    artist_name = "".join(
        f"{a.get('name', '')}{a.get('joinphrase', '')}" for a in artists
    ).strip()
    release_id = rel.get("id") or ""
    rg_id = (rel.get("release-group") or {}).get("id") or ""
    date_str = str(rel.get("date") or rec.get("first-release-date") or "")
    year = date_str[:4] if len(date_str) >= 4 and date_str[:4].isdigit() else ""

    return {
        "title": rec.get("title") or "",
        "artist": artist_name,
        "album_artist": artist_name,
        "album": rel.get("title") or "",
        "year": year,
        "release_id": release_id,
        "release_group_id": rg_id,
        "cover_url": "",
    }


def lookup_musicbrainz(artist, title):
    if not title or not artist or artist.lower() == "unknown artist":
        return None, []

    query = f'recording:"{title}" AND artist:"{artist}"'
    try:
        resp = requests.get(
            "https://musicbrainz.org/ws/2/recording/",
            params={"query": query, "fmt": "json", "limit": 5},
            headers=MB_HEADERS,
            timeout=6,
        )
        recordings = (
            (resp.json().get("recordings") or []) if resp.status_code == 200 else []
        )
    except requests.RequestException:
        recordings = []

    if not recordings:
        return None, []

    candidates = []
    seen = set()
    for rec in recordings:
        releases = rec.get("releases") or [{}]
        for rel in releases[:2]:
            cand = _build_candidate(rec, rel)
            if not _similar_entity(artist, cand["artist"], threshold=0.8):
                continue
            if not _similar_entity(title, cand["title"], threshold=0.8):
                continue
            key = (cand["title"].lower(), cand["artist"].lower(), cand["album"].lower())
            if not cand["title"] or not cand["album"] or key in seen:
                continue
            seen.add(key)
            candidates.append(cand)
            if len(candidates) >= 5:
                break
        if len(candidates) >= 5:
            break

    if not candidates:
        return None, []

    # Resolve Cover Art Archive URLs for top candidates (at most first 3 to stay fast)
    for cand in candidates[:3]:
        cand["cover_url"] = _check_cover_art(
            cand.get("release_id"), cand.get("release_group_id")
        )

    best = next((c for c in candidates if c.get("cover_url")), candidates[0])
    return best, candidates


def enrich_metadata(info):
    """Use authentic YouTube metadata by default; only attach strictly verified optional candidates."""
    base = parse_youtube_metadata(info)
    _, candidates = lookup_musicbrainz(base["artist"], base["title"])
    return dict(base), candidates


def fetch_square_cover_bytes(cover_url, fallback_url=""):
    for url in [u for u in (cover_url, fallback_url) if u]:
        try:
            resp = requests.get(url, headers=MB_HEADERS, timeout=8)
            if resp.status_code != 200 or not resp.content:
                continue
            img = Image.open(io.BytesIO(resp.content)).convert("RGB")
            w, h = img.size
            if w != h:
                side = min(w, h)
                left = (w - side) // 2
                top = (h - side) // 2
                img = img.crop((left, top, left + side, top + side))
            if max(img.size) > 800:
                img = img.resize((800, 800), Image.Resampling.LANCZOS)
            out = io.BytesIO()
            img.save(out, format="JPEG", quality=92)
            return out.getvalue()
        except Exception:
            continue
    return None


def tag_and_save_mp3(src_mp3, meta, library_dir):
    title = (meta.get("title") or "Unknown Title").strip()
    artist = (meta.get("artist") or "Unknown Artist").strip()
    album_artist = (meta.get("album_artist") or artist).strip()
    album = (meta.get("album") or "Singles").strip()
    year = str(meta.get("year") or "").strip()[:4]
    track_number = str(meta.get("track_number") or "").strip()

    cover_bytes = fetch_square_cover_bytes(
        meta.get("cover_url") or "", meta.get("fallback_cover_url") or ""
    )

    try:
        tags = ID3(src_mp3)
    except ID3NoHeaderError:
        tags = ID3()

    tags.delall("TIT2")
    tags.delall("TPE1")
    tags.delall("TPE2")
    tags.delall("TALB")
    tags.delall("TDRC")
    tags.delall("TRCK")
    tags.delall("APIC")

    tags.add(TIT2(encoding=3, text=title))
    tags.add(TPE1(encoding=3, text=artist))
    tags.add(TPE2(encoding=3, text=album_artist))
    tags.add(TALB(encoding=3, text=album))
    if year:
        tags.add(TDRC(encoding=3, text=year))
    if track_number:
        tags.add(TRCK(encoding=3, text=track_number))
    if cover_bytes:
        tags.add(
            APIC(
                encoding=3,
                mime="image/jpeg",
                type=3,
                desc="Cover",
                data=cover_bytes,
            )
        )
    tags.save(src_mp3, v2_version=3)

    safe_artist = sanitize_path_part(album_artist or artist, "Unknown Artist")
    safe_album = sanitize_path_part(album, "Singles")
    safe_title = sanitize_path_part(title, "Unknown Title")

    target_dir = os.path.join(library_dir, safe_artist, safe_album)
    os.makedirs(target_dir, exist_ok=True)
    target_path = os.path.join(target_dir, f"{safe_title}.mp3")

    shutil.move(src_mp3, target_path)
    rel_path = os.path.relpath(target_path, library_dir).replace("\\", "/")
    return {
        "saved_path": target_path,
        "relative_path": rel_path,
        "has_cover": bool(cover_bytes),
    }
