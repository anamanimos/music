import {
  setConnectConnection,
  setConnectDeviceName,
  setConnectProgress,
  setConnectSnapshot,
} from './connectActions'
import {
  isCustomDeviceName,
  resolveHardwareDeviceInfo,
} from './connectReducer'

export function getConnectAccountKey() {
  if (typeof localStorage === 'undefined') return ''
  return (
    localStorage.getItem('userId') ||
    localStorage.getItem('username') ||
    ''
  )
    .trim()
    .toLowerCase()
}

export function serializeQueueItem(item) {
  if (!item) return null
  const song = item.song || item
  const trackId = item.trackId || song.mediaFileId || song.id
  return {
    trackId,
    name: item.name || song.title || song.name || 'Unknown Track',
    singer: item.singer || song.artist || song.albumArtist || 'Unknown Artist',
    duration: item.duration ?? song.duration ?? 0,
    isRadio: Boolean(item.isRadio),
    song: song
      ? {
          ...song,
          lyrics: undefined,
        }
      : undefined,
    cover: item.isRadio ? item.cover : undefined,
    musicSrc: item.isRadio ? item.musicSrc : undefined,
  }
}

export function serializeQueue(queue) {
  if (!Array.isArray(queue)) return []
  return queue.map(serializeQueueItem).filter(Boolean)
}

class ConnectClient {
  constructor() {
    this.store = null
    this.ws = null
    this.connectedAccountKey = ''
    this.reconnectTimer = null
    this.pingTimer = null
    this.pongTimer = null
    this.retryMs = 1000
    this.started = false
    this.lifecycleBound = false
    this.pendingStateUpdate = null
    this.pendingClaim = null
    this.hardwareInfo = null
    this.superseded = false
    this.handlers = {
      open: new Set(),
      requestState: new Set(),
      command: new Set(),
      handoff: new Set(),
      pauseLocal: new Set(),
      error: new Set(),
    }
    this.handleWakeup = this.handleWakeup.bind(this)
  }

  on(event, fn) {
    const set = this.handlers[event]
    if (!set) return () => {}
    set.add(fn)
    return () => set.delete(fn)
  }

  emit(event, payload) {
    const set = this.handlers[event]
    if (!set) return
    set.forEach((fn) => {
      try {
        fn(payload)
      } catch {
        // Ignore handler error
      }
    })
  }

  start(store) {
    this.store = store
    resolveHardwareDeviceInfo()
      .then((info) => {
        this.hardwareInfo = info
      })
      .catch(() => {})
    if (!this.lifecycleBound && typeof window !== 'undefined') {
      this.lifecycleBound = true
      document.addEventListener('visibilitychange', this.handleWakeup)
      window.addEventListener('focus', this.handleWakeup)
      window.addEventListener('online', this.handleWakeup)
      window.addEventListener('pageshow', this.handleWakeup)
    }
    if (this.started) return
    this.started = true
    this.connect()
    this.refreshStateHttp()
  }

  stop() {
    this.started = false
    if (this.lifecycleBound && typeof window !== 'undefined') {
      this.lifecycleBound = false
      document.removeEventListener('visibilitychange', this.handleWakeup)
      window.removeEventListener('focus', this.handleWakeup)
      window.removeEventListener('online', this.handleWakeup)
      window.removeEventListener('pageshow', this.handleWakeup)
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer)
      this.pingTimer = null
    }
    if (this.pongTimer) {
      clearTimeout(this.pongTimer)
      this.pongTimer = null
    }
    if (this.ws) {
      try {
        this.ws.close()
      } catch {
        // Ignore
      }
      this.ws = null
    }
    this.connectedAccountKey = ''
    if (this.store) {
      this.store.dispatch(setConnectConnection(false))
      this.store.dispatch(
        setConnectSnapshot({
          activeDeviceId: null,
          devices: [],
          playback: {
            queue: [],
            playIndex: 0,
            playing: false,
            position: 0,
            duration: 0,
            volume: 1,
            mode: 'order',
            updatedAt: 0,
            rev: 0,
          },
        }),
      )
    }
  }

  handleWakeup() {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return
    }
    if (!this.started || localStorage.getItem('is-authenticated') !== 'true') {
      return
    }
    this.verifyOrReconnect()
    this.refreshStateHttp()
  }

  async refreshStateHttp() {
    if (localStorage.getItem('is-authenticated') !== 'true') return
    const accountKey = getConnectAccountKey()
    if (!accountKey) return
    try {
      const token = localStorage.getItem('token') || ''
      const headers = token ? { Authorization: `Bearer ${token}` } : {}
      const res = await fetch(
        `/connect-api/state?account=${encodeURIComponent(accountKey)}`,
        { cache: 'no-store', headers },
      )
      if (!res.ok) return
      const data = await res.json()
      if (data && data.type === 'state') {
        this.store?.dispatch(setConnectSnapshot(data))
      }
    } catch {
      // Ignore transient offline HTTP fallback error
    }
  }

  verifyOrReconnect() {
    if (!this.started || localStorage.getItem('is-authenticated') !== 'true') {
      return
    }
    const accountKey = getConnectAccountKey()
    if (
      !this.ws ||
      this.ws.readyState !== WebSocket.OPEN ||
      (accountKey && this.connectedAccountKey !== accountKey)
    ) {
      this.forceReconnect()
      return
    }
    this.sendPingWithWatchdog(2500)
    this.registerDevice()
  }

  forceReconnect() {
    if (!this.started) {
      if (this.store) {
        this.start(this.store)
      }
      return
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.retryMs = 1000
    const accountKey = getConnectAccountKey()
    if (
      this.ws &&
      this.ws.readyState === WebSocket.OPEN &&
      accountKey &&
      this.connectedAccountKey === accountKey
    ) {
      this.registerDevice()
      return
    }
    if (this.ws && this.ws.readyState !== WebSocket.CLOSED) {
      try {
        this.ws.close()
      } catch {
        // Ignore
      }
      this.ws = null
    }
    this.connectedAccountKey = ''
    this.connect()
  }

  sendPingWithWatchdog(timeoutMs = 4000) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return
    if (this.pongTimer) clearTimeout(this.pongTimer)
    const targetWs = this.ws
    this.pongTimer = setTimeout(() => {
      this.pongTimer = null
      if (this.ws === targetWs) {
        try {
          targetWs.close()
        } catch {
          // Ignore
        }
        this.ws = null
        this.store?.dispatch(setConnectConnection(false))
        this.forceReconnect()
      }
    }, timeoutMs)

    this.sendRaw({
      type: 'ping',
      deviceId: this.store?.getState()?.connect?.deviceId,
    })
  }

  buildWsUrl(accountKey = '') {
    if (typeof window === 'undefined') return ''
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const params = new URLSearchParams()
    if (accountKey) params.set('account', accountKey)
    const token =
      typeof localStorage !== 'undefined' ? localStorage.getItem('token') || '' : ''
    if (token) params.set('token', token)
    const qs = params.toString()
    return `${proto}//${window.location.host}/connect-api/ws${qs ? `?${qs}` : ''}`
  }

  connect() {
    if (!this.started || typeof WebSocket === 'undefined') return
    const accountKey = getConnectAccountKey()
    if (localStorage.getItem('is-authenticated') !== 'true' || !accountKey) {
      this.scheduleReconnect()
      return
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      if (this.connectedAccountKey === accountKey) {
        return
      }
      try {
        this.ws.close()
      } catch {
        // Ignore
      }
      this.ws = null
    }

    const url = this.buildWsUrl(accountKey)
    if (!url) return

    try {
      this.connectedAccountKey = accountKey
      const ws = new WebSocket(url)
      this.ws = ws

      ws.onopen = async () => {
        this.retryMs = 1000
        this.superseded = false
        this.store?.dispatch(setConnectConnection(true))
        await this.registerDevice()
        if (this.ws !== ws || ws.readyState !== WebSocket.OPEN) return
        if (this.pendingClaim) {
          const payload = this.pendingClaim
          this.pendingClaim = null
          this.claimActive(payload)
        } else if (this.pendingStateUpdate) {
          const payload = this.pendingStateUpdate
          this.pendingStateUpdate = null
          this.sendStateUpdate(payload)
        }
        this.emit('open', { accountKey })
        this.refreshStateHttp()

        if (this.pingTimer) clearInterval(this.pingTimer)
        this.pingTimer = setInterval(() => {
          this.sendPingWithWatchdog(4000)
        }, 15000)
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          this.handleMessage(msg)
        } catch {
          // Ignore malformed WS messages
        }
      }

      ws.onclose = (event) => {
        if (this.pingTimer) {
          clearInterval(this.pingTimer)
          this.pingTimer = null
        }
        if (this.pongTimer) {
          clearTimeout(this.pongTimer)
          this.pongTimer = null
        }
        if (this.ws === ws) {
          this.ws = null
          this.store?.dispatch(setConnectConnection(false))
        }
        if (event?.code === 4001) {
          this.superseded = true
          return
        }
        if (event?.code === 4003) {
          return
        }
        this.scheduleReconnect()
      }

      ws.onerror = () => {
        // Closed via onclose
      }
    } catch {
      this.scheduleReconnect()
    }
  }

  scheduleReconnect() {
    if (!this.started) return
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.connect()
    }, this.retryMs)
    this.retryMs = Math.min(5000, Math.floor(this.retryMs * 1.5))
  }

  handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return
    switch (msg.type) {
      case 'pong':
        if (this.pongTimer) {
          clearTimeout(this.pongTimer)
          this.pongTimer = null
        }
        break
      case 'state':
        this.store?.dispatch(setConnectSnapshot(msg))
        break
      case 'progress':
        this.store?.dispatch(setConnectProgress(msg))
        break
      case 'renamed':
        if (msg.deviceId === this.store?.getState()?.connect?.deviceId && msg.name) {
          this.store?.dispatch(setConnectDeviceName(msg.name))
        }
        break
      case 'command':
        this.emit('command', msg)
        break
      case 'execute_handoff':
        this.emit('handoff', msg)
        break
      case 'pause_local':
        this.emit('pauseLocal', msg)
        break
      case 'connect_error':
        this.emit('error', msg.error)
        break
      case 'request_state':
        this.emit('requestState', msg)
        break
      default:
        break
    }
  }

  sendRaw(payload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false
    this.ws.send(JSON.stringify(payload))
    return true
  }

  async registerDevice() {
    if (!this.store) return
    const accountKey = getConnectAccountKey()
    if (!accountKey) return
    if (!this.hardwareInfo) {
      try {
        this.hardwareInfo = await resolveHardwareDeviceInfo()
      } catch {
        // Ignore detection errors
      }
    }
    const state = this.store.getState()
    const connect = state.connect || {}
    const hw = this.hardwareInfo || {}

    let effectiveName = connect.deviceName
    if (!isCustomDeviceName() && hw.autoName && hw.autoName !== effectiveName) {
      effectiveName = hw.autoName
      this.store.dispatch({
        type: 'CONNECT_SET_DEVICE_NAME',
        data: { name: effectiveName, isCustom: false },
      })
    }

    const username =
      localStorage.getItem('username') ||
      localStorage.getItem('name') ||
      'User'
    const token = localStorage.getItem('token') || ''
    const isMobile =
      typeof hw.isMobile === 'boolean'
        ? hw.isMobile
        : typeof window !== 'undefined'
          ? window.innerWidth < 810
          : false

    this.sendRaw({
      type: 'register',
      accountKey,
      userId: localStorage.getItem('userId') || '',
      token,
      deviceId: connect.deviceId,
      name: effectiveName,
      brand: hw.brand || '',
      model: hw.displayModel || hw.model || '',
      platform: hw.platform || '',
      clientType: hw.clientType || 'web',
      username,
      isMobile,
    })
  }

  renameDevice(deviceId, name) {
    const clean = (name || '').trim()
    if (!clean) return
    if (deviceId === this.store?.getState()?.connect?.deviceId) {
      this.store?.dispatch(setConnectDeviceName(clean))
    }
    this.sendRaw({ type: 'rename_device', deviceId, name: clean })
  }

  claimActive(playbackPayload) {
    const deviceId = this.store?.getState()?.connect?.deviceId
    if (!deviceId) return false
    const sent = this.sendRaw({
      type: 'claim_active',
      deviceId,
      playback: playbackPayload,
    })
    if (!sent && playbackPayload) {
      this.pendingClaim = playbackPayload
    } else if (sent) {
      this.pendingClaim = null
      this.pendingStateUpdate = null
    }
    return sent
  }

  sendStateUpdate(playbackPayload) {
    const deviceId = this.store?.getState()?.connect?.deviceId
    if (!deviceId) return false
    const sent = this.sendRaw({
      type: 'state_update',
      deviceId,
      playback: playbackPayload,
    })
    if (
      !sent &&
      playbackPayload &&
      (playbackPayload.playing || playbackPayload.queue?.length > 0)
    ) {
      this.pendingStateUpdate = playbackPayload
    } else if (sent) {
      this.pendingStateUpdate = null
    }
    return sent
  }

  sendProgressUpdate({ position, duration, playing }) {
    const deviceId = this.store?.getState()?.connect?.deviceId
    if (!deviceId) return
    this.sendRaw({
      type: 'progress_update',
      deviceId,
      position,
      duration,
      playing,
    })
  }

  transferPlayback(targetDeviceId, options = {}) {
    const state = this.store?.getState()
    const connect = state?.connect || {}
    const player = state?.player || {}

    // If no device was active yet and local has a queue, seed the server state first
    if (!connect.activeDeviceId && (player.queue || []).length > 0) {
      const idx =
        player.playIndex != null
          ? player.playIndex
          : Math.max(0, player.savedPlayIndex || 0)
      this.sendRaw({
        type: 'claim_active',
        deviceId: connect.deviceId,
        playback: {
          queue: serializeQueue(player.queue),
          playIndex: idx,
          playing: options.autoPlay ?? true,
          position: options.seekPosition ?? 0,
          duration: player.current?.duration || 0,
          volume: player.volume ?? 1,
          mode: player.mode || 'order',
        },
      })
    }

    this.sendRaw({
      type: 'transfer_playback',
      targetDeviceId,
      seekPosition: options.seekPosition,
      autoPlay: options.autoPlay,
    })
  }

  sendCommand(action, payload = {}, targetDeviceId = null) {
    const deviceId = this.store?.getState()?.connect?.deviceId
    return this.sendRaw({
      type: 'command',
      fromDeviceId: deviceId,
      targetDeviceId,
      action,
      payload,
    })
  }
}

const connectClient = new ConnectClient()
export default connectClient
