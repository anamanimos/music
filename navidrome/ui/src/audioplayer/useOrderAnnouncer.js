import { useEffect, useRef, useCallback } from 'react'
import { useNotify } from 'react-admin'

const ANNOUNCER_ENABLED_KEY = 'nd_announcer_enabled'
const ANNOUNCER_LAST_SEQ_KEY = 'nd_announcer_last_seq'
const DUCK_VOLUME = 0.12
const BETWEEN_ANNOUNCEMENTS_MS = 650
const BETWEEN_PARTS_MS = 180
const AUDIO_PLAY_TIMEOUT_MS = 25000

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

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
    let settled = false
    const audio = new Audio(url)
    audio.volume = 1.0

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
          Math.min(savedVolumeRef.current * 0.2, DUCK_VOLUME),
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
