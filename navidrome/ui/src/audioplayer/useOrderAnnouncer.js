import { useEffect, useRef, useCallback } from 'react'
import { useNotify } from 'react-admin'

const ANNOUNCER_ENABLED_KEY = 'nd_announcer_enabled'
const ANNOUNCER_LAST_SEQ_KEY = 'nd_announcer_last_seq'
const DUCK_VOLUME = 0.06
const SPEECH_GAIN_BOOST = 1.45
const BETWEEN_ANNOUNCEMENTS_MS = 650
const BETWEEN_PARTS_MS = 180
const AUDIO_PLAY_TIMEOUT_MS = 180000

// 1-sample silent PCM WAV for priming the shared HTMLAudioElement on iOS Safari
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA'

let sharedAudioCtx = null
let sharedSpeechAudio = null
let speechAudioUnlocked = false
let webAudioUnlocked = false

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function isAnnouncerEnabled() {
  return localStorage.getItem(ANNOUNCER_ENABLED_KEY) !== 'false'
}

export function isAnnouncerAudioUnlocked() {
  return (
    (sharedAudioCtx && sharedAudioCtx.state === 'running') ||
    webAudioUnlocked ||
    speechAudioUnlocked
  )
}

function dispatchAudioState() {
  window.dispatchEvent(
    new CustomEvent('nd-announcer-audio-state', {
      detail: { unlocked: isAnnouncerAudioUnlocked() },
    }),
  )
}

function getSharedAudioContext() {
  if (typeof window === 'undefined') return null
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx()
    sharedAudioCtx.onstatechange = () => {
      if (sharedAudioCtx?.state === 'running') {
        webAudioUnlocked = true
      }
      dispatchAudioState()
    }
  }
  return sharedAudioCtx
}

function getSharedSpeechAudio() {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null
  if (!sharedSpeechAudio) {
    sharedSpeechAudio = new Audio()
    sharedSpeechAudio.playsInline = true
    sharedSpeechAudio.setAttribute('playsinline', '')
    sharedSpeechAudio.setAttribute('webkit-playsinline', '')
    sharedSpeechAudio.preload = 'auto'
  }
  return sharedSpeechAudio
}

async function playBellChime(ctxOverride) {
  try {
    const ctx = ctxOverride || getSharedAudioContext()
    if (!ctx) return
    if (ctx.state !== 'running') {
      await ctx.resume().catch(() => {})
    }
    if (ctx.state !== 'running') return

    const now = ctx.currentTime
    const notes = [523.25, 659.25]
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.13)
      gain.gain.setValueAtTime(0.001, now + idx * 0.13)
      gain.gain.exponentialRampToValueAtTime(0.26, now + idx * 0.13 + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.35)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.13)
      osc.stop(now + idx * 0.13 + 0.36)
    })
    await sleep(420)
  } catch {
    // Ignore bell chime synthesis errors
  }
}

export function unlockAnnouncerAudio({ playChime = false } = {}) {
  try {
    const ctx = getSharedAudioContext()
    if (ctx) {
      if (ctx.state !== 'running') {
        ctx
          .resume()
          .then(() => {
            webAudioUnlocked = ctx.state === 'running'
            dispatchAudioState()
          })
          .catch(() => {})
      } else {
        webAudioUnlocked = true
      }
      try {
        const buf = ctx.createBuffer(1, 1, 22050)
        const src = ctx.createBufferSource()
        src.buffer = buf
        src.connect(ctx.destination)
        src.start(0)
        webAudioUnlocked = true
      } catch {
        // Ignore if context is not ready yet
      }
      if (playChime) {
        playBellChime(ctx)
      }
    }

    if (!speechAudioUnlocked) {
      const el = getSharedSpeechAudio()
      if (el) {
        el.muted = true
        el.src = SILENT_WAV_DATA_URI
        const p = el.play()
        if (p && typeof p.then === 'function') {
          p.then(() => {
            el.pause()
            el.currentTime = 0
            el.muted = false
            speechAudioUnlocked = true
            dispatchAudioState()
          }).catch(() => {
            el.muted = false
          })
        }
      }
    }

    dispatchAudioState()
  } catch {
    // Ignore browser audio restrictions
  }
}

function rampVolume(audio, targetVolume, durationMs = 250) {
  if (!audio) return Promise.resolve()
  const startVolume = audio.volume
  const clampedTarget = Math.max(0, Math.min(1, targetVolume))
  if (Math.abs(startVolume - clampedTarget) < 0.01) {
    audio.volume = clampedTarget
    return Promise.resolve()
  }
  const steps = 10
  const stepMs = Math.max(15, Math.floor(durationMs / steps))
  return new Promise((resolve) => {
    let i = 0
    const timer = setInterval(() => {
      i += 1
      const progress = i / steps
      audio.volume = Math.max(
        0,
        Math.min(1, startVolume + (clampedTarget - startVolume) * progress),
      )
      if (i >= steps) {
        clearInterval(timer)
        audio.volume = clampedTarget
        resolve()
      }
    }, stepMs)
  })
}

async function playViaWebAudio(url) {
  const ctx = getSharedAudioContext()
  if (!ctx) return false
  if (ctx.state !== 'running') {
    await ctx.resume().catch(() => {})
  }
  if (ctx.state !== 'running') return false

  const resp = await fetch(url, { cache: 'no-store' })
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
  const arrayBuffer = await resp.arrayBuffer()
  const audioBuffer = await new Promise((resolve, reject) => {
    const maybePromise = ctx.decodeAudioData(arrayBuffer, resolve, reject)
    if (maybePromise && typeof maybePromise.then === 'function') {
      maybePromise.then(resolve, reject)
    }
  })

  await new Promise((resolve) => {
    let settled = false
    const src = ctx.createBufferSource()
    src.buffer = audioBuffer

    const gainNode = ctx.createGain()
    gainNode.gain.setValueAtTime(SPEECH_GAIN_BOOST, ctx.currentTime)

    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.setValueAtTime(-2, ctx.currentTime)
    limiter.knee.setValueAtTime(4, ctx.currentTime)
    limiter.ratio.setValueAtTime(12, ctx.currentTime)
    limiter.attack.setValueAtTime(0.003, ctx.currentTime)
    limiter.release.setValueAtTime(0.1, ctx.currentTime)

    src.connect(gainNode)
    gainNode.connect(limiter)
    limiter.connect(ctx.destination)

    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(guardTimer)
      src.onended = null
      resolve()
    }

    const expectedMs = Math.ceil((audioBuffer.duration || 5) * 1000) + 1500
    const guardTimer = setTimeout(finish, Math.min(AUDIO_PLAY_TIMEOUT_MS, expectedMs))
    src.onended = finish
    src.start(0)
  })
  return true
}

async function playAudioUrl(url) {
  // Primary path: play decoded MP3 via persistent Web AudioContext (stays unlocked on iOS Safari)
  try {
    const played = await playViaWebAudio(url)
    if (played) {
      return { blocked: false }
    }
  } catch {
    // Fall back to shared HTMLAudioElement
  }

  const audio = getSharedSpeechAudio()
  if (!audio) {
    return { blocked: true }
  }

  return new Promise((resolve) => {
    let settled = false
    audio.muted = false
    audio.volume = 1.0
    audio.src = url

    const finish = (blocked) => {
      if (settled) return
      settled = true
      clearTimeout(guardTimer)
      audio.onended = null
      audio.onerror = null
      resolve({ blocked })
    }

    const guardTimer = setTimeout(() => finish(false), AUDIO_PLAY_TIMEOUT_MS)
    audio.onended = () => finish(false)
    audio.onerror = () => finish(false)
    audio.play().catch((err) => {
      finish(err?.name === 'NotAllowedError')
    })
  })
}

export function useOrderAnnouncer(audioInstance, isDuckingRef) {
  const notify = useNotify()
  const audioRef = useRef(audioInstance)
  audioRef.current = audioInstance

  const lastSeqRef = useRef(null)
  const seenSeqRef = useRef(new Set())
  const queueRef = useRef([])
  const blockedQueueRef = useRef([])
  const playingRef = useRef(false)
  const savedVolumeRef = useRef(null)

  const enqueueUniqueEvents = useCallback((eventsList) => {
    const sorted = [...eventsList].sort((a, b) => (a.seq || 0) - (b.seq || 0))
    let added = 0
    for (const evt of sorted) {
      if (!evt || typeof evt.seq !== 'number') continue
      if (seenSeqRef.current.has(evt.seq)) continue
      seenSeqRef.current.add(evt.seq)
      if (seenSeqRef.current.size > 200) {
        const oldest = seenSeqRef.current.values().next().value
        seenSeqRef.current.delete(oldest)
      }
      queueRef.current.push(evt)
      added += 1
    }
    return added
  }, [])

  const drainQueue = useCallback(async () => {
    if (playingRef.current) return
    if (!queueRef.current.length) return

    playingRef.current = true
    window.dispatchEvent(
      new CustomEvent('nd-announcer-speaking', { detail: { speaking: true } }),
    )

    try {
      const musicAudio = audioRef.current
      const shouldDuck =
        musicAudio && !musicAudio.paused && isAnnouncerEnabled()

      if (shouldDuck) {
        if (savedVolumeRef.current === null) {
          savedVolumeRef.current = musicAudio.volume
        }
        isDuckingRef.current = true
        const targetDuck = Math.max(
          0.02,
          Math.min(savedVolumeRef.current * 0.1, DUCK_VOLUME),
        )
        await rampVolume(musicAudio, targetDuck, 250)
      }

      let spokenCount = 0
      while (queueRef.current.length > 0) {
        const evt = queueRef.current.shift()
        if (spokenCount > 0) {
          const isContinuation = evt.part_index && evt.part_index > 1
          await sleep(isContinuation ? BETWEEN_PARTS_MS : BETWEEN_ANNOUNCEMENTS_MS)
        }
        spokenCount += 1

        if (!evt.part_index || evt.part_index === 1) {
          const displayText = evt.group_text || evt.text
          notify(displayText, 'info', {}, false, 8000)
          window.dispatchEvent(
            new CustomEvent('nd-announcement-received', {
              detail: { ...evt, text: displayText },
            }),
          )
        }

        if (isAnnouncerEnabled()) {
          if (evt.chime !== false) {
            await playBellChime()
          }
          const { blocked } = await playAudioUrl(evt.audio_url)
          if (blocked) {
            blockedQueueRef.current.push(evt)
            dispatchAudioState()
            if (!evt.part_index || evt.part_index === 1) {
              notify(
                'Ketuk layar sekali untuk mengaktifkan suara notifikasi di iPhone/browser ini',
                'warning',
                {},
                false,
                6000,
              )
            }
          }
        }
      }
    } finally {
      // Only fade music back up once no new order arrived while finishing
      if (queueRef.current.length === 0) {
        const currentMusic = audioRef.current
        if (currentMusic && savedVolumeRef.current !== null) {
          await rampVolume(currentMusic, savedVolumeRef.current, 400)
          savedVolumeRef.current = null
        }
        isDuckingRef.current = false
        playingRef.current = false
        window.dispatchEvent(
          new CustomEvent('nd-announcer-speaking', {
            detail: { speaking: false },
          }),
        )
      } else {
        playingRef.current = false
      }
      if (queueRef.current.length > 0) {
        drainQueue()
      }
    }
  }, [notify, isDuckingRef])

  useEffect(() => {
    const handleUnlockGesture = () => {
      unlockAnnouncerAudio()
      if (blockedQueueRef.current.length > 0) {
        const pending = blockedQueueRef.current.splice(0)
        queueRef.current.push(...pending)
        drainQueue()
      }
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const ctx = sharedAudioCtx
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().then(dispatchAudioState).catch(() => {})
        }
        window.dispatchEvent(new Event('nd-announcer-refresh'))
      }
    }

    const gestureOpts = { capture: true, passive: true }
    window.addEventListener('touchstart', handleUnlockGesture, gestureOpts)
    window.addEventListener('touchend', handleUnlockGesture, gestureOpts)
    window.addEventListener('pointerdown', handleUnlockGesture, gestureOpts)
    window.addEventListener('click', handleUnlockGesture, gestureOpts)
    window.addEventListener('keydown', handleUnlockGesture, true)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('touchstart', handleUnlockGesture, gestureOpts)
      window.removeEventListener('touchend', handleUnlockGesture, gestureOpts)
      window.removeEventListener('pointerdown', handleUnlockGesture, gestureOpts)
      window.removeEventListener('click', handleUnlockGesture, gestureOpts)
      window.removeEventListener('keydown', handleUnlockGesture, true)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [drainQueue])

  useEffect(() => {
    let active = true

    const pollEvents = async () => {
      try {
        const since = lastSeqRef.current === null ? 0 : lastSeqRef.current
        const resp = await fetch(`/announce-api/events?since=${since}`, {
          cache: 'no-store',
        })
        if (!resp.ok) return
        const ct = resp.headers.get('content-type') || ''
        if (!ct.includes('application/json')) return
        const data = await resp.json()
        if (!active) return

        const latestSeq = data.latest_seq || 0
        const allEvents = data.events || []

        if (lastSeqRef.current === null) {
          const storedSeq = parseInt(
            sessionStorage.getItem(ANNOUNCER_LAST_SEQ_KEY) || '0',
            10,
          )
          const effectiveStored = latestSeq < storedSeq ? 0 : storedSeq
          const nowSec = Date.now() / 1000
          const recentUnplayed = allEvents.filter(
            (e) => e.seq > effectiveStored && nowSec - (e.created_at || 0) < 15,
          )
          lastSeqRef.current = latestSeq
          sessionStorage.setItem(ANNOUNCER_LAST_SEQ_KEY, String(latestSeq))
          if (enqueueUniqueEvents(recentUnplayed) > 0) {
            drainQueue()
          }
          return
        }

        if (latestSeq < lastSeqRef.current) {
          lastSeqRef.current = 0
          seenSeqRef.current.clear()
        }

        if (allEvents.length > 0) {
          lastSeqRef.current = latestSeq
          sessionStorage.setItem(ANNOUNCER_LAST_SEQ_KEY, String(latestSeq))
          if (enqueueUniqueEvents(allEvents) > 0) {
            drainQueue()
          }
        }
      } catch {
        // Announcer backend offline or unreachable
      }
    }

    pollEvents()
    const timer = setInterval(pollEvents, 1500)
    window.addEventListener('nd-announcer-refresh', pollEvents)

    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('nd-announcer-refresh', pollEvents)
    }
  }, [drainQueue, enqueueUniqueEvents])
}
