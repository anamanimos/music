import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useInterval } from '../common'
import { useDispatch, useSelector } from 'react-redux'
import { useMediaQuery } from '@material-ui/core'
import { ThemeProvider } from '@material-ui/core/styles'
import {
  createMuiTheme,
  useAuthState,
  useDataProvider,
  useTranslate,
} from 'react-admin'
import ReactGA from 'react-ga'
import { GlobalHotKeys } from 'react-hotkeys'
import ReactJkMusicPlayer from 'navidrome-music-player'
import 'navidrome-music-player/assets/index.css'
import useCurrentTheme from '../themes/useCurrentTheme'
import config from '../config'
import useStyle from './styles'
import AudioTitle from './AudioTitle'
import { openNowPlayingDetail } from './NowPlayingDetail'
import {
  addTracks,
  clearQueue,
  currentPlaying,
  playNext,
  playTracks,
  refreshQueue,
  setPlayMode,
  setTranscodingProfile,
  setVolume,
  syncQueue,
} from '../actions'
import PlayerToolbar from './PlayerToolbar'
import { sendNotification } from '../utils'
import subsonic from '../subsonic'
import locale from './locale'
import { keyMap } from '../hotkeys'
import keyHandlers from './keyHandlers'
import { calculateGain } from '../utils/calculateReplayGain'
import { processSongsForPlayback } from '../common/playbackActions'
import { detectBrowserProfile, decisionService } from '../transcode'
import { useOrderAnnouncer } from './useOrderAnnouncer'
import connectClient, { serializeQueue } from '../connect/connectClient'
import { isRemoteModeSelector } from '../connect/connectReducer'
import { PLAYER_HYDRATE_QUEUE } from '../connect/connectActions'
import RemotePlayerBar from '../connect/RemotePlayerBar'

const PLAYBACK_POS_KEY_PREFIX = 'nd_saved_playback_position'
const MIN_PERSIST_POSITION_SEC = 1
const MAX_RESTORE_AGE_MS = 30 * 24 * 60 * 60 * 1000

const getPlaybackPosKey = () => {
  try {
    const account =
      localStorage.getItem('userId') || localStorage.getItem('username') || ''
    const clean = account.trim().toLowerCase()
    return clean ? `${PLAYBACK_POS_KEY_PREFIX}_${clean}` : PLAYBACK_POS_KEY_PREFIX
  } catch {
    return PLAYBACK_POS_KEY_PREFIX
  }
}

const loadSavedPlaybackPosition = () => {
  try {
    const raw = localStorage.getItem(getPlaybackPosKey())
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      !parsed ||
      typeof parsed.trackId !== 'string' ||
      !parsed.trackId ||
      typeof parsed.position !== 'number' ||
      !Number.isFinite(parsed.position) ||
      parsed.position < MIN_PERSIST_POSITION_SEC
    ) {
      return null
    }
    if (
      typeof parsed.updatedAt === 'number' &&
      Date.now() - parsed.updatedAt > MAX_RESTORE_AGE_MS
    ) {
      return null
    }
    return {
      trackId: parsed.trackId,
      position: parsed.position,
    }
  } catch {
    return null
  }
}

const savePlaybackPosition = (trackId, position) => {
  if (
    !trackId ||
    typeof position !== 'number' ||
    !Number.isFinite(position) ||
    position < MIN_PERSIST_POSITION_SEC
  ) {
    return
  }
  try {
    localStorage.setItem(
      getPlaybackPosKey(),
      JSON.stringify({
        trackId,
        position,
        updatedAt: Date.now(),
      }),
    )
  } catch {
    // Ignore storage errors
  }
}

const clearSavedPlaybackPosition = (trackId = null) => {
  try {
    const key = getPlaybackPosKey()
    if (trackId) {
      const existing = loadSavedPlaybackPosition()
      if (existing && existing.trackId !== trackId) {
        return
      }
    }
    localStorage.removeItem(key)
  } catch {
    // Ignore storage errors
  }
}

const getActiveQueueTrack = (st) => {
  const queue = st?.queue || []
  if (st?.current?.trackId || st?.current?.isRadio) {
    return st.current
  }
  const idx =
    st?.playIndex != null ? st.playIndex : Math.max(0, st?.savedPlayIndex || 0)
  return queue[idx] || {}
}

const getItemTrackId = (item) =>
  item?.trackId || item?.song?.mediaFileId || item?.song?.id || null

const Player = () => {
  const theme = useCurrentTheme()
  const translate = useTranslate()
  const playerTheme = theme.player?.theme || 'dark'
  const dataProvider = useDataProvider()
  const playerState = useSelector((state) => state.player)
  const connectState = useSelector((state) => state.connect)
  const isRemoteMode = isRemoteModeSelector(connectState)
  const dispatch = useDispatch()
  const [currentTrackId, setCurrentTrackId] = useState(null)
  const [heartbeatTrackId, setHeartbeatTrackId] = useState(null)
  const lastPositionMsRef = useRef(0)
  const currentTrackIdRef = useRef(null)
  const stoppedRef = useRef(false)
  const isDuckingRef = useRef(false)
  const isRemoteModeRef = useRef(isRemoteMode)
  isRemoteModeRef.current = isRemoteMode
  const connectMetaRef = useRef({
    deviceId: connectState?.deviceId || null,
    activeDeviceId: connectState?.activeDeviceId || null,
  })
  connectMetaRef.current = {
    deviceId: connectState?.deviceId || null,
    activeDeviceId: connectState?.activeDeviceId || null,
  }
  const pendingHandoffRef = useRef(null)
  const pendingRestoreRef = useRef(loadSavedPlaybackPosition())
  const refreshCompletedRef = useRef(false)
  const [refreshCompleted, setRefreshCompleted] = useState(false)
  const restoreAppliedTargetRef = useRef(null)
  const lastSavedPosWriteRef = useRef({ trackId: null, pos: 0, at: 0 })
  const prevQueueLenRef = useRef(playerState.queue?.length || 0)
  const autoQueuingRef = useRef(false)
  const [audioInstance, setAudioInstance] = useState(null)
  useOrderAnnouncer(audioInstance, isDuckingRef)
  const isDesktop = useMediaQuery('(min-width:810px)')
  const isMobilePlayer =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    )

  const { authenticated } = useAuthState()

  // Keep a ref to playerState so the mount effect can read the latest value
  // without re-triggering on every queue/position change
  const playerStateRef = useRef(playerState)
  playerStateRef.current = playerState

  currentTrackIdRef.current = currentTrackId

  useInterval(
    () => {
      if (heartbeatTrackId && !stoppedRef.current) {
        subsonic.reportPlayback(
          heartbeatTrackId,
          lastPositionMsRef.current,
          'playing',
        )
      }
    },
    heartbeatTrackId ? config.playbackReportIntervalMs : null,
  )

  // Detect browser codec profile and eagerly resolve transcode URLs for the
  // persisted queue once on mount (e.g. after a browser refresh)
  useEffect(() => {
    const profile = detectBrowserProfile()
    decisionService.setProfile(profile)
    dispatch(setTranscodingProfile(profile))

    const state = playerStateRef.current
    const currentIdx = state.savedPlayIndex || 0
    const trackIds = state.queue
      .slice(currentIdx, currentIdx + 4)
      .filter((item) => !item.isRadio && item.trackId)
      .map((item) => item.trackId)

    if (trackIds.length === 0) {
      dispatch(refreshQueue())
      refreshCompletedRef.current = true
      setRefreshCompleted(true)
      return
    }

    Promise.allSettled(
      trackIds.map((id) =>
        decisionService.resolveStreamUrl(id).then((url) => [id, url]),
      ),
    ).then((results) => {
      const resolvedUrls = {}
      results.forEach((r) => {
        if (r.status === 'fulfilled') {
          resolvedUrls[r.value[0]] = r.value[1]
        }
      })
      dispatch(refreshQueue(resolvedUrls))
      refreshCompletedRef.current = true
      setRefreshCompleted(true)
    })
  }, [dispatch])

  // Pre-fetch transcode decisions for next 2-3 songs when queue or position changes
  useEffect(() => {
    if (!playerState.queue.length) return

    const currentIdx = playerState.savedPlayIndex || 0
    const nextSongIds = playerState.queue
      .slice(currentIdx + 1, currentIdx + 4)
      .filter((item) => !item.isRadio)
      .map((item) => item.trackId)

    if (nextSongIds.length > 0) {
      decisionService.prefetchDecisions(nextSongIds)
    }
  }, [playerState.queue, playerState.savedPlayIndex])

  const visible = authenticated && !isRemoteMode && playerState.queue.length > 0
  const isRadio = playerState.current?.isRadio || false
  const classes = useStyle({
    isRadio,
    visible,
    enableCoverAnimation: config.enableCoverAnimation,
  })
  const showNotifications = useSelector(
    (state) => state.settings.notifications || false,
  )
  const gainInfo = useSelector((state) => state.replayGain)
  const [context, setContext] = useState(null)
  const [gainNode, setGainNode] = useState(null)

  useEffect(() => {
    if (
      context === null &&
      audioInstance &&
      config.enableReplayGain &&
      'AudioContext' in window &&
      (gainInfo.gainMode === 'album' || gainInfo.gainMode === 'track')
    ) {
      const ctx = new AudioContext()
      // we need this to support radios in firefox
      audioInstance.crossOrigin = 'anonymous'
      const source = ctx.createMediaElementSource(audioInstance)
      const gain = ctx.createGain()

      source.connect(gain)
      gain.connect(ctx.destination)

      ctx.onstatechange = () => {
        if (
          ctx.state !== 'running' &&
          audioInstance &&
          !audioInstance.paused &&
          !audioInstance.ended
        ) {
          ctx.resume().catch(() => {})
        }
      }

      setContext(ctx)
      setGainNode(gain)
    }
  }, [audioInstance, context, gainInfo.gainMode])

  useEffect(() => {
    if (gainNode) {
      const current = playerState.current || {}
      const song = current.song || {}

      const numericGain = calculateGain(gainInfo, song)
      gainNode.gain.setValueAtTime(numericGain, context.currentTime)
    }
  }, [audioInstance, context, gainNode, playerState, gainInfo])

  const persistCurrentPlaybackPosition = useCallback(
    (force = false, explicitPosSec = null) => {
      if (isRemoteModeRef.current) return
      const st = playerStateRef.current || {}
      const activeItem = getActiveQueueTrack(st)
      if (!activeItem || activeItem.isRadio) return
      const trackId = currentTrackIdRef.current || getItemTrackId(activeItem)
      if (!trackId) return
      const pending = pendingRestoreRef.current
      if (pending && pending.trackId === trackId) {
        return
      }
      const rawPos =
        explicitPosSec != null
          ? explicitPosSec
          : audioInstance
            ? audioInstance.currentTime || 0
            : lastPositionMsRef.current / 1000
      const pos = Number(rawPos)
      if (!Number.isFinite(pos) || pos < MIN_PERSIST_POSITION_SEC) {
        return
      }
      const now = Date.now()
      const prev = lastSavedPosWriteRef.current
      if (
        !force &&
        prev.trackId === trackId &&
        now - prev.at < 1000 &&
        Math.abs(pos - prev.pos) < 0.8
      ) {
        return
      }
      lastSavedPosWriteRef.current = { trackId, pos, at: now }
      savePlaybackPosition(trackId, pos)
    },
    [audioInstance],
  )

  useEffect(() => {
    const queueLen = playerState.queue?.length || 0
    if (prevQueueLenRef.current > 0 && queueLen === 0) {
      pendingRestoreRef.current = null
      clearSavedPlaybackPosition()
    } else if (pendingRestoreRef.current) {
      const activeItem = getActiveQueueTrack(playerState)
      const activeTrackId = getItemTrackId(activeItem)
      if (
        activeItem?.isRadio ||
        (activeTrackId && activeTrackId !== pendingRestoreRef.current.trackId)
      ) {
        pendingRestoreRef.current = null
      }
    }
    prevQueueLenRef.current = queueLen
  }, [
    playerState.queue,
    playerState.playIndex,
    playerState.savedPlayIndex,
    playerState.current,
  ])

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      persistCurrentPlaybackPosition(true)
      if (playerState.current?.uuid && audioInstance && !audioInstance.paused) {
        e.preventDefault()
        e.returnValue = ''
      }
    }

    const handlePageHide = () => {
      persistCurrentPlaybackPosition(true)
      if (currentTrackIdRef.current && !playerState.current?.isRadio) {
        stoppedRef.current = true
        try {
          subsonic.reportPlaybackKeepalive(
            currentTrackIdRef.current,
            lastPositionMsRef.current,
            'stopped',
          )
        } catch {
          // fetch/sendBeacon may throw; ignore
        }
      }
    }

    const handleVisibilitySave = () => {
      if (document.visibilityState === 'hidden') {
        persistCurrentPlaybackPosition(true)
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    window.addEventListener('pagehide', handlePageHide)
    document.addEventListener('visibilitychange', handleVisibilitySave)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
      window.removeEventListener('pagehide', handlePageHide)
      document.removeEventListener('visibilitychange', handleVisibilitySave)
    }
  }, [playerState, audioInstance, persistCurrentPlaybackPosition])

  const defaultOptions = useMemo(
    () => ({
      theme: playerTheme,
      bounds: 'body',
      playMode: playerState.mode,
      mode: 'full',
      responsive: false,
      loadAudioErrorPlayNext: false,
      clearPriorAudioLists: false,
      showDestroy: true,
      showDownload: false,
      showLyric: false,
      showReload: false,
      toggleMode: false,
      glassBg: false,
      showThemeSwitch: false,
      showMediaSession: true,
      preload: 'metadata',
      restartCurrentOnPrev: true,
      quietUpdate: true,
      defaultPosition: {
        top: 300,
        left: 120,
      },
      volumeFade: { fadeIn: 200, fadeOut: 200 },
      renderAudioTitle: (audioInfo, isMobile) => (
        <AudioTitle
          audioInfo={audioInfo}
          gainInfo={gainInfo}
          isMobile={isMobile}
        />
      ),
      locale: locale(translate),
      sortableOptions: { delay: 200, delayOnTouchOnly: true },
    }),
    [gainInfo, isDesktop, playerTheme, translate, playerState.mode],
  )

  const options = useMemo(() => {
    const current = playerState.current || {}
    return {
      ...defaultOptions,
      audioLists: playerState.queue.map((item) => item),
      playIndex: playerState.playIndex,
      autoPlay:
        playerState.queue.length > 0 &&
        playerState.autoPlay !== false &&
        (playerState.clear || playerState.playIndex === 0),
      clearPriorAudioLists: playerState.clear,
      // Off for the queue restored at startup, so it does not start by itself
      autoPlayInitLoadPlayList: playerState.autoPlay !== false,
      extendsContent: (
        <PlayerToolbar id={current.trackId} isRadio={current.isRadio} />
      ),
      defaultVolume: isMobilePlayer ? 1 : playerState.volume,
      showMediaSession:
        !current.isRadio &&
        !(typeof window !== 'undefined' && Boolean(window.SevencolsNative)),
    }
  }, [playerState, defaultOptions, isMobilePlayer])

  const onAudioListsChange = useCallback(
    (_, audioLists, audioInfo) => dispatch(syncQueue(audioInfo, audioLists)),
    [dispatch],
  )

  const onAudioProgress = useCallback(
    (info) => {
      if (info.ended) {
        document.title = 'Sevencols Music'
      }
      if (!info.isRadio && info.currentTime != null) {
        lastPositionMsRef.current = Math.floor(info.currentTime * 1000)
        persistCurrentPlaybackPosition(false, info.currentTime)
      }
    },
    [persistCurrentPlaybackPosition],
  )

  const onAudioVolumeChange = useCallback(
    // sqrt to compensate for the logarithmic volume; skip updates during TTS ducking
    (volume) => {
      if (isDuckingRef.current) return
      dispatch(setVolume(Math.sqrt(volume)))
    },
    [dispatch],
  )

  const onAudioPlay = useCallback(
    (info) => {
      if (context && context.state !== 'running') {
        context.resume().catch(() => {})
      }

      // Pre-warm next tracks decisions before current song ends in background
      const st = playerStateRef.current || {}
      const idx = st.playIndex ?? st.savedPlayIndex ?? 0
      const upcoming = (st.queue || [])
        .slice(idx + 1, idx + 5)
        .filter((item) => !item.isRadio && item.trackId)
        .map((item) => item.trackId)
      if (upcoming.length > 0) {
        Promise.resolve(decisionService.prefetchDecisions(upcoming)).catch(
          () => {},
        )
      }

      dispatch(currentPlaying(info))
      if (info.duration) {
        const song = info.song
        document.title = `${song.title} - ${song.artist} - Sevencols Music`
        if (!info.isRadio) {
          const posMs = Math.floor(info.currentTime * 1000)
          lastPositionMsRef.current = posMs
          const isNewTrack = info.trackId !== currentTrackId
          if (isNewTrack) {
            subsonic
              .reportPlayback(info.trackId, posMs, 'starting')
              .then(() =>
                subsonic.reportPlayback(info.trackId, posMs, 'playing'),
              )
            setCurrentTrackId(info.trackId)
          } else {
            subsonic.reportPlayback(info.trackId, posMs, 'playing')
          }
          setHeartbeatTrackId(info.trackId)
        }
        if (config.gaTrackingId) {
          ReactGA.event({
            category: 'Player',
            action: 'Play song',
            label: `${song.title} - ${song.artist}`,
          })
        }
        if (showNotifications) {
          sendNotification(
            song.title,
            `${song.artist} - ${song.album}`,
            info.cover,
          )
        }
      }
    },
    [context, dispatch, showNotifications, currentTrackId],
  )

  const onAudioPlayTrackChange = useCallback(() => {
    if (currentTrackId) {
      subsonic.reportPlayback(
        currentTrackId,
        lastPositionMsRef.current,
        'stopped',
      )
    }
    setHeartbeatTrackId(null)
    setCurrentTrackId(null)
  }, [currentTrackId])

  const onAudioPause = useCallback(
    (info) => {
      dispatch(currentPlaying(info))
      if (!info.isRadio) {
        const trackId =
          currentTrackId || info.trackId || getItemTrackId(info)
        const posMs = Math.floor((info.currentTime || 0) * 1000)
        lastPositionMsRef.current = posMs
        persistCurrentPlaybackPosition(true, info.currentTime)
        if (currentTrackId) {
          subsonic.reportPlayback(currentTrackId, posMs, 'paused')
        } else if (trackId) {
          lastSavedPosWriteRef.current = {
            trackId,
            pos: info.currentTime || 0,
            at: Date.now(),
          }
        }
      }
      setHeartbeatTrackId(null)
    },
    [dispatch, currentTrackId, persistCurrentPlaybackPosition],
  )

  const onAudioEnded = useCallback(
    (currentPlayId, audioLists, info) => {
      const endedTrackId =
        currentTrackId || info?.trackId || getItemTrackId(info)
      if (
        pendingRestoreRef.current &&
        (!endedTrackId || pendingRestoreRef.current.trackId === endedTrackId)
      ) {
        pendingRestoreRef.current = null
      }
      if (endedTrackId && !info?.isRadio) {
        clearSavedPlaybackPosition(endedTrackId)
      }
      if (currentTrackId && !info.isRadio) {
        const posMs = Math.floor((info.duration || 0) * 1000)
        subsonic.reportPlayback(currentTrackId, posMs, 'stopped')
      }
      setHeartbeatTrackId(null)
      setCurrentTrackId(null)
      dispatch(currentPlaying(info))
      dataProvider
        .getOne('keepalive', { id: info.trackId })
        // eslint-disable-next-line no-console
        .catch((e) => console.log('Keepalive error:', e))

      const mode = playerStateRef.current?.mode || 'order'
      const lists = Array.isArray(audioLists) ? audioLists : []
      const endedIdx = lists.findIndex(
        (item) => item.uuid === currentPlayId || item.trackId === info?.trackId,
      )
      const isLastTrack =
        lists.length > 0 && endedIdx >= 0 && endedIdx === lists.length - 1

      if (
        isLastTrack &&
        mode === 'order' &&
        !info?.isRadio &&
        !isRemoteModeRef.current &&
        !autoQueuingRef.current
      ) {
        autoQueuingRef.current = true
        dataProvider
          .getList('song', {
            pagination: { page: 1, perPage: 30 },
            sort: { field: 'random', order: 'ASC' },
            filter: {},
          })
          .then((res) => {
            const allSongs = res?.data || []
            if (allSongs.length === 0) return
            const playedIds = new Set(
              lists.map((item) => item.trackId).filter(Boolean),
            )
            let pool = allSongs.filter(
              (song) => song?.id && !playedIds.has(song.id),
            )
            if (pool.length === 0) {
              pool = allSongs.filter((song) => song?.id !== info?.trackId)
            }
            if (pool.length === 0) {
              pool = allSongs
            }
            const nextBatch = pool.slice(0, 10)
            const { songData, ids } = processSongsForPlayback(nextBatch)
            if (ids.length > 0) {
              dispatch(playTracks(songData, ids))
            }
          })
          .catch(() => {})
          .finally(() => {
            autoQueuingRef.current = false
          })
      }
    },
    [dispatch, dataProvider, currentTrackId],
  )

  const onCoverClick = useCallback((mode, audioLists, audioInfo) => {
    if (audioInfo?.song || audioInfo?.trackId || audioInfo?.isRadio) {
      openNowPlayingDetail()
    }
  }, [])

  const onAudioError = useCallback(
    (error, currentPlayId, audioLists, audioInfo) => {
      // Invalidate all cached decisions — token may be stale
      decisionService.invalidateAll()

      // Pre-fetch decisions for upcoming songs with fresh tokens
      const currentIdx = playerState.queue.findIndex(
        (item) => item.uuid === currentPlayId,
      )
      if (currentIdx >= 0) {
        const nextSongIds = playerState.queue
          .slice(currentIdx + 1, currentIdx + 4)
          .filter((item) => !item.isRadio)
          .map((item) => item.trackId)
        if (nextSongIds.length > 0) {
          decisionService.prefetchDecisions(nextSongIds)
        }
      }
    },
    [playerState.queue],
  )

  const onBeforeDestroy = useCallback(() => {
    return new Promise((resolve, reject) => {
      if (currentTrackId && !playerStateRef.current?.current?.isRadio) {
        subsonic.reportPlayback(
          currentTrackId,
          lastPositionMsRef.current,
          'stopped',
        )
      }
      setHeartbeatTrackId(null)
      setCurrentTrackId(null)
      pendingRestoreRef.current = null
      clearSavedPlaybackPosition()
      dispatch(clearQueue())
      reject()
    })
  }, [dispatch, currentTrackId])

  if (!visible) {
    document.title = 'Sevencols Music'
  }

  const handlers = useMemo(
    () => keyHandlers(audioInstance, playerState),
    [audioInstance, playerState],
  )

  useEffect(() => {
    if (isMobilePlayer && audioInstance) {
      audioInstance.volume = 1
    }
  }, [isMobilePlayer, audioInstance])

  // Report every seek (including programmatic ones the library does not surface
  // via onAudioSeeked, e.g. restartCurrentOnPrev). Debounce coalesces drag
  // bursts into one report at the final position.
  useEffect(() => {
    if (!audioInstance) return
    let timer = null
    const flush = () => {
      timer = null
      if (
        !currentTrackIdRef.current ||
        playerStateRef.current?.current?.isRadio
      ) {
        return
      }
      const posMs = Math.floor((audioInstance.currentTime || 0) * 1000)
      const state = audioInstance.paused ? 'paused' : 'playing'
      subsonic.reportPlayback(currentTrackIdRef.current, posMs, state)
    }
    const handleSeeked = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(flush, 250)
      if (!isRemoteModeRef.current) {
        const curPos = audioInstance.currentTime || 0
        if (pendingRestoreRef.current) {
          const expected =
            restoreAppliedTargetRef.current ?? pendingRestoreRef.current.position
          if (Math.abs(curPos - expected) <= 1.5) {
            lastPositionMsRef.current = Math.floor(curPos * 1000)
            pendingRestoreRef.current = null
            restoreAppliedTargetRef.current = null
          } else if (
            restoreAppliedTargetRef.current === null ||
            Math.abs(curPos - restoreAppliedTargetRef.current) > 2
          ) {
            pendingRestoreRef.current = null
            restoreAppliedTargetRef.current = null
          }
        }
        if (!pendingRestoreRef.current) {
          const activeItem = getActiveQueueTrack(playerStateRef.current)
          const trackId =
            currentTrackIdRef.current || getItemTrackId(activeItem)
          if (curPos < MIN_PERSIST_POSITION_SEC && trackId && !activeItem?.isRadio) {
            clearSavedPlaybackPosition(trackId)
          } else {
            persistCurrentPlaybackPosition(true, curPos)
          }
        }
        connectClient.sendProgressUpdate({
          position: curPos,
          duration: audioInstance.duration || 0,
          playing: !audioInstance.paused,
        })
      }
    }
    const handleSeeking = () => {
      if (!pendingRestoreRef.current) return
      const applied = restoreAppliedTargetRef.current
      if (applied === null) {
        pendingRestoreRef.current = null
        return
      }
      const curPos = audioInstance.currentTime || 0
      if (Math.abs(curPos - applied) > 2) {
        pendingRestoreRef.current = null
        restoreAppliedTargetRef.current = null
      }
    }
    audioInstance.addEventListener('seeked', handleSeeked)
    audioInstance.addEventListener('seeking', handleSeeking)
    return () => {
      if (timer) clearTimeout(timer)
      audioInstance.removeEventListener('seeked', handleSeeked)
      audioInstance.removeEventListener('seeking', handleSeeking)
    }
  }, [audioInstance, persistCurrentPlaybackPosition])

  // Restore saved playback position across browser/app reloads once resolved audio metadata loads
  useEffect(() => {
    if (!audioInstance || !refreshCompleted || isRemoteMode) return undefined

    const tryRestorePosition = () => {
      if (isRemoteModeRef.current || pendingHandoffRef.current) return
      const pending = pendingRestoreRef.current
      if (!pending) return

      const activeItem = getActiveQueueTrack(playerStateRef.current)
      if (!activeItem || activeItem.isRadio) {
        pendingRestoreRef.current = null
        restoreAppliedTargetRef.current = null
        return
      }
      const activeTrackId = getItemTrackId(activeItem)
      if (!activeTrackId || activeTrackId !== pending.trackId) {
        pendingRestoreRef.current = null
        restoreAppliedTargetRef.current = null
        return
      }
      if (!audioInstance.src || audioInstance.readyState < 1) return

      const rawDur = audioInstance.duration
      const metaDur = Number(activeItem.duration || activeItem.song?.duration || 0)
      const maxDur = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : metaDur
      const targetPos =
        maxDur > 2
          ? Math.min(Math.max(0, maxDur - 1), pending.position)
          : pending.position

      if (targetPos < MIN_PERSIST_POSITION_SEC) {
        pendingRestoreRef.current = null
        restoreAppliedTargetRef.current = null
        return
      }

      if (Math.abs((audioInstance.currentTime || 0) - targetPos) <= 1.25) {
        lastPositionMsRef.current = Math.floor(
          (audioInstance.currentTime || targetPos) * 1000,
        )
        pendingRestoreRef.current = null
        restoreAppliedTargetRef.current = null
        return
      }

      restoreAppliedTargetRef.current = targetPos
      try {
        audioInstance.currentTime = targetPos
        lastPositionMsRef.current = Math.floor(targetPos * 1000)
        if (Math.abs((audioInstance.currentTime || 0) - targetPos) <= 1.5) {
          pendingRestoreRef.current = null
          restoreAppliedTargetRef.current = null
        }
      } catch {
        // Retry on canplay / play if browser deferred seeking during metadata load
      }
    }

    const restoreEvents = ['loadedmetadata', 'loadeddata', 'canplay', 'durationchange', 'play']
    restoreEvents.forEach((evt) =>
      audioInstance.addEventListener(evt, tryRestorePosition),
    )
    tryRestorePosition()

    return () => {
      restoreEvents.forEach((evt) =>
        audioInstance.removeEventListener(evt, tryRestorePosition),
      )
    }
  }, [audioInstance, refreshCompleted, isRemoteMode])

  // Keep Android/iOS lockscreen MediaSession & native APK ForegroundService synced
  useEffect(() => {
    if (!audioInstance) return undefined

    if (typeof window !== 'undefined') {
      window.__sevencolsNativeAction = (action, value) => {
        switch (action) {
          case 'play':
            audioInstance.play()?.catch(() => {})
            break
          case 'pause':
            audioInstance.pause()
            break
          case 'toggle_play':
            if (audioInstance.paused) audioInstance.play()?.catch(() => {})
            else audioInstance.pause()
            break
          case 'next':
            document
              .querySelector('.react-jinke-music-player-main .next-audio')
              ?.click()
            break
          case 'prev':
            document
              .querySelector('.react-jinke-music-player-main .prev-audio')
              ?.click()
            break
          case 'seek':
            if (typeof value === 'number' && Number.isFinite(value)) {
              audioInstance.currentTime = Math.max(0, value)
            }
            break
          case 'seek_delta':
            if (typeof value === 'number' && Number.isFinite(value)) {
              const dur = Number.isFinite(audioInstance.duration)
                ? audioInstance.duration
                : Infinity
              audioInstance.currentTime = Math.min(
                dur,
                Math.max(0, (audioInstance.currentTime || 0) + value),
              )
            }
            break
          default:
            break
        }
      }
    }

    const syncMediaSession = () => {
      if (isRemoteModeRef.current) {
        return
      }
      const st = playerStateRef.current || {}
      const queue = st.queue || []
      const qIdx =
        st.playIndex != null
          ? st.playIndex
          : Math.max(0, st.savedPlayIndex || 0)
      const fallbackItem = queue[qIdx] || {}
      const cur =
        st.current && (st.current.trackId || st.current.name)
          ? st.current
          : fallbackItem
      const song = cur.song || cur || {}
      const rawDuration = audioInstance.duration
      const fallbackDuration = Number(cur.duration || song.duration || 0)
      const duration =
        Number.isFinite(rawDuration) && rawDuration > 0
          ? rawDuration
          : fallbackDuration
      const position =
        Number.isFinite(duration) && duration > 0
          ? Math.min(duration, Math.max(0, Number(audioInstance.currentTime || 0)))
          : Math.max(0, Number(audioInstance.currentTime || 0))

      if (
        typeof window !== 'undefined' &&
        typeof window.SevencolsNative?.updatePlaybackState === 'function'
      ) {
        let absCoverUrl = ''
        const rawCover =
          cur.cover ||
          (cur.trackId
            ? subsonic.getCoverArtUrl(
                { id: cur.trackId, updatedAt: song.updatedAt, album: song.album },
                512,
              )
            : '')
        if (rawCover) {
          try {
            absCoverUrl = new URL(rawCover, window.location.origin).href
          } catch {
            absCoverUrl = rawCover
          }
        }
        try {
          window.SevencolsNative.updatePlaybackState(
            JSON.stringify({
              title: cur.name || song.title || 'Sevencols Music',
              artist: cur.singer || song.artist || 'Sevencols Studio',
              coverUrl: absCoverUrl,
              playing: !audioInstance.paused,
              position,
              duration: Number.isFinite(duration) ? duration : 0,
            }),
          )
        } catch {
          // Ignore native bridge serialization errors
        }
      }

      if (
        cur.isRadio ||
        typeof navigator === 'undefined' ||
        !('mediaSession' in navigator)
      ) {
        return
      }
      try {
        navigator.mediaSession.playbackState = audioInstance.paused
          ? 'paused'
          : 'playing'
      } catch {
        // Ignore browsers without writable playbackState
      }
      if (
        typeof navigator.mediaSession.setPositionState === 'function' &&
        Number.isFinite(duration) &&
        duration > 0
      ) {
        try {
          navigator.mediaSession.setPositionState({
            duration,
            playbackRate: audioInstance.playbackRate || 1,
            position,
          })
        } catch {
          // Ignore invalid MediaSession position state
        }
      }
    }

    const events = [
      'play',
      'pause',
      'playing',
      'seeked',
      'durationchange',
      'loadedmetadata',
      'ratechange',
    ]
    events.forEach((evt) => audioInstance.addEventListener(evt, syncMediaSession))
    document.addEventListener('visibilitychange', syncMediaSession)
    const syncTimer = setInterval(() => {
      if (!audioInstance.paused) {
        syncMediaSession()
      }
    }, 5000)
    syncMediaSession()

    return () => {
      events.forEach((evt) =>
        audioInstance.removeEventListener(evt, syncMediaSession),
      )
      document.removeEventListener('visibilitychange', syncMediaSession)
      clearInterval(syncTimer)
    }
  }, [
    audioInstance,
    playerState.current?.id,
    playerState.current?.trackId,
    playerState.queue,
    playerState.playIndex,
    playerState.savedPlayIndex,
  ])

  // Spotify Connect: register when authenticated & pause local audio if switched to remote
  useEffect(() => {
    if (!authenticated) return
    connectClient.forceReconnect()
    connectClient.refreshStateHttp()
  }, [authenticated])

  useEffect(() => {
    if (isRemoteMode && audioInstance && !audioInstance.paused) {
      audioInstance.pause()
    }
  }, [isRemoteMode, audioInstance])

  const emitActiveState = useCallback(
    (playingOverride = null, posOverride = null) => {
      if (!authenticated || isRemoteModeRef.current) return
      const st = playerStateRef.current || {}
      const queue = st.queue || []
      const hasQueue = queue.length > 0
      const isLocallyPlaying = Boolean(
        playingOverride === true ||
          (playingOverride !== false && audioInstance && !audioInstance.paused),
      )
      const { deviceId, activeDeviceId } = connectMetaRef.current
      const isCurrentActive = Boolean(deviceId && activeDeviceId === deviceId)

      if (!hasQueue && !isLocallyPlaying && !isCurrentActive) {
        return
      }

      const idx =
        st.playIndex != null
          ? st.playIndex
          : Math.max(0, st.savedPlayIndex || 0)
      const payload = {
        queue: serializeQueue(queue),
        playIndex: idx,
        playing: isLocallyPlaying,
        position:
          posOverride !== null
            ? posOverride
            : audioInstance
              ? audioInstance.currentTime || 0
              : 0,
        duration: st.current?.duration || audioInstance?.duration || 0,
        volume:
          typeof st.volume === 'number'
            ? st.volume
            : audioInstance
              ? audioInstance.volume
              : 1,
        mode: st.mode || 'order',
      }

      if (isLocallyPlaying && !isCurrentActive) {
        connectClient.claimActive(payload)
      } else {
        connectClient.sendStateUpdate(payload)
      }
    },
    [authenticated, audioInstance],
  )

  useEffect(() => {
    if (!authenticated || isRemoteMode) return
    emitActiveState()
  }, [
    authenticated,
    isRemoteMode,
    playerState.queue,
    playerState.savedPlayIndex,
    playerState.mode,
    playerState.volume,
    emitActiveState,
  ])

  useEffect(() => {
    if (!authenticated || isRemoteMode || !audioInstance) return undefined
    const onPlayState = () => emitActiveState(true)
    const onPauseState = () => emitActiveState(false)
    const applyPendingHandoff = () => {
      const pending = pendingHandoffRef.current
      if (!pending) return
      pendingHandoffRef.current = null
      if (pending.position > 0) {
        try {
          audioInstance.currentTime = pending.position
        } catch {
          // Ignore seek errors before ready
        }
      }
      if (pending.playing) {
        audioInstance.play()?.catch(() => {})
      } else {
        audioInstance.pause()
      }
      emitActiveState(pending.playing, pending.position)
    }

    audioInstance.addEventListener('play', onPlayState)
    audioInstance.addEventListener('pause', onPauseState)
    audioInstance.addEventListener('loadedmetadata', applyPendingHandoff)
    if (pendingHandoffRef.current && audioInstance.readyState >= 1) {
      applyPendingHandoff()
    }

    let staleCheckTicks = 0
    const ticker = setInterval(() => {
      if (!audioInstance.paused && !isRemoteModeRef.current) {
        connectClient.sendProgressUpdate({
          position: audioInstance.currentTime || 0,
          duration:
            audioInstance.duration ||
            playerStateRef.current?.current?.duration ||
            0,
          playing: true,
        })
        staleCheckTicks += 1
        const { deviceId, activeDeviceId } = connectMetaRef.current
        if (deviceId && activeDeviceId !== deviceId && staleCheckTicks >= 3) {
          staleCheckTicks = 0
          emitActiveState(true)
        }
      }
    }, 1000)

    const handleConnectSync = () => {
      if (isRemoteModeRef.current) return
      const hasQueue = (playerStateRef.current?.queue || []).length > 0
      const isPlaying = Boolean(audioInstance && !audioInstance.paused)
      if (isPlaying || (hasQueue && !connectMetaRef.current.activeDeviceId)) {
        emitActiveState(isPlaying ? true : null)
      }
    }
    const offOpen = connectClient.on('open', handleConnectSync)
    const offRequestState = connectClient.on('requestState', handleConnectSync)

    return () => {
      audioInstance.removeEventListener('play', onPlayState)
      audioInstance.removeEventListener('pause', onPauseState)
      audioInstance.removeEventListener('loadedmetadata', applyPendingHandoff)
      offOpen()
      offRequestState()
      clearInterval(ticker)
    }
  }, [authenticated, isRemoteMode, audioInstance, emitActiveState])

  useEffect(() => {
    const offPause = connectClient.on('pauseLocal', () => {
      if (audioInstance && !audioInstance.paused) {
        audioInstance.pause()
      }
    })

    const offHandoff = connectClient.on('handoff', (msg) => {
      const pb = msg.playback || {}
      pendingRestoreRef.current = null
      pendingHandoffRef.current = {
        position: pb.position || 0,
        playing: Boolean(pb.playing),
      }
      dispatch({
        type: PLAYER_HYDRATE_QUEUE,
        data: {
          items: pb.queue || [],
          playIndex: pb.playIndex || 0,
          autoPlay: Boolean(pb.playing),
          volume: pb.volume,
          mode: pb.mode,
        },
        meta: { fromConnect: true },
      })
    })

    const offCommand = connectClient.on('command', (msg) => {
      const { action, payload = {} } = msg
      switch (action) {
        case 'play':
          audioInstance?.play()?.catch(() => {})
          break
        case 'pause':
          audioInstance?.pause()
          break
        case 'toggle_play':
          if (audioInstance) {
            if (audioInstance.paused) audioInstance.play()?.catch(() => {})
            else audioInstance.pause()
          }
          break
        case 'next': {
          const btn = document.querySelector('.react-jinke-music-player-main .next-audio')
          btn && btn.click()
          break
        }
        case 'prev': {
          const btn = document.querySelector('.react-jinke-music-player-main .prev-audio')
          btn && btn.click()
          break
        }
        case 'seek':
          if (audioInstance && typeof payload.position === 'number') {
            audioInstance.currentTime = Math.max(0, payload.position)
            connectClient.sendProgressUpdate({
              position: audioInstance.currentTime,
              duration: audioInstance.duration || 0,
              playing: !audioInstance.paused,
            })
          }
          break
        case 'set_volume': {
          const vol = Math.max(0, Math.min(1, Number(payload.volume ?? 1)))
          if (audioInstance) {
            audioInstance.volume = vol
          }
          dispatch({ ...setVolume(vol), meta: { fromConnect: true } })
          break
        }
        case 'set_mode':
          if (payload.mode) {
            dispatch({ ...setPlayMode(payload.mode), meta: { fromConnect: true } })
          }
          break
        case 'clear_queue':
          dispatch({ ...clearQueue(), meta: { fromConnect: true } })
          break
        case 'replace_queue':
          dispatch({
            type: PLAYER_HYDRATE_QUEUE,
            data: {
              items: payload.items || [],
              playIndex: payload.playIndex || 0,
              autoPlay: payload.autoPlay !== false,
            },
            meta: { fromConnect: true },
          })
          break
        case 'add_tracks': {
          const items = payload.items || []
          const dataObj = {}
          const ids = []
          items.forEach((it) => {
            const song = it.song || it
            const k = song.mediaFileId || song.id || it.trackId
            if (k) {
              dataObj[k] = song
              ids.push(k)
            }
          })
          if (ids.length > 0) {
            const act = payload.playNext
              ? playNext(dataObj, ids)
              : addTracks(dataObj, ids)
            dispatch({ ...act, meta: { fromConnect: true } })
          }
          break
        }
        case 'play_index': {
          const queue = playerStateRef.current?.queue || []
          const idx = Number(payload.index || 0)
          const targetItem = queue[idx]
          if (targetItem) {
            const dataObj = {}
            const ids = []
            queue.forEach((q) => {
              if (q.song && !q.isRadio) {
                const k = q.song.mediaFileId || q.song.id
                dataObj[k] = q.song
                ids.push(k)
              }
            })
            const targetKey = targetItem.song?.mediaFileId || targetItem.song?.id
            if (targetKey && ids.length > 0) {
              dispatch({
                ...playTracks(dataObj, ids, targetKey),
                meta: { fromConnect: true },
              })
            }
          }
          break
        }
        default:
          break
      }
    })

    return () => {
      offPause()
      offHandoff()
      offCommand()
    }
  }, [audioInstance, dispatch])

  return (
    <ThemeProvider theme={createMuiTheme(theme)}>
      <ReactJkMusicPlayer
        {...options}
        className={classes.player}
        onAudioListsChange={onAudioListsChange}
        onAudioVolumeChange={onAudioVolumeChange}
        onAudioProgress={onAudioProgress}
        onAudioPlay={onAudioPlay}
        onAudioPlayTrackChange={onAudioPlayTrackChange}
        onAudioPause={onAudioPause}
        onPlayModeChange={(mode) => dispatch(setPlayMode(mode))}
        onAudioEnded={onAudioEnded}
        onCoverClick={onCoverClick}
        onAudioError={onAudioError}
        onBeforeDestroy={onBeforeDestroy}
        getAudioInstance={setAudioInstance}
      />
      {authenticated && isRemoteMode && <RemotePlayerBar />}
      <GlobalHotKeys handlers={handlers} keyMap={keyMap} allowChanges />
    </ThemeProvider>
  )
}

export { Player }
