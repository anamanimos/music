const http = require('http')
const { URL } = require('url')
const { WebSocketServer, WebSocket } = require('ws')

const HOST = process.env.CONNECT_HOST || '127.0.0.1'
const PORT = parseInt(process.env.CONNECT_PORT || '4537', 10)
const OFFLINE_GRACE_MS = 10000
const REMOVE_AFTER_OFFLINE_MS = 30000
const HEARTBEAT_INTERVAL_MS = 15000

const devices = new Map()
let activeDeviceId = null
let revCounter = 0

let playback = {
  queue: [],
  playIndex: 0,
  playing: false,
  position: 0,
  duration: 0,
  volume: 1,
  mode: 'order',
  updatedAt: Date.now(),
  updatedByDeviceId: null,
  rev: 0,
}

function listPublicDevices() {
  const result = []
  for (const d of devices.values()) {
    result.push({
      id: d.id,
      name: d.name,
      username: d.username || 'User',
      isMobile: Boolean(d.isMobile),
      online: Boolean(d.online),
      lastSeen: d.lastSeen,
    })
  }
  result.sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1
    return (a.name || '').localeCompare(b.name || '')
  })
  return result
}

function buildStatePayload() {
  return {
    type: 'state',
    activeDeviceId,
    devices: listPublicDevices(),
    playback,
  }
}

function sendJson(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload))
  }
}

function broadcast(payload, excludeDeviceId = null) {
  const encoded = JSON.stringify(payload)
  for (const d of devices.values()) {
    if (excludeDeviceId && d.id === excludeDeviceId) continue
    if (d.online && d.ws && d.ws.readyState === WebSocket.OPEN) {
      d.ws.send(encoded)
    }
  }
}

function getEffectivePosition() {
  if (!playback.playing) return playback.position || 0
  const elapsedSec = Math.max(0, (Date.now() - (playback.updatedAt || Date.now())) / 1000)
  const raw = (playback.position || 0) + elapsedSec
  if (playback.duration > 0) {
    return Math.min(playback.duration, raw)
  }
  return raw
}

function sanitizePlaybackUpdate(incoming, deviceId) {
  revCounter += 1
  return {
    queue: Array.isArray(incoming.queue) ? incoming.queue : playback.queue,
    playIndex:
      typeof incoming.playIndex === 'number'
        ? Math.max(0, incoming.playIndex)
        : playback.playIndex,
    playing:
      typeof incoming.playing === 'boolean' ? incoming.playing : playback.playing,
    position:
      typeof incoming.position === 'number' && !Number.isNaN(incoming.position)
        ? Math.max(0, incoming.position)
        : playback.position,
    duration:
      typeof incoming.duration === 'number' && !Number.isNaN(incoming.duration)
        ? Math.max(0, incoming.duration)
        : playback.duration,
    volume:
      typeof incoming.volume === 'number' && !Number.isNaN(incoming.volume)
        ? Math.max(0, Math.min(1, incoming.volume))
        : playback.volume,
    mode: typeof incoming.mode === 'string' && incoming.mode ? incoming.mode : playback.mode,
    updatedAt: Date.now(),
    updatedByDeviceId: deviceId,
    rev: revCounter,
  }
}

function handleMessage(ws, msg) {
  if (!msg || typeof msg !== 'object') return

  switch (msg.type) {
    case 'register': {
      const deviceId = String(msg.deviceId || '').trim()
      if (!deviceId) return

      const prev = devices.get(deviceId)
      if (prev?.offlineTimer) {
        clearTimeout(prev.offlineTimer)
      }
      if (prev?.pruneTimer) {
        clearTimeout(prev.pruneTimer)
      }
      if (prev?.ws && prev.ws !== ws) {
        prev.ws._superseded = true
        try {
          prev.ws.terminate()
        } catch {
          // Ignore stale socket cleanup error
        }
      }

      const nextDevice = {
        id: deviceId,
        name: String(msg.name || prev?.name || 'Browser Device').trim().slice(0, 60),
        username: String(msg.username || prev?.username || 'User').trim().slice(0, 40),
        isMobile: Boolean(msg.isMobile),
        online: true,
        lastSeen: Date.now(),
        ws,
        offlineTimer: null,
        pruneTimer: null,
      }
      devices.set(deviceId, nextDevice)
      ws._deviceId = deviceId

      if (
        !activeDeviceId &&
        msg.playback &&
        msg.playback.playing &&
        Array.isArray(msg.playback.queue) &&
        msg.playback.queue.length > 0
      ) {
        activeDeviceId = deviceId
        playback = sanitizePlaybackUpdate(msg.playback, deviceId)
      }

      broadcast(buildStatePayload())
      break
    }

    case 'ping': {
      if (ws._deviceId && devices.has(ws._deviceId)) {
        const dev = devices.get(ws._deviceId)
        dev.lastSeen = Date.now()
        if (!dev.online) {
          dev.online = true
          broadcast(buildStatePayload())
        }
      }
      sendJson(ws, { type: 'pong', ts: Date.now() })
      break
    }

    case 'rename_device': {
      const targetId = String(msg.deviceId || ws._deviceId || '').trim()
      const newName = String(msg.name || '').trim().slice(0, 60)
      if (!targetId || !newName || !devices.has(targetId)) return
      const target = devices.get(targetId)
      target.name = newName
      if (target.ws) {
        sendJson(target.ws, { type: 'renamed', deviceId: targetId, name: newName })
      }
      broadcast(buildStatePayload())
      break
    }

    case 'claim_active': {
      const deviceId = String(msg.deviceId || ws._deviceId || '').trim()
      if (!deviceId || !devices.has(deviceId)) return
      const prevActive = activeDeviceId
      activeDeviceId = deviceId
      if (msg.playback) {
        playback = sanitizePlaybackUpdate(msg.playback, deviceId)
      }
      if (prevActive && prevActive !== deviceId && devices.has(prevActive)) {
        sendJson(devices.get(prevActive).ws, { type: 'pause_local' })
      }
      broadcast(buildStatePayload())
      break
    }

    case 'state_update': {
      const deviceId = String(msg.deviceId || ws._deviceId || '').trim()
      if (!deviceId || !msg.playback) return
      if (activeDeviceId && activeDeviceId !== deviceId) return

      const hasQueue = Array.isArray(msg.playback.queue) && msg.playback.queue.length > 0
      if (!activeDeviceId && (msg.playback.playing || hasQueue)) {
        activeDeviceId = deviceId
      }
      playback = sanitizePlaybackUpdate(msg.playback, deviceId)
      broadcast(buildStatePayload(), deviceId)
      break
    }

    case 'progress_update': {
      const deviceId = String(msg.deviceId || ws._deviceId || '').trim()
      if (!deviceId || activeDeviceId !== deviceId) return
      playback = {
        ...playback,
        position:
          typeof msg.position === 'number' && !Number.isNaN(msg.position)
            ? Math.max(0, msg.position)
            : playback.position,
        duration:
          typeof msg.duration === 'number' && !Number.isNaN(msg.duration)
            ? Math.max(0, msg.duration)
            : playback.duration,
        playing: typeof msg.playing === 'boolean' ? msg.playing : playback.playing,
        updatedAt: Date.now(),
      }
      broadcast(
        {
          type: 'progress',
          activeDeviceId,
          position: playback.position,
          duration: playback.duration,
          playing: playback.playing,
          updatedAt: playback.updatedAt,
        },
        deviceId,
      )
      break
    }

    case 'transfer_playback': {
      const targetId = String(msg.targetDeviceId || '').trim()
      const target = devices.get(targetId)
      if (!target || !target.online) {
        sendJson(ws, { type: 'connect_error', error: 'Target device is offline' })
        return
      }

      const handoffPlayback = {
        ...playback,
        position:
          typeof msg.seekPosition === 'number'
            ? Math.max(0, msg.seekPosition)
            : getEffectivePosition(),
        playing: typeof msg.autoPlay === 'boolean' ? msg.autoPlay : playback.playing,
        updatedAt: Date.now(),
      }

      const prevActive = activeDeviceId
      activeDeviceId = targetId
      playback = { ...handoffPlayback, updatedByDeviceId: targetId, rev: ++revCounter }

      if (prevActive && prevActive !== targetId && devices.has(prevActive)) {
        sendJson(devices.get(prevActive).ws, { type: 'pause_local' })
      }
      sendJson(target.ws, {
        type: 'execute_handoff',
        targetDeviceId: targetId,
        playback,
      })
      broadcast(buildStatePayload())
      break
    }

    case 'command': {
      const targetId = String(msg.targetDeviceId || activeDeviceId || '').trim()
      const target = devices.get(targetId)
      if (!target || !target.online) {
        sendJson(ws, { type: 'connect_error', error: 'No active online speaker device' })
        return
      }
      sendJson(target.ws, {
        type: 'command',
        fromDeviceId: ws._deviceId || msg.fromDeviceId || null,
        action: msg.action,
        payload: msg.payload || {},
      })
      break
    }

    default:
      break
  }
}

const server = http.createServer((req, res) => {
  const parsed = new URL(req.url, `http://${HOST}:${PORT}`)
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')

  if (req.method === 'GET' && parsed.pathname === '/health') {
    const onlineCount = Array.from(devices.values()).filter((d) => d.online).length
    res.writeHead(200)
    res.end(
      JSON.stringify({
        ok: true,
        online_devices: onlineCount,
        total_devices: devices.size,
        active_device_id: activeDeviceId,
      }),
    )
    return
  }

  if (req.method === 'GET' && parsed.pathname === '/state') {
    res.writeHead(200)
    res.end(JSON.stringify(buildStatePayload()))
    return
  }

  res.writeHead(404)
  res.end(JSON.stringify({ error: 'Not found' }))
})

const wss = new WebSocketServer({ noServer: true })

server.on('upgrade', (request, socket, head) => {
  const parsed = new URL(request.url, `http://${HOST}:${PORT}`)
  if (parsed.pathname !== '/ws' && parsed.pathname !== '/') {
    socket.destroy()
    return
  }
  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request)
  })
})

wss.on('connection', (ws) => {
  ws.isAlive = true
  ws.on('pong', () => {
    ws.isAlive = true
    if (ws._deviceId && devices.has(ws._deviceId)) {
      devices.get(ws._deviceId).lastSeen = Date.now()
    }
  })

  sendJson(ws, buildStatePayload())

  ws.on('message', (raw) => {
    ws.isAlive = true
    try {
      const msg = JSON.parse(raw.toString())
      handleMessage(ws, msg)
    } catch {
      // Ignore malformed payloads
    }
  })

  ws.on('close', () => {
    if (ws._superseded) return
    const id = ws._deviceId
    if (!id || !devices.has(id)) return
    const dev = devices.get(id)
    if (dev.ws !== ws) return

    dev.online = false
    dev.ws = null
    dev.lastSeen = Date.now()
    broadcast(buildStatePayload())

    dev.offlineTimer = setTimeout(() => {
      const current = devices.get(id)
      if (!current || current.online) return
      if (activeDeviceId === id) {
        activeDeviceId = null
        playback = { ...playback, playing: false, updatedAt: Date.now(), rev: ++revCounter }
        broadcast(buildStatePayload())
      }
    }, OFFLINE_GRACE_MS)

    dev.pruneTimer = setTimeout(() => {
      const current = devices.get(id)
      if (!current || current.online) return
      devices.delete(id)
      broadcast(buildStatePayload())
    }, REMOVE_AFTER_OFFLINE_MS)
  })
})

const heartbeatInterval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) {
      ws.terminate()
      return
    }
    ws.isAlive = false
    try {
      ws.ping()
    } catch {
      ws.terminate()
    }
  })
}, HEARTBEAT_INTERVAL_MS)

wss.on('close', () => {
  clearInterval(heartbeatInterval)
})

server.listen(PORT, HOST, () => {
  console.log(`connect-service listening on http://${HOST}:${PORT}`)
})
