import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import {
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Slide,
  Slider,
  makeStyles,
  withStyles,
} from '@material-ui/core'
import KeyboardArrowDownIcon from '@material-ui/icons/KeyboardArrowDown'
import MoreHorizIcon from '@material-ui/icons/MoreHoriz'
import AddCircleOutlineIcon from '@material-ui/icons/AddCircleOutline'
import ShuffleIcon from '@material-ui/icons/Shuffle'
import SkipPreviousIcon from '@material-ui/icons/SkipPrevious'
import SkipNextIcon from '@material-ui/icons/SkipNext'
import PlayArrowIcon from '@material-ui/icons/PlayArrow'
import PauseIcon from '@material-ui/icons/Pause'
import RepeatIcon from '@material-ui/icons/Repeat'
import RepeatOneIcon from '@material-ui/icons/RepeatOne'
import ShareIcon from '@material-ui/icons/Share'
import QueueMusicIcon from '@material-ui/icons/QueueMusic'
import MusicNoteIcon from '@material-ui/icons/MusicNote'
import PlaylistAddIcon from '@material-ui/icons/PlaylistAdd'
import PlaylistPlayIcon from '@material-ui/icons/PlaylistPlay'
import AlbumIcon from '@material-ui/icons/Album'
import PersonIcon from '@material-ui/icons/Person'
import InfoOutlinedIcon from '@material-ui/icons/InfoOutlined'
import SubjectIcon from '@material-ui/icons/Subject'
import {
  openAddToPlaylist,
  openExtendedInfoDialog,
  openShareMenu,
  playNext,
  playTracks,
  setPlayMode,
} from '../actions'
import { LoveButton } from '../common'
import DeviceConnectMenu from '../connect/DeviceConnectMenu'
import connectClient from '../connect/connectClient'
import { isRemoteModeSelector } from '../connect/connectReducer'
import subsonic from '../subsonic'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'
import { formatDuration } from '../utils'

const OPEN_EVENT = 'navidrome:open-now-playing'
const CLOSE_EVENT = 'navidrome:close-now-playing'
const DEFAULT_ACCENT = { r: 98, g: 40, b: 14 }

export const openNowPlayingDetail = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_EVENT))
  }
}

export const closeNowPlayingDetail = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CLOSE_EVENT))
  }
}

const SpotifySlider = withStyles({
  root: {
    color: '#FFFFFF',
    height: 4,
    padding: '12px 0',
    '&:hover $thumb, &:active $thumb': {
      width: 14,
      height: 14,
      marginTop: -5,
      marginLeft: -7,
      boxShadow: '0 0 0 6px rgba(255, 102, 0, 0.24)',
    },
  },
  thumb: {
    height: 11,
    width: 11,
    backgroundColor: '#FFFFFF',
    marginTop: -3.5,
    marginLeft: -5.5,
    transition: 'width 0.12s ease, height 0.12s ease, box-shadow 0.15s ease',
  },
  track: {
    height: 4,
    borderRadius: 9999,
  },
  rail: {
    height: 4,
    borderRadius: 9999,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    opacity: 1,
  },
})(Slider)

const useStyles = makeStyles((theme) => ({
  root: {
    position: 'fixed',
    inset: 0,
    zIndex: 1250,
    display: 'flex',
    flexDirection: 'column',
    color: STUDIO_TOKENS.onSurface,
    overflowY: 'auto',
    overflowX: 'hidden',
    WebkitOverflowScrolling: 'touch',
    transition: 'background 0.55s ease',
    paddingTop: 'calc(10px + env(safe-area-inset-top, 0px))',
    paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))',
  },
  container: {
    width: '100%',
    maxWidth: 460,
    margin: '0 auto',
    padding: '0 22px',
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    boxSizing: 'border-box',
    [theme.breakpoints.up('md')]: {
      maxWidth: 1020,
      padding: '10px 36px 24px',
    },
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    height: 48,
    flexShrink: 0,
    marginBottom: 8,
  },
  headerIconBtn: {
    color: '#FFFFFF',
    padding: 8,
    '&:hover': {
      backgroundColor: 'rgba(255, 255, 255, 0.1)',
    },
  },
  contextCenter: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textDecoration: 'none',
    color: '#FFFFFF',
  },
  contextEyebrow: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 10,
    fontWeight: 600,
    letterSpacing: '0.09em',
    textTransform: 'uppercase',
    color: 'rgba(255, 255, 255, 0.64)',
    lineHeight: 1.2,
  },
  contextTitle: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 13,
    fontWeight: 700,
    color: '#FFFFFF',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: '100%',
    lineHeight: 1.35,
  },
  stage: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    [theme.breakpoints.up('md')]: {
      display: 'grid',
      gridTemplateColumns: 'minmax(340px, 420px) 1fr',
      gap: 44,
      alignItems: 'center',
      paddingTop: 12,
    },
  },
  playerColumn: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  artworkWrap: {
    width: '100%',
    maxWidth: 376,
    margin: '6px auto 18px',
    aspectRatio: '1 / 1',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    boxShadow: '0 20px 54px rgba(0, 0, 0, 0.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
    touchAction: 'pan-y',
    userSelect: 'none',
    [theme.breakpoints.down('xs')]: {
      maxWidth: 'calc(100vw - 48px)',
    },
  },
  artworkPaused: {
    transform: 'scale(0.95)',
  },
  artworkImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
    pointerEvents: 'none',
  },
  liveLyricBanner: {
    minHeight: 24,
    marginBottom: 14,
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 17,
    fontWeight: 700,
    lineHeight: 1.32,
    color: '#FFFFFF',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    letterSpacing: '-0.01em',
  },
  metaRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 6,
  },
  metaText: {
    minWidth: 0,
    flex: 1,
  },
  songTitle: {
    margin: 0,
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 22,
    fontWeight: 800,
    letterSpacing: '-0.02em',
    lineHeight: 1.24,
    color: '#FFFFFF',
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
  },
  artistLink: {
    display: 'inline-block',
    marginTop: 4,
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 15,
    fontWeight: 500,
    color: 'rgba(255, 255, 255, 0.76)',
    textDecoration: 'none',
    maxWidth: '100%',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    '&:hover': {
      color: '#FFFFFF',
      textDecoration: 'underline',
    },
  },
  quickActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
    '& button': {
      color: 'rgba(255, 255, 255, 0.85)',
    },
    '& svg': {
      fontSize: 26,
    },
  },
  seekSection: {
    marginTop: 4,
  },
  timeRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -6,
  },
  timeText: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontVariantNumeric: 'tabular-nums',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.68)',
    cursor: 'pointer',
    userSelect: 'none',
    background: 'none',
    border: 'none',
    padding: '2px 0',
  },
  controlsRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    margin: '14px 0 18px',
  },
  controlSideBtn: {
    position: 'relative',
    color: 'rgba(255, 255, 255, 0.82)',
    padding: 8,
    '&:hover': {
      color: '#FFFFFF',
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
  },
  controlActive: {
    color: `${STUDIO_TOKENS.primary} !important`,
  },
  activeDot: {
    position: 'absolute',
    bottom: 2,
    left: '50%',
    transform: 'translateX(-50%)',
    width: 4,
    height: 4,
    borderRadius: '50%',
    backgroundColor: STUDIO_TOKENS.primary,
  },
  stepBtn: {
    color: '#FFFFFF',
    padding: 8,
    '& svg': {
      fontSize: 36,
    },
  },
  playPauseBtn: {
    width: 66,
    height: 66,
    borderRadius: '50%',
    border: 'none',
    backgroundColor: '#FFFFFF',
    color: '#0A0A0A',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.36)',
    transition: 'transform 0.14s ease, background-color 0.14s ease',
    '&:active': {
      transform: 'scale(0.93)',
    },
    '& svg': {
      fontSize: 36,
    },
  },
  utilityRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  deviceCluster: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  deviceText: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    color: 'rgba(255, 255, 255, 0.78)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: 185,
  },
  utilityRight: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
  },
  utilityIconBtn: {
    color: 'rgba(255, 255, 255, 0.8)',
    padding: 8,
    '&:hover': {
      color: '#FFFFFF',
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
  },
  bottomCard: {
    borderRadius: 16,
    border: '1px solid rgba(255, 255, 255, 0.12)',
    backdropFilter: 'blur(16px)',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    marginBottom: 12,
    [theme.breakpoints.up('md')]: {
      height: 'min(580px, calc(100vh - 140px))',
      marginBottom: 0,
    },
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '12px 16px',
    borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
  },
  tabGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  tabPill: {
    border: 'none',
    borderRadius: 9999,
    padding: '6px 14px',
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'background-color 0.15s ease, color 0.15s ease',
  },
  tabPillActive: {
    backgroundColor: '#FFFFFF',
    color: '#0A0A0A',
  },
  tabPillIdle: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    color: 'rgba(255, 255, 255, 0.85)',
  },
  syncedBadge: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    color: STUDIO_TOKENS.primary,
    fontWeight: 700,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
  },
  cardBody: {
    padding: '14px 16px 18px',
    maxHeight: 280,
    overflowY: 'auto',
    WebkitOverflowScrolling: 'touch',
    [theme.breakpoints.up('md')]: {
      maxHeight: 'none',
      flex: 1,
    },
  },
  lyricLine: {
    padding: '6px 0',
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 17,
    fontWeight: 700,
    lineHeight: 1.45,
    color: 'rgba(255, 255, 255, 0.45)',
    transition: 'color 0.2s ease, opacity 0.2s ease',
  },
  lyricLineSyncedClickable: {
    cursor: 'pointer',
    '&:hover': {
      color: 'rgba(255, 255, 255, 0.85)',
    },
  },
  lyricLineActive: {
    color: '#FFFFFF',
    fontSize: 19,
  },
  queueRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '7px 6px',
    borderRadius: 8,
    cursor: 'pointer',
    transition: 'background-color 0.15s ease',
    '&:hover': {
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
  },
  queueThumb: {
    width: 42,
    height: 42,
    borderRadius: 6,
    objectFit: 'cover',
    flexShrink: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  queueMeta: {
    flex: 1,
    minWidth: 0,
  },
  queueTitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    color: '#FFFFFF',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  queueSub: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.65)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  queueDuration: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontVariantNumeric: 'tabular-nums',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.6)',
    flexShrink: 0,
  },
  emptyState: {
    padding: '24px 8px',
    textAlign: 'center',
    color: 'rgba(255, 255, 255, 0.68)',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    lineHeight: 1.5,
  },
  menuPaper: {
    backgroundColor: '#1A1A1A',
    color: '#FFFFFF',
    border: '1px solid #2A2A2A',
    borderRadius: 12,
    minWidth: 210,
  },
}))

const parseLrcLines = (text) => {
  const lines = []
  const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)/
  text.split(/\r?\n/).forEach((raw) => {
    const match = raw.match(regex)
    if (match) {
      const min = parseInt(match[1], 10)
      const sec = parseInt(match[2], 10)
      const frac = match[3]
        ? parseInt(match[3].padEnd(3, '0').slice(0, 3), 10) / 1000
        : 0
      lines.push({
        timeSec: min * 60 + sec + frac,
        text: match[4] || '',
      })
    } else if (raw.trim()) {
      lines.push({ timeSec: null, text: raw.trim() })
    }
  })
  return {
    synced: lines.some((l) => l.timeSec !== null),
    lines: lines.filter((l) => l.text !== ''),
  }
}

const parseLyricsData = (song, audioInfo) => {
  const rawLyrics = song?.lyrics
  if (rawLyrics) {
    try {
      const parsed = JSON.parse(rawLyrics)
      if (Array.isArray(parsed) && parsed.length > 0) {
        const entry = parsed.find((p) => p.synced) || parsed[0]
        const lines = (entry?.line || [])
          .filter((l) => l && typeof l.value === 'string' && l.value.trim())
          .map((l) => ({
            timeSec:
              entry.synced && Number.isFinite(l.start) ? l.start / 1000 : null,
            text: l.value.trim(),
          }))
        if (lines.length > 0) {
          return { synced: Boolean(entry.synced), lines }
        }
      }
    } catch {
      return parseLrcLines(rawLyrics)
    }
  }

  if (audioInfo?.lyric) {
    return parseLrcLines(audioInfo.lyric)
  }

  return { synced: false, lines: [] }
}

const useArtworkAccent = (coverUrl, active) => {
  const [accent, setAccent] = useState(DEFAULT_ACCENT)

  useEffect(() => {
    if (!active || !coverUrl) {
      setAccent(DEFAULT_ACCENT)
      return undefined
    }

    let cancelled = false
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      if (cancelled) return
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 24
        canvas.height = 24
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0, 24, 24)
        const { data } = ctx.getImageData(0, 0, 24, 24)

        let sumR = 0
        let sumG = 0
        let sumB = 0
        let totalWeight = 0

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          const a = data[i + 3]
          if (a < 128) continue
          const max = Math.max(r, g, b)
          const min = Math.min(r, g, b)
          const brightness = (r + g + b) / 3
          if (brightness < 20 || brightness > 235) continue
          const saturation = max > 0 ? (max - min) / max : 0
          const weight = 0.25 + saturation * 2.2
          sumR += r * weight
          sumG += g * weight
          sumB += b * weight
          totalWeight += weight
        }

        if (totalWeight <= 0) {
          setAccent(DEFAULT_ACCENT)
          return
        }

        let r = Math.round(sumR / totalWeight)
        let g = Math.round(sumG / totalWeight)
        let b = Math.round(sumB / totalWeight)
        // Clamp brightness so white typography stays legible
        const lum = 0.299 * r + 0.587 * g + 0.114 * b
        if (lum > 142) {
          const factor = 142 / lum
          r = Math.round(r * factor)
          g = Math.round(g * factor)
          b = Math.round(b * factor)
        } else if (lum < 42) {
          const boost = 42 / Math.max(1, lum)
          r = Math.min(130, Math.round(r * boost))
          g = Math.min(130, Math.round(g * boost))
          b = Math.min(130, Math.round(b * boost))
        }
        setAccent({ r, g, b })
      } catch {
        setAccent(DEFAULT_ACCENT)
      }
    }
    img.onerror = () => {
      if (!cancelled) setAccent(DEFAULT_ACCENT)
    }
    img.src = coverUrl

    return () => {
      cancelled = true
    }
  }, [coverUrl, active])

  return accent
}

const getLocalAudioEl = () =>
  document.querySelector(
    'audio.music-player-audio, .react-jinke-music-player-audio, .react-jinke-music-player audio',
  )

const NowPlayingDetail = () => {
  const classes = useStyles()
  const dispatch = useDispatch()
  const [open, setOpen] = useState(false)
  const [showRemaining, setShowRemaining] = useState(true)
  const [cardTab, setCardTab] = useState('lyrics')
  const [menuAnchor, setMenuAnchor] = useState(null)
  const [localTime, setLocalTime] = useState(0)
  const [localDuration, setLocalDuration] = useState(0)
  const [localPlaying, setLocalPlaying] = useState(false)
  const [remoteTime, setRemoteTime] = useState(0)
  const [scrubValue, setScrubValue] = useState(null)

  const rootRef = useRef(null)
  const cardRef = useRef(null)
  const activeLyricRef = useRef(null)
  const touchSwipeRef = useRef({ startX: 0, startY: 0, mode: null })
  const navigatingRef = useRef(false)

  const playerState = useSelector((state) => state.player || {})
  const connectState = useSelector((state) => state.connect || {})
  const isRemoteMode = isRemoteModeSelector(connectState)
  const remotePlayback = connectState.playback || {}
  const activeDevice = (connectState.devices || []).find(
    (d) => d.id === connectState.activeDeviceId,
  )

  const queue = useMemo(() => {
    const raw = isRemoteMode
      ? remotePlayback.queue || []
      : playerState.queue || []
    return raw.map((item) => {
      if (!isRemoteMode) return item
      const song = item.song || item
      return {
        ...item,
        cover: item.isRadio
          ? item.cover
          : item.trackId
            ? subsonic.getCoverArtUrl(
                {
                  id: item.trackId,
                  updatedAt: song?.updatedAt,
                  album: song?.album,
                },
                300,
              )
            : '',
      }
    })
  }, [isRemoteMode, remotePlayback.queue, playerState.queue])

  const currentIndex = useMemo(() => {
    if (isRemoteMode) {
      return Math.max(
        0,
        Math.min(Math.max(0, queue.length - 1), remotePlayback.playIndex || 0),
      )
    }
    const cur = playerState.current
    if (cur?.uuid) {
      const idx = queue.findIndex((q) => q.uuid === cur.uuid)
      if (idx >= 0) return idx
    }
    if (cur?.trackId) {
      const idx = queue.findIndex((q) => q.trackId === cur.trackId)
      if (idx >= 0) return idx
    }
    return Math.max(0, playerState.playIndex ?? playerState.savedPlayIndex ?? 0)
  }, [
    isRemoteMode,
    queue,
    remotePlayback.playIndex,
    playerState.current,
    playerState.playIndex,
    playerState.savedPlayIndex,
  ])

  const currentItem = isRemoteMode
    ? queue[currentIndex] || {}
    : playerState.current?.song || playerState.current?.isRadio
      ? playerState.current
      : queue[currentIndex] || {}

  const currentSong = isRemoteMode
    ? currentItem?.song || currentItem
    : currentItem?.song || (currentItem?.title ? currentItem : null)

  const isRadio = Boolean(currentItem?.isRadio || currentSong?.isRadio)
  const trackId =
    currentItem?.trackId || currentSong?.mediaFileId || currentSong?.id || ''

  const title =
    currentSong?.title ||
    currentSong?.name ||
    currentItem?.name ||
    'Not Playing'
  const artistName =
    currentSong?.artist ||
    currentItem?.singer ||
    (isRadio ? 'Internet Radio' : '')
  const albumName = currentSong?.album || ''
  const albumId = currentSong?.albumId || ''
  const artistId = currentSong?.artistId || currentSong?.albumArtistId || ''

  const coverUrl = useMemo(() => {
    if (isRadio) return currentItem?.cover || currentSong?.cover || ''
    if (!trackId) return currentItem?.cover || ''
    return subsonic.getCoverArtUrl(
      {
        id: trackId,
        updatedAt: currentSong?.updatedAt,
        album: currentSong?.album,
      },
      600,
    )
  }, [isRadio, currentItem, currentSong, trackId])

  const songRecord = useMemo(
    () =>
      currentSong && trackId
        ? {
            ...currentSong,
            id: trackId,
          }
        : null,
    [currentSong, trackId],
  )

  const playMode = isRemoteMode
    ? remotePlayback.mode || 'order'
    : playerState.mode || 'order'

  const lyricsData = useMemo(
    () => parseLyricsData(currentSong, currentItem),
    [currentSong, currentItem],
  )

  // Default card tab cleanly based on whether lyrics exist for this track
  useEffect(() => {
    if (!open) return
    setCardTab(lyricsData.lines.length > 0 ? 'lyrics' : 'queue')
  }, [trackId, open, lyricsData.lines.length])

  // Open / close event listeners & back navigation support
  useEffect(() => {
    const onOpen = () => {
      navigatingRef.current = false
      setOpen(true)
      try {
        if (!window.history.state?.npd) {
          window.history.pushState({ npd: true }, '', window.location.href)
        }
      } catch {
        // Ignore history restrictions
      }
    }
    const onClose = () => setOpen(false)
    const onPopState = () => {
      setOpen(false)
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }

    window.addEventListener(OPEN_EVENT, onOpen)
    window.addEventListener(CLOSE_EVENT, onClose)
    window.addEventListener('popstate', onPopState)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener(OPEN_EVENT, onOpen)
      window.removeEventListener(CLOSE_EVENT, onClose)
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const handleDismiss = useCallback(() => {
    setMenuAnchor(null)
    setOpen(false)
    if (!navigatingRef.current && window.history.state?.npd) {
      try {
        window.history.back()
      } catch {
        // Ignore
      }
    }
  }, [])

  const handleCloseForLink = useCallback(() => {
    navigatingRef.current = true
    setMenuAnchor(null)
    setOpen(false)
  }, [])

  // Sync local <audio> time & state while open
  useEffect(() => {
    if (!open || isRemoteMode) return undefined

    let attachedEl = null
    const syncFromAudio = () => {
      const el = getLocalAudioEl()
      if (!el) return
      setLocalTime(Number.isFinite(el.currentTime) ? el.currentTime : 0)
      setLocalDuration(
        Number.isFinite(el.duration) && el.duration > 0
          ? el.duration
          : currentSong?.duration || currentItem?.duration || 0,
      )
      setLocalPlaying(!el.paused)
    }

    const bind = () => {
      const el = getLocalAudioEl()
      if (!el || el === attachedEl) return
      if (attachedEl) {
        attachedEl.removeEventListener('timeupdate', syncFromAudio)
        attachedEl.removeEventListener('play', syncFromAudio)
        attachedEl.removeEventListener('playing', syncFromAudio)
        attachedEl.removeEventListener('pause', syncFromAudio)
        attachedEl.removeEventListener('ended', syncFromAudio)
        attachedEl.removeEventListener('seeked', syncFromAudio)
        attachedEl.removeEventListener('loadedmetadata', syncFromAudio)
        attachedEl.removeEventListener('durationchange', syncFromAudio)
      }
      attachedEl = el
      el.addEventListener('timeupdate', syncFromAudio)
      el.addEventListener('play', syncFromAudio)
      el.addEventListener('playing', syncFromAudio)
      el.addEventListener('pause', syncFromAudio)
      el.addEventListener('ended', syncFromAudio)
      el.addEventListener('seeked', syncFromAudio)
      el.addEventListener('loadedmetadata', syncFromAudio)
      el.addEventListener('durationchange', syncFromAudio)
      syncFromAudio()
    }

    bind()
    const poller = setInterval(() => {
      bind()
      syncFromAudio()
    }, 400)

    return () => {
      clearInterval(poller)
      if (attachedEl) {
        attachedEl.removeEventListener('timeupdate', syncFromAudio)
        attachedEl.removeEventListener('play', syncFromAudio)
        attachedEl.removeEventListener('playing', syncFromAudio)
        attachedEl.removeEventListener('pause', syncFromAudio)
        attachedEl.removeEventListener('ended', syncFromAudio)
        attachedEl.removeEventListener('seeked', syncFromAudio)
        attachedEl.removeEventListener('loadedmetadata', syncFromAudio)
        attachedEl.removeEventListener('durationchange', syncFromAudio)
      }
    }
  }, [open, isRemoteMode, currentSong?.duration, currentItem?.duration])

  // Sync remote playback interpolated timer
  const remoteDur =
    remotePlayback.duration ||
    currentSong?.duration ||
    currentItem?.duration ||
    0

  useEffect(() => {
    if (!open || !isRemoteMode) return undefined

    const computePos = () => {
      const basePos = remotePlayback.position || 0
      if (!remotePlayback.playing || !remotePlayback.updatedAt) {
        return Math.min(remoteDur || basePos, Math.max(0, basePos))
      }
      const elapsed = Math.max(0, (Date.now() - remotePlayback.updatedAt) / 1000)
      return Math.min(
        remoteDur || basePos + elapsed,
        Math.max(0, basePos + elapsed),
      )
    }

    setRemoteTime(computePos())
    if (!remotePlayback.playing) return undefined

    const timer = setInterval(() => setRemoteTime(computePos()), 400)
    return () => clearInterval(timer)
  }, [
    open,
    isRemoteMode,
    remotePlayback.position,
    remotePlayback.playing,
    remotePlayback.updatedAt,
    remoteDur,
  ])

  const isPlaying = isRemoteMode ? Boolean(remotePlayback.playing) : localPlaying
  const duration = isRemoteMode
    ? remoteDur
    : localDuration || currentSong?.duration || currentItem?.duration || 0
  const currentTime = isRemoteMode ? remoteTime : localTime
  const displayTime = scrubValue !== null ? scrubValue : currentTime

  const activeLyricIndex = useMemo(() => {
    if (!lyricsData.synced || lyricsData.lines.length === 0) return -1
    let idx = -1
    for (let i = 0; i < lyricsData.lines.length; i++) {
      const t = lyricsData.lines[i].timeSec
      if (t !== null && t <= displayTime + 0.25) {
        idx = i
      } else if (t !== null && t > displayTime + 0.25) {
        break
      }
    }
    return idx
  }, [lyricsData, displayTime])

  useEffect(() => {
    if (!open || cardTab !== 'lyrics' || !activeLyricRef.current) return
    activeLyricRef.current.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
  }, [open, cardTab, activeLyricIndex])

  const accent = useArtworkAccent(coverUrl, open)
  const backgroundGradient = useMemo(() => {
    const { r, g, b } = accent
    const midR = Math.round(r * 0.56)
    const midG = Math.round(g * 0.56)
    const midB = Math.round(b * 0.56)
    return `linear-gradient(180deg, rgba(${r}, ${g}, ${b}, 0.94) 0%, rgba(${midR}, ${midG}, ${midB}, 0.97) 44%, #111113 84%, #0A0A0A 100%)`
  }, [accent])

  const cardSurface = useMemo(() => {
    const { r, g, b } = accent
    return `rgba(${Math.max(24, Math.round(r * 0.65))}, ${Math.max(24, Math.round(g * 0.65))}, ${Math.max(24, Math.round(b * 0.65))}, 0.48)`
  }, [accent])

  const handleTogglePlay = useCallback(() => {
    if (isRemoteMode) {
      connectClient.sendCommand('toggle_play')
      return
    }
    const playBtn = document.querySelector(
      '.react-jinke-music-player-main .play-btn',
    )
    if (playBtn) {
      playBtn.click()
      return
    }
    const el = getLocalAudioEl()
    if (el) {
      if (el.paused) el.play().catch(() => {})
      else el.pause()
    }
  }, [isRemoteMode])

  const handlePrev = useCallback(() => {
    if (isRemoteMode) {
      connectClient.sendCommand('prev')
      return
    }
    const btn = document.querySelector(
      '.react-jinke-music-player-main .prev-audio',
    )
    if (btn) btn.click()
  }, [isRemoteMode])

  const handleNext = useCallback(() => {
    if (isRemoteMode) {
      connectClient.sendCommand('next')
      return
    }
    const btn = document.querySelector(
      '.react-jinke-music-player-main .next-audio',
    )
    if (btn) btn.click()
  }, [isRemoteMode])

  const handleSeekCommit = useCallback(
    (_, val) => {
      const target = Math.max(0, Math.min(duration || val, Number(val) || 0))
      setScrubValue(null)
      if (isRemoteMode) {
        setRemoteTime(target)
        connectClient.sendCommand('seek', { position: target })
        return
      }
      const el = getLocalAudioEl()
      if (el) {
        el.currentTime = target
        setLocalTime(target)
      }
    },
    [duration, isRemoteMode],
  )

  const handleToggleShuffle = useCallback(() => {
    const nextMode = playMode === 'shufflePlay' ? 'order' : 'shufflePlay'
    if (isRemoteMode) {
      connectClient.sendCommand('set_mode', { mode: nextMode })
    } else {
      dispatch(setPlayMode(nextMode))
    }
  }, [playMode, isRemoteMode, dispatch])

  const handleCycleRepeat = useCallback(() => {
    const nextMode =
      playMode === 'orderLoop'
        ? 'singleLoop'
        : playMode === 'singleLoop'
          ? 'order'
          : 'orderLoop'
    if (isRemoteMode) {
      connectClient.sendCommand('set_mode', { mode: nextMode })
    } else {
      dispatch(setPlayMode(nextMode))
    }
  }, [playMode, isRemoteMode, dispatch])

  const handlePlayQueueIndex = useCallback(
    (item, index) => {
      if (isRemoteMode) {
        connectClient.sendCommand('play_index', { index })
        return
      }
      const songs = queue.filter((q) => q.song && !q.isRadio).map((q) => q.song)
      if (!songs.length || !item?.song) return
      const data = {}
      const ids = []
      songs.forEach((s) => {
        const key = s.mediaFileId || s.id
        data[key] = s
        ids.push(key)
      })
      const targetKey = item.song.mediaFileId || item.song.id
      dispatch(playTracks(data, ids, targetKey))
    },
    [isRemoteMode, queue, dispatch],
  )

  const handleRootTouchStart = (e) => {
    const t = e.touches?.[0]
    if (!t) return
    touchSwipeRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      mode: rootRef.current && rootRef.current.scrollTop <= 4 ? 'down' : null,
    }
  }

  const handleRootTouchEnd = (e) => {
    const t = e.changedTouches?.[0]
    const state = touchSwipeRef.current
    if (!t || state.mode !== 'down') return
    const dy = t.clientY - state.startY
    const dx = Math.abs(t.clientX - state.startX)
    if (dy > 90 && dy > dx * 1.4) {
      handleDismiss()
    }
  }

  const handleArtworkTouchStart = (e) => {
    const t = e.touches?.[0]
    if (!t) return
    touchSwipeRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      mode: 'artwork',
    }
  }

  const handleArtworkTouchEnd = (e) => {
    const t = e.changedTouches?.[0]
    const state = touchSwipeRef.current
    if (!t || state.mode !== 'artwork') return
    const dx = t.clientX - state.startX
    const dy = t.clientY - state.startY
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      e.stopPropagation()
      if (dx < 0) handleNext()
      else handlePrev()
    } else if (dy > 90 && dy > Math.abs(dx) * 1.4) {
      e.stopPropagation()
      handleDismiss()
    }
  }

  const upNextItems = useMemo(() => {
    if (!queue.length) return []
    return queue
      .map((item, idx) => ({ item, idx }))
      .filter(({ idx }) => idx > currentIndex)
      .slice(0, 25)
  }, [queue, currentIndex])

  const activeLyricText =
    activeLyricIndex >= 0 ? lyricsData.lines[activeLyricIndex]?.text : ''

  return (
    <Slide direction="up" in={open} mountOnEnter unmountOnExit timeout={260}>
      <div
        ref={rootRef}
        className={classes.root}
        style={{ background: backgroundGradient }}
        role="dialog"
        aria-modal="true"
        aria-label="Now Playing"
        onTouchStart={handleRootTouchStart}
        onTouchEnd={handleRootTouchEnd}
      >
        <div className={classes.container}>
          {/* Header Row */}
          <div className={classes.header}>
            <IconButton
              aria-label="Minimize Now Playing"
              className={classes.headerIconBtn}
              onClick={handleDismiss}
            >
              <KeyboardArrowDownIcon fontSize="large" />
            </IconButton>

            {albumId ? (
              <Link
                to={`/album/${albumId}/show`}
                className={classes.contextCenter}
                onClick={handleCloseForLink}
              >
                <span className={classes.contextEyebrow}>Playing from album</span>
                <span className={classes.contextTitle}>{albumName || title}</span>
              </Link>
            ) : (
              <div className={classes.contextCenter}>
                <span className={classes.contextEyebrow}>
                  {isRadio ? 'Live Radio' : 'Now Playing'}
                </span>
                <span className={classes.contextTitle}>
                  {albumName || artistName || title}
                </span>
              </div>
            )}

            <IconButton
              aria-label="Track options"
              className={classes.headerIconBtn}
              onClick={(e) => setMenuAnchor(e.currentTarget)}
            >
              <MoreHorizIcon />
            </IconButton>
          </div>

          <div className={classes.stage}>
            {/* Left / Top Player Column */}
            <div className={classes.playerColumn}>
              {/* Artwork */}
              <div
                className={`${classes.artworkWrap} ${!isPlaying ? classes.artworkPaused : ''}`}
                onTouchStart={handleArtworkTouchStart}
                onTouchEnd={handleArtworkTouchEnd}
              >
                {coverUrl ? (
                  <img
                    src={coverUrl}
                    alt={title}
                    className={classes.artworkImg}
                  />
                ) : (
                  <MusicNoteIcon
                    style={{ fontSize: 96, color: 'rgba(255,255,255,0.28)' }}
                  />
                )}
              </div>

              {/* Live single-line synced lyric snippet */}
              {lyricsData.synced && (
                <div className={classes.liveLyricBanner}>
                  {activeLyricText || ''}
                </div>
              )}

              {/* Title + Artist + Favorite + Add to Playlist */}
              <div className={classes.metaRow}>
                <div className={classes.metaText}>
                  <h2 className={classes.songTitle}>{title}</h2>
                  {artistName &&
                    (artistId ? (
                      <Link
                        to={`/artist/${artistId}/show`}
                        className={classes.artistLink}
                        onClick={handleCloseForLink}
                      >
                        {artistName}
                      </Link>
                    ) : (
                      <span className={classes.artistLink}>{artistName}</span>
                    ))}
                </div>

                {!isRadio && songRecord && (
                  <div className={classes.quickActions}>
                    <LoveButton resource="song" record={songRecord} size="default" />
                    <IconButton
                      aria-label="Add to Playlist"
                      onClick={() =>
                        dispatch(openAddToPlaylist({ selectedIds: [trackId] }))
                      }
                    >
                      <AddCircleOutlineIcon />
                    </IconButton>
                  </div>
                )}
              </div>

              {/* Interactive Seek Bar */}
              <div className={classes.seekSection}>
                <SpotifySlider
                  value={Math.min(duration || 1, Math.max(0, displayTime))}
                  min={0}
                  max={Math.max(1, duration)}
                  step={0.5}
                  disabled={isRadio || duration <= 0}
                  aria-label="Playback progress"
                  onChange={(_, val) => setScrubValue(val)}
                  onChangeCommitted={handleSeekCommit}
                />
                <div className={classes.timeRow}>
                  <span className={classes.timeText}>
                    {formatDuration(displayTime)}
                  </span>
                  <button
                    type="button"
                    className={classes.timeText}
                    onClick={() => setShowRemaining((v) => !v)}
                    title="Toggle remaining / total duration"
                  >
                    {isRadio
                      ? 'LIVE'
                      : showRemaining && duration > 0
                        ? `-${formatDuration(Math.max(0, duration - displayTime))}`
                        : formatDuration(duration)}
                  </button>
                </div>
              </div>

              {/* 5-Button Transport Controls */}
              <div className={classes.controlsRow}>
                <IconButton
                  aria-label="Toggle shuffle"
                  onClick={handleToggleShuffle}
                  className={`${classes.controlSideBtn} ${
                    playMode === 'shufflePlay' ? classes.controlActive : ''
                  }`}
                >
                  <ShuffleIcon />
                  {playMode === 'shufflePlay' && (
                    <span className={classes.activeDot} />
                  )}
                </IconButton>

                <IconButton
                  aria-label="Previous track"
                  onClick={handlePrev}
                  className={classes.stepBtn}
                >
                  <SkipPreviousIcon />
                </IconButton>

                <button
                  type="button"
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  onClick={handleTogglePlay}
                  className={classes.playPauseBtn}
                >
                  {isPlaying ? <PauseIcon /> : <PlayArrowIcon />}
                </button>

                <IconButton
                  aria-label="Next track"
                  onClick={handleNext}
                  className={classes.stepBtn}
                >
                  <SkipNextIcon />
                </IconButton>

                <IconButton
                  aria-label="Cycle repeat mode"
                  onClick={handleCycleRepeat}
                  className={`${classes.controlSideBtn} ${
                    playMode === 'orderLoop' || playMode === 'singleLoop'
                      ? classes.controlActive
                      : ''
                  }`}
                >
                  {playMode === 'singleLoop' ? (
                    <RepeatOneIcon />
                  ) : (
                    <RepeatIcon />
                  )}
                  {(playMode === 'orderLoop' || playMode === 'singleLoop') && (
                    <span className={classes.activeDot} />
                  )}
                </IconButton>
              </div>

              {/* Bottom Utility Bar: Connect Device, Share, Queue */}
              <div className={classes.utilityRow}>
                <div className={classes.deviceCluster}>
                  <DeviceConnectMenu
                    anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
                  />
                  <span className={classes.deviceText}>
                    {isRemoteMode && activeDevice
                      ? activeDevice.name
                      : 'This device'}
                  </span>
                </div>

                <div className={classes.utilityRight}>
                  {!isRadio && trackId && (
                    <IconButton
                      aria-label="Share track"
                      className={classes.utilityIconBtn}
                      onClick={() =>
                        dispatch(openShareMenu([trackId], 'song', title))
                      }
                    >
                      <ShareIcon fontSize="small" />
                    </IconButton>
                  )}
                  <IconButton
                    aria-label="Open queue"
                    className={classes.utilityIconBtn}
                    onClick={() => {
                      setCardTab('queue')
                      cardRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'nearest',
                      })
                    }}
                  >
                    <QueueMusicIcon fontSize="small" />
                  </IconButton>
                </div>
              </div>
            </div>

            {/* Frosted Lyrics / Up Next Card */}
            <div
              ref={cardRef}
              className={classes.bottomCard}
              style={{ backgroundColor: cardSurface }}
            >
              <div className={classes.cardHeader}>
                <div className={classes.tabGroup}>
                  <button
                    type="button"
                    onClick={() => setCardTab('lyrics')}
                    className={`${classes.tabPill} ${
                      cardTab === 'lyrics'
                        ? classes.tabPillActive
                        : classes.tabPillIdle
                    }`}
                  >
                    Lyrics
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardTab('queue')}
                    className={`${classes.tabPill} ${
                      cardTab === 'queue'
                        ? classes.tabPillActive
                        : classes.tabPillIdle
                    }`}
                  >
                    Up Next ({upNextItems.length})
                  </button>
                </div>

                {cardTab === 'lyrics' && lyricsData.synced && (
                  <span className={classes.syncedBadge}>Synced</span>
                )}
              </div>

              <div className={classes.cardBody}>
                {cardTab === 'lyrics' ? (
                  lyricsData.lines.length > 0 ? (
                    lyricsData.lines.map((line, i) => {
                      const isActive =
                        lyricsData.synced && i === activeLyricIndex
                      const isUnsynced = !lyricsData.synced
                      return (
                        <div
                          key={`${i}-${line.text.slice(0, 12)}`}
                          ref={isActive ? activeLyricRef : undefined}
                          className={`${classes.lyricLine} ${
                            isActive || isUnsynced ? classes.lyricLineActive : ''
                          } ${
                            line.timeSec !== null
                              ? classes.lyricLineSyncedClickable
                              : ''
                          }`}
                          style={
                            isUnsynced
                              ? {
                                  fontSize: 16,
                                  color: 'rgba(255,255,255,0.9)',
                                }
                              : undefined
                          }
                          onClick={() => {
                            if (line.timeSec !== null) {
                              handleSeekCommit(null, line.timeSec)
                            }
                          }}
                        >
                          {line.text}
                        </div>
                      )
                    })
                  ) : (
                    <div className={classes.emptyState}>
                      <SubjectIcon
                        style={{
                          fontSize: 32,
                          opacity: 0.45,
                          marginBottom: 8,
                          display: 'block',
                          marginLeft: 'auto',
                          marginRight: 'auto',
                        }}
                      />
                      No lyrics embedded for this track.
                    </div>
                  )
                ) : upNextItems.length > 0 ? (
                  upNextItems.map(({ item, idx }) => {
                    const qSong = item.song || item
                    const qTitle = qSong.title || qSong.name || item.name
                    const qArtist = qSong.artist || item.singer || ''
                    const qDur = qSong.duration || item.duration || 0
                    const qCover =
                      item.cover ||
                      (item.trackId
                        ? subsonic.getCoverArtUrl(
                            {
                              id: item.trackId,
                              updatedAt: qSong.updatedAt,
                              album: qSong.album,
                            },
                            150,
                          )
                        : '')
                    return (
                      <div
                        key={item.uuid || `${item.trackId}-${idx}`}
                        className={classes.queueRow}
                        onClick={() => handlePlayQueueIndex(item, idx)}
                      >
                        {qCover ? (
                          <img
                            src={qCover}
                            alt={qTitle}
                            className={classes.queueThumb}
                          />
                        ) : (
                          <div
                            className={classes.queueThumb}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <MusicNoteIcon
                              fontSize="small"
                              style={{ opacity: 0.45 }}
                            />
                          </div>
                        )}
                        <div className={classes.queueMeta}>
                          <div className={classes.queueTitle}>{qTitle}</div>
                          {qArtist && (
                            <div className={classes.queueSub}>{qArtist}</div>
                          )}
                        </div>
                        {qDur > 0 && (
                          <span className={classes.queueDuration}>
                            {formatDuration(qDur)}
                          </span>
                        )}
                      </div>
                    )
                  })
                ) : (
                  <div className={classes.emptyState}>
                    End of queue. More songs will play next when enabled.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Track Action Menu */}
        <Menu
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor)}
          onClose={() => setMenuAnchor(null)}
          PaperProps={{ className: classes.menuPaper }}
        >
          {!isRadio && trackId && (
            <MenuItem
              onClick={() => {
                setMenuAnchor(null)
                dispatch(openAddToPlaylist({ selectedIds: [trackId] }))
              }}
            >
              <ListItemIcon style={{ color: '#FFFFFF', minWidth: 36 }}>
                <PlaylistAddIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary="Add to Playlist" />
            </MenuItem>
          )}
          {!isRadio && songRecord && (
            <MenuItem
              onClick={() => {
                setMenuAnchor(null)
                dispatch(playNext({ [trackId]: songRecord }, [trackId]))
              }}
            >
              <ListItemIcon style={{ color: '#FFFFFF', minWidth: 36 }}>
                <PlaylistPlayIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary="Play Next" />
            </MenuItem>
          )}
          {albumId && (
            <MenuItem
              component={Link}
              to={`/album/${albumId}/show`}
              onClick={handleCloseForLink}
            >
              <ListItemIcon style={{ color: '#FFFFFF', minWidth: 36 }}>
                <AlbumIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary="Go to Album" />
            </MenuItem>
          )}
          {artistId && (
            <MenuItem
              component={Link}
              to={`/artist/${artistId}/show`}
              onClick={handleCloseForLink}
            >
              <ListItemIcon style={{ color: '#FFFFFF', minWidth: 36 }}>
                <PersonIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary="Go to Artist" />
            </MenuItem>
          )}
          {!isRadio && trackId && (
            <MenuItem
              onClick={() => {
                setMenuAnchor(null)
                dispatch(openShareMenu([trackId], 'song', title))
              }}
            >
              <ListItemIcon style={{ color: '#FFFFFF', minWidth: 36 }}>
                <ShareIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary="Share" />
            </MenuItem>
          )}
          {songRecord && (
            <MenuItem
              onClick={() => {
                setMenuAnchor(null)
                dispatch(openExtendedInfoDialog(songRecord))
              }}
            >
              <ListItemIcon style={{ color: '#FFFFFF', minWidth: 36 }}>
                <InfoOutlinedIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary="Song Info" />
            </MenuItem>
          )}
        </Menu>
      </div>
    </Slide>
  )
}

export default NowPlayingDetail
