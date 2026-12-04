import { useEffect, useRef, useCallback } from 'react'
import { useNotify } from 'react-admin'

const ANNOUNCER_ENABLED_KEY = 'nd_announcer_enabled'
const ANNOUNCER_LAST_SEQ_KEY = 'nd_announcer_last_seq'
const DUCK_VOLUME = 0.12

export function isAnnouncerEnabled() {
  return localStorage.getItem(ANNOUNCER_ENABLED_KEY) !== 'false'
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

function playBellChime() {
  return new Promise((resolve) => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) {
        resolve()
        return
      }
      const ctx = new AudioCtx()
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {})
      }
      const now = ctx.currentTime
      const notes = [523.25, 659.25]
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, now + idx * 0.13)
        gain.gain.setValueAtTime(0.001, now + idx * 0.13)
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.13 + 0.03)
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.35)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(now + idx * 0.13)
        osc.stop(now + idx * 0.13 + 0.36)
      })
      setTimeout(() => {
        ctx.close().catch(() => {})
        resolve()
      }, 420)
    } catch {
      resolve()
    }
  })
}

function playAudioUrl(url) {
  return new Promise((resolve) => {
    const audio = new Audio(url)
    audio.volume = 1.0
    audio.onended = () => resolve({ blocked: false })
    audio.onerror = () => resolve({ blocked: false })
    audio.play().catch((err) => {
      const blocked = err?.name === 'NotAllowedError'
      resolve({ blocked })
    })
  })
}

export function useOrderAnnouncer(audioInstance, isDuckingRef) {
  const notify = useNotify()
  const audioRef = useRef(audioInstance)
  audioRef.current = audioInstance

  const lastSeqRef = useRef(null)
  const queueRef = useRef([])
  const blockedQueueRef = useRef([])
  const playingRef = useRef(false)
  const savedVolumeRef = useRef(null)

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
          Math.min(savedVolumeRef.current * 0.2, DUCK_VOLUME),
        )
        await rampVolume(musicAudio, targetDuck, 250)
      }

      while (queueRef.current.length > 0) {
        const evt = queueRef.current.shift()
        notify(evt.text, 'info', {}, false, 8000)
        window.dispatchEvent(
          new CustomEvent('nd-announcement-received', { detail: evt }),
        )

        if (isAnnouncerEnabled()) {
          if (evt.chime !== false) {
            await playBellChime()
          }
          const { blocked } = await playAudioUrl(evt.audio_url)
          if (blocked) {
            blockedQueueRef.current.push(evt)
            notify(
              'Klik di mana saja pada halaman agar suara notifikasi dapat diputar browser',
              'warning',
              {},
              false,
              6000,
            )
          }
        }
      }
    } finally {
      const currentMusic = audioRef.current
      if (currentMusic && savedVolumeRef.current !== null) {
        await rampVolume(currentMusic, savedVolumeRef.current, 350)
        savedVolumeRef.current = null
      }
      isDuckingRef.current = false
      playingRef.current = false
      window.dispatchEvent(
        new CustomEvent('nd-announcer-speaking', { detail: { speaking: false } }),
      )
      if (queueRef.current.length > 0) {
        drainQueue()
      }
    }
  }, [notify, isDuckingRef])

  useEffect(() => {
    const unlockBlocked = () => {
      if (blockedQueueRef.current.length > 0) {
        const pending = blockedQueueRef.current.splice(0)
        queueRef.current.push(...pending)
        drainQueue()
      }
    }
    window.addEventListener('pointerdown', unlockBlocked)
    window.addEventListener('keydown', unlockBlocked)
    return () => {
      window.removeEventListener('pointerdown', unlockBlocked)
      window.removeEventListener('keydown', unlockBlocked)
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
          if (recentUnplayed.length > 0) {
            queueRef.current.push(...recentUnplayed)
            drainQueue()
          }
          return
        }

        if (latestSeq < lastSeqRef.current) {
          lastSeqRef.current = 0
        }

        if (allEvents.length > 0) {
          lastSeqRef.current = latestSeq
          sessionStorage.setItem(ANNOUNCER_LAST_SEQ_KEY, String(latestSeq))
          queueRef.current.push(...allEvents)
          drainQueue()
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
  }, [drainQueue])
}
