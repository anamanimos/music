import {
  setConnectConnection,
  setConnectDeviceName,
  setConnectProgress,
  setConnectSnapshot,
} from './connectActions'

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
    this.reconnectTimer = null
    this.pingTimer = null
    this.retryMs = 1200
    this.started = false
    this.handlers = {
      command: new Set(),
      handoff: new Set(),
      pauseLocal: new Set(),
      error: new Set(),
    }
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
    if (this.started) return
    this.started = true
    this.connect()
  }

  stop() {
    this.started = false
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer)
      this.pingTimer = null
    }
    if (this.ws) {
      try {
        this.ws.close()
      } catch {
        // Ignore
      }
      this.ws = null
    }
    if (this.store) {
      this.store.dispatch(setConnectConnection(false))
    }
  }

  buildWsUrl() {
    if (typeof window === 'undefined') return ''
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${proto}//${window.location.host}/connect-api/ws`
  }

  connect() {
    if (!this.started || typeof WebSocket === 'undefined') return
    if (localStorage.getItem('is-authenticated') !== 'true') {
      this.scheduleReconnect()
      return
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return
    }

    const url = this.buildWsUrl()
    if (!url) return

    try {
      const ws = new WebSocket(url)
      this.ws = ws

      ws.onopen = () => {
        this.retryMs = 1200
        this.store?.dispatch(setConnectConnection(true))
        this.registerDevice()

        if (this.pingTimer) clearInterval(this.pingTimer)
        this.pingTimer = setInterval(() => {
          this.sendRaw({
            type: 'ping',
            deviceId: this.store?.getState()?.connect?.deviceId,
          })
        }, 20000)
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          this.handleMessage(msg)
        } catch {
          // Ignore malformed WS messages
        }
      }

      ws.onclose = () => {
        if (this.pingTimer) {
          clearInterval(this.pingTimer)
          this.pingTimer = null
        }
        this.ws = null
        this.store?.dispatch(setConnectConnection(false))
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
      default:
        break
    }
  }

  sendRaw(payload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false
    this.ws.send(JSON.stringify(payload))
    return true
  }

  registerDevice() {
    if (!this.store) return
    const state = this.store.getState()
    const connect = state.connect || {}
    const username =
      localStorage.getItem('username') ||
      localStorage.getItem('name') ||
      'User'
    const isMobile =
      typeof window !== 'undefined' ? window.innerWidth < 810 : false

    this.sendRaw({
      type: 'register',
      deviceId: connect.deviceId,
      name: connect.deviceName,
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
    if (!deviceId) return
    this.sendRaw({
      type: 'claim_active',
      deviceId,
      playback: playbackPayload,
    })
  }

  sendStateUpdate(playbackPayload) {
    const deviceId = this.store?.getState()?.connect?.deviceId
    if (!deviceId) return
    this.sendRaw({
      type: 'state_update',
      deviceId,
      playback: playbackPayload,
    })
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
