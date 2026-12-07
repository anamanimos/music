const http = require('http')
const { URL } = require('url')
const { WebSocketServer, WebSocket } = require('ws')

const HOST = process.env.CONNECT_HOST || '127.0.0.1'
const PORT = parseInt(process.env.CONNECT_PORT || '4537', 10)
const OFFLINE_GRACE_MS = 45000
const REMOVE_AFTER_OFFLINE_MS = 90000
const HEARTBEAT_INTERVAL_MS = 15000

const rooms = new Map()

function createEmptyPlayback() {
  return {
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
}

function normalizeAccountKey(raw) {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .slice(0, 128)
  return clean || ''
}

function getRoom(accountKey, createIfMissing = true) {
  const key = normalizeAccountKey(accountKey)
  if (!key) return null
  let room = rooms.get(key)
  if (!room && createIfMissing) {
    room = {
      accountKey: key,
      devices: new Map(),
      activeDeviceId: null,
      revCounter: 0,
      playback: createEmptyPlayback(),
    }
    rooms.set(key, room)
  }
  return room
}

function cleanupRoomIfEmpty(room) {
  if (room && room.devices.size === 0) {
    rooms.delete(room.accountKey)
  }
}

function listPublicDevices(room) {
  if (!room) return []
  const result = []
  for (const d of room.devices.values()) {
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

function buildStatePayload(room) {
  if (!room) {
    return {
      type: 'state',
      activeDeviceId: null,
      devices: [],
      playback: createEmptyPlayback(),
    }
  }
  return {
    type: 'state',
    activeDeviceId: room.activeDeviceId,
    devices: listPublicDevices(room),
    playback: room.playback,
  }
}

function sendJson(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload))
  }
}

function broadcast(room, payload, excludeDeviceId = null) {
  if (!room) return
  const encoded = JSON.stringify(payload)
  for (const d of room.devices.values()) {
    if (excludeDeviceId && d.id === excludeDeviceId) continue
    if (d.online && d.ws && d.ws.readyState === WebSocket.OPEN) {
      d.ws.send(encoded)
    }
  }
}

function getEffectivePosition(room) {
  const pb = room.playback
  if (!pb.playing) return pb.position || 0
  const elapsedSec = Math.max(0, (Date.now() - (pb.updatedAt || Date.now())) / 1000)
  const raw = (pb.position || 0) + elapsedSec
  if (pb.duration > 0) {
    return Math.min(pb.duration, raw)
  }
  return raw
}

function sanitizePlaybackUpdate(room, incoming, deviceId) {
  const pb = room.playback
  room.revCounter += 1
  return {
    queue: Array.isArray(incoming.queue) ? incoming.queue : pb.queue,
    playIndex:
      typeof incoming.playIndex === 'number'
        ? Math.max(0, incoming.playIndex)
        : pb.playIndex,
    playing:
      typeof incoming.playing === 'boolean' ? incoming.playing : pb.playing,
    position:
      typeof incoming.position === 'number' && !Number.isNaN(incoming.position)
        ? Math.max(0, incoming.position)
        : pb.position,
    duration:
      typeof incoming.duration === 'number' && !Number.isNaN(incoming.duration)
        ? Math.max(0, incoming.duration)
        : pb.duration,
    volume:
      typeof incoming.volume === 'number' && !Number.isNaN(incoming.volume)
        ? Math.max(0, Math.min(1, incoming.volume))
        : pb.volume,
    mode: typeof incoming.mode === 'string' && incoming.mode ? incoming.mode : pb.mode,
    updatedAt: Date.now(),
    updatedByDeviceId: deviceId,
    rev: room.revCounter,
  }
}

function detachDeviceFromOtherRooms(deviceId, targetAccountKey, currentWs) {
  for (const [key, room] of rooms.entries()) {
    if (key === targetAccountKey) continue
    const dev = room.devices.get(deviceId)
    if (!dev) continue
    if (dev.offlineTimer) clearTimeout(dev.offlineTimer)
    if (dev.pruneTimer) clearTimeout(dev.pruneTimer)
    if (dev.ws && dev.ws !== currentWs) {
      dev.ws._superseded = true
      try {
        dev.ws.terminate()
      } catch {
        // Ignore stale socket cleanup error
      }
    }
    room.devices.delete(deviceId)
    if (room.activeDeviceId === deviceId) {
      room.activeDeviceId = null
      room.playback = {
        ...room.playback,
        playing: false,
        updatedAt: Date.now(),
        rev: ++room.revCounter,
      }
    }
    broadcast(room, buildStatePayload(room))
    cleanupRoomIfEmpty(room)
  }
}

function resolveSocketRoom(ws, msg) {
  const rawKey =
    ws._accountKey ||
    msg?.accountKey ||
    msg?.userId ||
    msg?.username ||
    ''
  return getRoom(rawKey, true)
}

function handleMessage(ws, msg) {
  if (!msg || typeof msg !== 'object') return

  switch (msg.type) {
    case 'register': {
      const deviceId = String(msg.deviceId || '').trim()
      const accountKey = normalizeAccountKey(
        msg.accountKey || msg.userId || msg.username || ws._accountKey,
      )
      if (!deviceId || !accountKey) return

      detachDeviceFromOtherRooms(deviceId, accountKey, ws)

      const room = getRoom(accountKey, true)
      const prev = room.devices.get(deviceId)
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
      room.devices.set(deviceId, nextDevice)
      ws._deviceId = deviceId
      ws._accountKey = accountKey

      if (
        !room.activeDeviceId &&
        msg.playback &&
        msg.playback.playing &&
        Array.isArray(msg.playback.queue) &&
        msg.playback.queue.length > 0
      ) {
        room.activeDeviceId = deviceId
        room.playback = sanitizePlaybackUpdate(room, msg.playback, deviceId)
      }

      broadcast(room, buildStatePayload(room))
      break
    }

    case 'ping': {
      const room = resolveSocketRoom(ws, msg)
      if (room && ws._deviceId && room.devices.has(ws._deviceId)) {
        const dev = room.devices.get(ws._deviceId)
        dev.lastSeen = Date.now()
        if (!dev.online) {
          dev.online = true
          broadcast(room, buildStatePayload(room))
        }
      }
      sendJson(ws, { type: 'pong', ts: Date.now() })
      break
    }

    case 'rename_device': {
      const room = resolveSocketRoom(ws, msg)
      if (!room) return
      const targetId = String(msg.deviceId || ws._deviceId || '').trim()
      const newName = String(msg.name || '').trim().slice(0, 60)
      if (!targetId || !newName || !room.devices.has(targetId)) return
      const target = room.devices.get(targetId)
      target.name = newName
      if (target.ws) {
        sendJson(target.ws, { type: 'renamed', deviceId: targetId, name: newName })
      }
      broadcast(room, buildStatePayload(room))
      break
    }

    case 'claim_active': {
      const room = resolveSocketRoom(ws, msg)
      if (!room) return
      const deviceId = String(msg.deviceId || ws._deviceId || '').trim()
      if (!deviceId || !room.devices.has(deviceId)) return
      const prevActive = room.activeDeviceId
      room.activeDeviceId = deviceId
      if (msg.playback) {
        room.playback = sanitizePlaybackUpdate(room, msg.playback, deviceId)
      }
      if (prevActive && prevActive !== deviceId && room.devices.has(prevActive)) {
        sendJson(room.devices.get(prevActive).ws, { type: 'pause_local' })
      }
      broadcast(room, buildStatePayload(room))
      break
    }

    case 'state_update': {
      const room = resolveSocketRoom(ws, msg)
      if (!room) return
      const deviceId = String(msg.deviceId || ws._deviceId || '').trim()
      if (!deviceId || !room.devices.has(deviceId) || !msg.playback) return
      const hasQueue = Array.isArray(msg.playback.queue) && msg.playback.queue.length > 0
      const isPlaying = Boolean(msg.playback.playing)

      if (room.activeDeviceId && room.activeDeviceId !== deviceId) {
        if (!(isPlaying && hasQueue)) return
        const prevActive = room.activeDeviceId
        room.activeDeviceId = deviceId
        if (prevActive && room.devices.has(prevActive)) {
          sendJson(room.devices.get(prevActive).ws, { type: 'pause_local' })
        }
      }

      if (!room.activeDeviceId) {
        if (!isPlaying && !hasQueue) return
        room.activeDeviceId = deviceId
      }
      room.playback = sanitizePlaybackUpdate(room, msg.playback, deviceId)
      broadcast(room, buildStatePayload(room), deviceId)
      break
    }

    case 'progress_update': {
      const room = resolveSocketRoom(ws, msg)
      if (!room) return
      const deviceId = String(msg.deviceId || ws._deviceId || '').trim()
      if (!deviceId || !room.devices.has(deviceId)) return

      const recoveredActive = !room.activeDeviceId && msg.playing === true
      if (recoveredActive) {
        room.activeDeviceId = deviceId
      } else if (room.activeDeviceId !== deviceId) {
        return
      }

      room.playback = {
        ...room.playback,
        position:
          typeof msg.position === 'number' && !Number.isNaN(msg.position)
            ? Math.max(0, msg.position)
            : room.playback.position,
        duration:
          typeof msg.duration === 'number' && !Number.isNaN(msg.duration)
            ? Math.max(0, msg.duration)
            : room.playback.duration,
        playing: typeof msg.playing === 'boolean' ? msg.playing : room.playback.playing,
        updatedAt: Date.now(),
        ...(recoveredActive
          ? { updatedByDeviceId: deviceId, rev: ++room.revCounter }
          : {}),
      }
      if (recoveredActive) {
        if (!Array.isArray(room.playback.queue) || room.playback.queue.length === 0) {
          sendJson(ws, { type: 'request_state' })
        }
        broadcast(room, buildStatePayload(room))
        break
      }
      broadcast(
        room,
        {
          type: 'progress',
          activeDeviceId: room.activeDeviceId,
          position: room.playback.position,
          duration: room.playback.duration,
          playing: room.playback.playing,
          updatedAt: room.playback.updatedAt,
        },
        deviceId,
      )
      break
    }

    case 'transfer_playback': {
      const room = resolveSocketRoom(ws, msg)
      if (!room) return
      const targetId = String(msg.targetDeviceId || '').trim()
      const target = room.devices.get(targetId)
      if (!target || !target.online) {
        sendJson(ws, { type: 'connect_error', error: 'Target device is offline' })
        return
      }

      const handoffPlayback = {
        ...room.playback,
        position:
          typeof msg.seekPosition === 'number'
            ? Math.max(0, msg.seekPosition)
            : getEffectivePosition(room),
        playing: typeof msg.autoPlay === 'boolean' ? msg.autoPlay : room.playback.playing,
        updatedAt: Date.now(),
      }

      const prevActive = room.activeDeviceId
      room.activeDeviceId = targetId
      room.playback = {
        ...handoffPlayback,
        updatedByDeviceId: targetId,
        rev: ++room.revCounter,
      }

      if (prevActive && prevActive !== targetId && room.devices.has(prevActive)) {
        sendJson(room.devices.get(prevActive).ws, { type: 'pause_local' })
      }
      sendJson(target.ws, {
        type: 'execute_handoff',
        targetDeviceId: targetId,
        playback: room.playback,
      })
      broadcast(room, buildStatePayload(room))
      break
    }

    case 'command': {
      const room = resolveSocketRoom(ws, msg)
      if (!room) return
      const targetId = String(msg.targetDeviceId || room.activeDeviceId || '').trim()
      const target = room.devices.get(targetId)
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
    let onlineCount = 0
    let totalDevices = 0
    for (const room of rooms.values()) {
      totalDevices += room.devices.size
      for (const d of room.devices.values()) {
        if (d.online) onlineCount += 1
      }
    }
    res.writeHead(200)
    res.end(
      JSON.stringify({
        ok: true,
        scoped: 'per_account',
        rooms: rooms.size,
        online_devices: onlineCount,
        total_devices: totalDevices,
      }),
    )
    return
  }

  if (req.method === 'GET' && parsed.pathname === '/state') {
    const accountParam = normalizeAccountKey(parsed.searchParams.get('account'))
    const room = accountParam ? getRoom(accountParam, false) : null
    res.writeHead(200)
    res.end(JSON.stringify(buildStatePayload(room)))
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

wss.on('connection', (ws, request) => {
  ws.isAlive = true
  const parsed = new URL(request.url, `http://${HOST}:${PORT}`)
  const initialAccount = normalizeAccountKey(parsed.searchParams.get('account'))
  if (initialAccount) {
    ws._accountKey = initialAccount
  }

  ws.on('pong', () => {
    ws.isAlive = true
    const room = ws._accountKey ? getRoom(ws._accountKey, false) : null
    if (room && ws._deviceId && room.devices.has(ws._deviceId)) {
      room.devices.get(ws._deviceId).lastSeen = Date.now()
    }
  })

  const initialRoom = initialAccount ? getRoom(initialAccount, false) : null
  sendJson(ws, buildStatePayload(initialRoom))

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
    const accountKey = ws._accountKey
    const id = ws._deviceId
    if (!accountKey || !id) return
    const room = getRoom(accountKey, false)
    if (!room || !room.devices.has(id)) return
    const dev = room.devices.get(id)
    if (dev.ws !== ws) return

    dev.online = false
    dev.ws = null
    dev.lastSeen = Date.now()
    broadcast(room, buildStatePayload(room))

    dev.offlineTimer = setTimeout(() => {
      const currentRoom = getRoom(accountKey, false)
      const current = currentRoom?.devices.get(id)
      if (!current || current.online) return
      if (currentRoom.activeDeviceId === id) {
        currentRoom.activeDeviceId = null
        currentRoom.playback = {
          ...currentRoom.playback,
          playing: false,
          updatedAt: Date.now(),
          rev: ++currentRoom.revCounter,
        }
        broadcast(currentRoom, buildStatePayload(currentRoom))
      }
    }, OFFLINE_GRACE_MS)

    dev.pruneTimer = setTimeout(() => {
      const currentRoom = getRoom(accountKey, false)
      const current = currentRoom?.devices.get(id)
      if (!current || current.online) return
      currentRoom.devices.delete(id)
      broadcast(currentRoom, buildStatePayload(currentRoom))
      cleanupRoomIfEmpty(currentRoom)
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
  console.log(`connect-service listening on http://${HOST}:${PORT} (per-account rooms)`)
})
