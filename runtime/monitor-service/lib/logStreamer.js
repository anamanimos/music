const { execFile, spawn } = require('child_process')
const crypto = require('crypto')
const fs = require('fs')
const http = require('http')
const {
  DOCKER_SOCK,
  PRIORITY_SERVICES,
  dockerGetJson,
  execFileAsync,
  getCachedWebsites,
  getCachedDockerContainers,
} = require('./collectors')

const STATIC_LOG_FILES = [
  { id: 'file:nginx-error', group: 'Nginx & Apache', label: 'Nginx Error Log', path: '/var/log/nginx/error.log' },
  { id: 'file:nginx-access', group: 'Nginx & Apache', label: 'Nginx Access Log', path: '/var/log/nginx/access.log' },
  { id: 'file:apache-error', group: 'Nginx & Apache', label: 'Apache Global Error', path: '/var/log/apache2/error.log' },
  {
    id: 'file:apache-navidrome-error',
    group: 'Nginx & Apache',
    label: 'Navidrome Apache Error',
    path: '/var/log/apache2/navidrome-error.log',
  },
  {
    id: 'file:apache-navidrome-access',
    group: 'Nginx & Apache',
    label: 'Navidrome Apache Access',
    path: '/var/log/apache2/navidrome-access.log',
  },
]

function isReadableFile(filePath) {
  try {
    fs.accessSync(filePath, fs.constants.R_OK)
    return fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

function hashId(prefix, input) {
  return `${prefix}:${crypto.createHash('sha1').update(input).digest('hex').slice(0, 10)}`
}

async function buildLogCatalog() {
  const catalog = []
  const byId = new Map()
  const seenPaths = new Set()

  const addEntry = (entry) => {
    if (byId.has(entry.id)) return
    byId.set(entry.id, entry)
    catalog.push(entry)
  }

  // 1. Nginx & Apache standard logs
  for (const item of STATIC_LOG_FILES) {
    if (isReadableFile(item.path)) {
      seenPaths.add(item.path)
      addEntry({ ...item, type: 'file' })
    }
  }

  // 2. Website-specific / Laravel logs discovered on nginx & apache vhosts
  for (const site of getCachedWebsites()) {
    for (const lg of site.appLogs || []) {
      if (!lg.path || seenPaths.has(lg.path) || !isReadableFile(lg.path)) continue
      seenPaths.add(lg.path)
      addEntry({
        id: hashId('file', lg.path),
        type: 'file',
        group: 'Website & Laravel Logs',
        label: lg.label,
        path: lg.path,
      })
    }
  }

  // 3. Systemd services
  const unitSet = new Set(PRIORITY_SERVICES)
  const listRes = await execFileAsync(
    'systemctl',
    ['list-units', '--type=service', '--all', '--no-pager', '--plain', '--no-legend'],
    3000,
  )
  if (listRes.ok) {
    for (const line of listRes.stdout.split('\n')) {
      const unit = line.trim().split(/\s+/)[0]
      if (unit && unit.endsWith('.service')) {
        if (PRIORITY_SERVICES.includes(unit) || line.includes(' failed ')) {
          unitSet.add(unit)
        }
      }
    }
  }
  for (const unit of unitSet) {
    addEntry({
      id: `systemd:${unit}`,
      type: 'systemd',
      group: 'Systemd Services',
      label: unit.replace(/\.service$/, ''),
      unit,
    })
  }

  // 4. Docker containers
  let containers = getCachedDockerContainers()
  if (!containers.length) {
    const raw = await dockerGetJson('/containers/json?all=true', 3000)
    if (Array.isArray(raw)) {
      containers = raw.map((c) => ({
        id: c.Id,
        name: (c.Names?.[0] || c.Id.slice(0, 12)).replace(/^\//, ''),
      }))
    }
  }
  for (const c of containers) {
    addEntry({
      id: `docker:${c.name}`,
      type: 'docker',
      group: 'Docker Containers',
      label: c.name,
      containerId: c.id,
      containerName: c.name,
    })
  }

  return { catalog, byId }
}

function readLastFileLines(filePath, maxLines = 200) {
  return new Promise((resolve) => {
    try {
      const stat = fs.statSync(filePath)
      const fileSize = stat.size
      if (fileSize === 0) {
        resolve({ lines: [], size: 0 })
        return
      }
      const chunkSize = Math.min(fileSize, 256 * 1024)
      const start = fileSize - chunkSize
      const fd = fs.openSync(filePath, 'r')
      try {
        const buf = Buffer.allocUnsafe(chunkSize)
        const bytesRead = fs.readSync(fd, buf, 0, chunkSize, start)
        const text = buf.slice(0, bytesRead).toString('utf8')
        let lines = text.split(/\r?\n/)
        if (start > 0 && lines.length > 1) {
          lines = lines.slice(1)
        }
        if (lines[lines.length - 1] === '') lines.pop()
        resolve({ lines: lines.slice(-maxLines), size: fileSize })
      } finally {
        fs.closeSync(fd)
      }
    } catch (err) {
      resolve({ lines: [`[monitor] Failed to read ${filePath}: ${err.message}`], size: 0 })
    }
  })
}

function decodeDockerLogPayload(buf, isTty) {
  if (isTty) {
    return buf.toString('utf8').split(/\r?\n/).filter(Boolean)
  }
  const lines = []
  let offset = 0
  while (offset + 8 <= buf.length) {
    const frameLen = buf.readUInt32BE(offset + 4)
    if (offset + 8 + frameLen > buf.length) break
    const chunk = buf.slice(offset + 8, offset + 8 + frameLen).toString('utf8')
    for (const ln of chunk.split(/\r?\n/)) {
      if (ln) lines.push(ln)
    }
    offset += 8 + frameLen
  }
  if (lines.length === 0 && offset === 0 && buf.length > 0) {
    return buf.toString('utf8').split(/\r?\n/).filter(Boolean)
  }
  return lines
}

async function fetchDockerLogsTail(containerId, maxLines = 200) {
  const inspect = await dockerGetJson(`/containers/${containerId}/json`, 2500)
  const isTty = Boolean(inspect?.Config?.Tty)
  return new Promise((resolve) => {
    const req = http.get(
      {
        socketPath: DOCKER_SOCK,
        path: `/containers/${containerId}/logs?stdout=1&stderr=1&timestamps=1&tail=${maxLines}`,
        timeout: 5000,
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          resolve(decodeDockerLogPayload(Buffer.concat(chunks), isTty))
        })
      },
    )
    req.on('timeout', () => {
      req.destroy()
      resolve(['[monitor] Docker logs timeout'])
    })
    req.on('error', (err) => resolve([`[monitor] Docker logs error: ${err.message}`]))
  })
}

async function readLogTail(sourceId, maxLines = 200) {
  const safeLines = Math.max(10, Math.min(1000, Number(maxLines) || 200))
  const { byId } = await buildLogCatalog()
  const entry = byId.get(sourceId)
  if (!entry) return { ok: false, error: 'Log source not found' }

  if (entry.type === 'file') {
    const { lines } = await readLastFileLines(entry.path, safeLines)
    return { ok: true, source: entry, lines }
  }

  if (entry.type === 'systemd') {
    const lines = await new Promise((resolve) => {
      execFile(
        'journalctl',
        ['-u', entry.unit, '-n', String(safeLines), '--no-pager', '-o', 'short-iso'],
        { timeout: 5000, maxBuffer: 4 * 1024 * 1024 },
        (err, stdout, stderr) => {
          if (err && !stdout) {
            resolve([`[monitor] journalctl error: ${stderr || err.message}`])
            return
          }
          resolve(String(stdout || '').split(/\r?\n/).filter(Boolean))
        },
      )
    })
    return { ok: true, source: entry, lines }
  }

  if (entry.type === 'docker') {
    const lines = await fetchDockerLogsTail(entry.containerId, safeLines)
    return { ok: true, source: entry, lines }
  }

  return { ok: false, error: 'Unsupported log source' }
}

async function openLogStream(req, res, sourceId, initialLines = 120) {
  const safeLines = Math.max(10, Math.min(500, Number(initialLines) || 120))
  const { byId } = await buildLogCatalog()
  const entry = byId.get(sourceId)
  if (!entry) {
    res.writeHead(404, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Log source not found' }))
    return
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })

  const sendEvent = (eventName, payload) => {
    if (res.writableEnded) return
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`)
  }

  sendEvent('meta', {
    id: entry.id,
    label: entry.label,
    group: entry.group,
    type: entry.type,
  })

  const keepalive = setInterval(() => {
    if (!res.writableEnded) res.write(': ping\n\n')
  }, 15000)

  let cleanup = () => {}

  if (entry.type === 'systemd') {
    const child = spawn('journalctl', [
      '-u',
      entry.unit,
      '-n',
      String(safeLines),
      '-f',
      '--no-pager',
      '-o',
      'short-iso',
    ])
    let remainder = ''
    let initSent = false
    let initTimer = setTimeout(() => {
      initSent = true
    }, 500)

    const flushText = (text) => {
      const combined = remainder + text
      const parts = combined.split(/\r?\n/)
      remainder = parts.pop() || ''
      const clean = parts.filter(Boolean)
      if (clean.length > 0) {
        sendEvent(initSent ? 'lines' : 'init', { lines: clean })
        initSent = true
      }
    }

    child.stdout.on('data', (d) => flushText(d.toString('utf8')))
    child.stderr.on('data', (d) => {
      const msg = d.toString('utf8').trim()
      if (msg) sendEvent('lines', { lines: [`[stderr] ${msg}`] })
    })
    child.on('close', (code) => {
      sendEvent('status', { message: `Stream ended (code ${code})` })
    })
    cleanup = () => {
      clearTimeout(initTimer)
      if (!child.killed) child.kill('SIGTERM')
    }
  } else if (entry.type === 'docker') {
    const inspect = await dockerGetJson(`/containers/${entry.containerId}/json`, 2500)
    const isTty = Boolean(inspect?.Config?.Tty)
    let bufAcc = Buffer.alloc(0)
    let initSent = false
    const streamReq = http.get({
      socketPath: DOCKER_SOCK,
      path: `/containers/${entry.containerId}/logs?stdout=1&stderr=1&follow=1&timestamps=1&tail=${safeLines}`,
    })
    streamReq.on('response', (streamRes) => {
      streamRes.on('data', (chunk) => {
        if (isTty) {
          const text = Buffer.concat([bufAcc, chunk]).toString('utf8')
          const parts = text.split(/\r?\n/)
          bufAcc = Buffer.from(parts.pop() || '', 'utf8')
          const clean = parts.filter(Boolean)
          if (clean.length > 0) {
            sendEvent(initSent ? 'lines' : 'init', { lines: clean })
            initSent = true
          }
          return
        }
        bufAcc = Buffer.concat([bufAcc, chunk])
        const out = []
        while (bufAcc.length >= 8) {
          const frameLen = bufAcc.readUInt32BE(4)
          if (bufAcc.length < 8 + frameLen) break
          const payload = bufAcc.slice(8, 8 + frameLen).toString('utf8')
          for (const ln of payload.split(/\r?\n/)) {
            if (ln) out.push(ln)
          }
          bufAcc = bufAcc.slice(8 + frameLen)
        }
        if (out.length > 0) {
          sendEvent(initSent ? 'lines' : 'init', { lines: out })
          initSent = true
        }
      })
      streamRes.on('end', () => {
        sendEvent('status', { message: 'Container log stream closed' })
      })
    })
    streamReq.on('error', (err) => {
      sendEvent('lines', { lines: [`[monitor] Docker stream error: ${err.message}`] })
    })
    cleanup = () => {
      streamReq.destroy()
    }
  } else if (entry.type === 'file') {
    const initial = await readLastFileLines(entry.path, safeLines)
    let offset = initial.size
    sendEvent('init', { lines: initial.lines })

    const timer = setInterval(() => {
      try {
        const stat = fs.statSync(entry.path)
        if (stat.size < offset) {
          offset = 0
          sendEvent('lines', { lines: ['--- Log rotated / truncated ---'] })
        }
        if (stat.size > offset) {
          const toRead = Math.min(stat.size - offset, 256 * 1024)
          const fd = fs.openSync(entry.path, 'r')
          try {
            const buf = Buffer.allocUnsafe(toRead)
            const n = fs.readSync(fd, buf, 0, toRead, offset)
            offset += n
            const lines = buf.slice(0, n).toString('utf8').split(/\r?\n/).filter(Boolean)
            if (lines.length > 0) {
              sendEvent('lines', { lines })
            }
          } finally {
            fs.closeSync(fd)
          }
        }
      } catch (err) {
        sendEvent('lines', { lines: [`[monitor] File watch error: ${err.message}`] })
      }
    }, 700)

    cleanup = () => {
      clearInterval(timer)
    }
  }

  req.on('close', () => {
    clearInterval(keepalive)
    cleanup()
    if (!res.writableEnded) res.end()
  })
}

module.exports = {
  buildLogCatalog,
  readLogTail,
  openLogStream,
}
