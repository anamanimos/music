const NOISE_REGEX =
  /\s*[\(\[](?:official\s*(?:music\s*)?(?:video|audio|lyric(?:s)?(?:\s*video)?|visualizer|mv|live|performance)|lyric(?:s)?(?:\s*video)?|audio(?:\s*only)?|music\s*video|hd|4k|hq|remastered(?:\s*\d{4})?|full\s*(?:album|version|song)|video\s*(?:klip|clip|lirik)|lirik(?:\s*lagu)?)[\)\]]/gi

export function normalizeText(str) {
  return (str || '')
    .toLowerCase()
    .replace(NOISE_REGEX, ' ')
    .replace(/[\(\)\[\]'"`.,!?/\\|_:;~*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function extractArtistTitle(rawTitle, channelTitle) {
  const cleaned = (rawTitle || '').replace(NOISE_REGEX, '').trim()
  const parts = cleaned.split(/\s+[-–—]\s+/)
  if (parts.length >= 2 && parts[0].trim() && parts[1].trim()) {
    return {
      artist: normalizeText(parts[0]),
      title: normalizeText(parts.slice(1).join(' ')),
      full: normalizeText(cleaned),
    }
  }
  const cleanChannel = (channelTitle || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/(Official|VEVO)$/i, '')
    .trim()
  return {
    artist: normalizeText(cleanChannel),
    title: normalizeText(cleaned),
    full: normalizeText(cleaned),
  }
}

export function findLocalSongMatch(ytItem, localSongs) {
  if (!ytItem || !localSongs?.length) return null
  const parsed = extractArtistTitle(ytItem.title, ytItem.channelTitle)
  if (!parsed.full && !parsed.title) return null

  for (const song of localSongs) {
    const sTitle = normalizeText(song.title)
    const sArtist = normalizeText(song.artist || song.albumArtist)
    if (!sTitle) continue

    if (sTitle === parsed.title) {
      if (
        !parsed.artist ||
        !sArtist ||
        sArtist.includes(parsed.artist) ||
        parsed.artist.includes(sArtist)
      ) {
        return song
      }
    }

    if (
      sTitle.length >= 3 &&
      sArtist.length >= 2 &&
      parsed.full.includes(sTitle) &&
      parsed.full.includes(sArtist)
    ) {
      return song
    }

    if (sTitle.length >= 5 && parsed.full === sTitle) {
      return song
    }
  }

  return null
}
