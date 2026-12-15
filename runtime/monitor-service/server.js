const fs = require('fs')
const http = require('http')
const path = require('path')
const { URL } = require('url')
const {
  SESSION_TTL_MS,
  getAuthConfig,
  safeEqual,
  signSession,
  getAuthenticatedUser,
  getClientIp,
  checkRateLimit,
  recordFailedLogin,
  clearFailedLogin,
  buildCookieHeader,
} = require('./lib/auth')
const {
  getSystemStats,
  getCachedWebsites,
  refreshWebsites,
  getCachedDockerContainers,
  getSystemdServices,
  getTopProcesses,
  getMusicStackTelemetry,
  startBackgroundCollectors,
} = require('./lib/collectors')
const {
  buildLogCatalog,
  readLogTail,
  openLogStream,
} = require('./lib/logStreamer')

const SERVICE_DIR = __dirname
const PUBLIC_DIR = path.join(SERVICE_DIR, 'public')
const AUTH_CFG = getAuthConfig(SERVICE_DIR)
const HOST = process.env.MONITOR_HOST || '127.0.0.1'
const PORT = Number(process.env.MONITOR_PORT || 4539)

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  })
  res.end(JSON.stringify(payload))
}

function readJsonBody(req, maxBytes = 16 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > maxBytes) {
        reject(new Error('Body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? JSON.parse(text) : {})
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}

function buildAlerts({ system, websites, docker, failedUnits, musicStack }) {
  const alerts = []
  if ((system?.memory?.usedPercent || 0) >= 90) {
    alerts.push({
      severity: 'critical',
      category: 'System',
      title: `RAM usage high (${system.memory.usedPercent}%)`,
      detail: 'Available memory is below 10%.',
    })
  }
  for (const d of system?.disks || []) {
    if (d.usedPercent >= 88) {
      alerts.push({
        severity: d.usedPercent >= 95 ? 'critical' : 'warning',
        category: 'Disk',
        title: `Disk ${d.target} almost full (${d.usedPercent}%)`,
        detail: `${d.source} (${d.fstype})`,
      })
    }
  }
  for (const unit of failedUnits || []) {
    alerts.push({
      severity: 'critical',
      category: 'Systemd',
      title: `Service failed: ${unit}`,
      detail: 'Inspect journalctl live log for details.',
      logSourceId: `systemd:${unit}`,
    })
  }
  for (const c of docker || []) {
    if (c.state !== 'running') {
      alerts.push({
        severity: 'warning',
        category: 'Docker',
        title: `Container ${c.name} is ${c.state}`,
        detail: c.status,
        logSourceId: `docker:${c.name}`,
      })
    }
  }
  for (const w of websites || []) {
    if (!w.probe?.ok) {
      alerts.push({
        severity: 'critical',
        category: 'Website',
        title: `${w.primaryDomain} unreachable or error`,
        detail: w.probe?.error || `HTTP ${w.probe?.statusCode || 0}`,
        logSourceId: 'file:nginx-error',
      })
    }
  }
  if ((musicStack?.ytmQueue?.error || 0) > 0) {
    alerts.push({
      severity: 'warning',
      category: 'YTm3',
      title: `${musicStack.ytmQueue.error} YouTube download job failed`,
      detail: musicStack.ytmQueue.recentErrors?.[0]?.error || 'Check ytm3 log',
      logSourceId: 'systemd:ytm3.service',
    })
  }
  return alerts
}

async function handleOverview(req, res, searchParams) {
  const forceWebRefresh = searchParams.get('refresh') === '1'
  const [system, websites, systemdData, musicStack, processes] = await Promise.all([
    getSystemStats(),
    forceWebRefresh || !getCachedWebsites().length
      ? refreshWebsites()
      : Promise.resolve(getCachedWebsites()),
    getSystemdServices(),
    getMusicStackTelemetry(),
    getTopProcesses(30),
  ])
  const docker = getCachedDockerContainers()
  const alerts = buildAlerts({
    system,
    websites,
    docker,
    failedUnits: systemdData.failedUnits,
    musicStack,
  })
  sendJson(res, 200, {
    readOnly: true,
    system,
    websites,
    docker,
    systemd: systemdData.services,
    failedUnits: systemdData.failedUnits,
    musicStack,
    processes,
    alerts,
  })
}

function serveStatic(req, res, pathname) {
  const cleanRel = pathname === '/' ? '/index.html' : pathname
  const targetPath = path.normalize(path.join(PUBLIC_DIR, cleanRel))
  if (!targetPath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' })
    return
  }
  let finalPath = targetPath
  if (!fs.existsSync(finalPath) || fs.statSync(finalPath).isDirectory()) {
    finalPath = path.join(PUBLIC_DIR, 'index.html')
  }
  const ext = path.extname(finalPath)
  const contentType = MIME_TYPES[ext] || 'application/octet-stream'
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
    'X-Content-Type-Options': 'nosniff',
  })
  fs.createReadStream(finalPath).pipe(res)
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
    const pathname = parsedUrl.pathname

    if (pathname === '/health') {
      sendJson(res, 200, { ok: true, service: 'monitor-service', readOnly: true })
      return
    }

    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const user = getAuthenticatedUser(req, AUTH_CFG)
      sendJson(res, 200, {
        authenticated: Boolean(user),
        username: user?.u || null,
        configured: Boolean(AUTH_CFG.password),
      })
      return
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      if (!AUTH_CFG.password) {
        sendJson(res, 503, { error: 'Monitor credentials are not configured on server' })
        return
      }
      const ip = getClientIp(req)
      const rl = checkRateLimit(ip)
      if (!rl.allowed) {
        sendJson(res, 429, { error: 'Terlalu banyak percobaan login. Coba lagi 10 menit.' })
        return
      }
      const body = await readJsonBody(req)
      const okUser = safeEqual(body.username || '', AUTH_CFG.username)
      const okPass = safeEqual(body.password || '', AUTH_CFG.password)
      if (!okUser || !okPass) {
        recordFailedLogin(ip)
        sendJson(res, 401, { error: 'Username atau password salah' })
        return
      }
      clearFailedLogin(ip)
      const token = signSession(AUTH_CFG.username, AUTH_CFG.secret)
      sendJson(
        res,
        200,
        { authenticated: true, username: AUTH_CFG.username },
        { 'Set-Cookie': buildCookieHeader(token, req, Math.floor(SESSION_TTL_MS / 1000)) },
      )
      return
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      sendJson(
        res,
        200,
        { authenticated: false },
        { 'Set-Cookie': buildCookieHeader('', req, 0) },
      )
      return
    }

    if (pathname.startsWith('/api/')) {
      const user = getAuthenticatedUser(req, AUTH_CFG)
      if (!user) {
        sendJson(res, 401, { error: 'Authentication required' })
        return
      }
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'Read-only mode: only GET endpoints are allowed' })
        return
      }

      if (pathname === '/api/overview') {
        await handleOverview(req, res, parsedUrl.searchParams)
        return
      }
      if (pathname === '/api/logs/sources') {
        const { catalog } = await buildLogCatalog()
        sendJson(res, 200, {
          sources: catalog.map(({ id, type, group, label }) => ({
            id,
            type,
            group,
            label,
          })),
        })
        return
      }
      if (pathname === '/api/logs/tail') {
        const sourceId = parsedUrl.searchParams.get('source') || ''
        const lines = Number(parsedUrl.searchParams.get('lines') || 200)
        const result = await readLogTail(sourceId, lines)
        if (!result.ok) {
          sendJson(res, 404, { error: result.error })
          return
        }
        sendJson(res, 200, {
          source: {
            id: result.source.id,
            type: result.source.type,
            group: result.source.group,
            label: result.source.label,
          },
          lines: result.lines,
        })
        return
      }
      if (pathname === '/api/logs/stream') {
        const sourceId = parsedUrl.searchParams.get('source') || ''
        const lines = Number(parsedUrl.searchParams.get('lines') || 120)
        await openLogStream(req, res, sourceId, lines)
        return
      }

      sendJson(res, 404, { error: 'Not found' })
      return
    }

    serveStatic(req, res, pathname)
  } catch (err) {
    if (!res.headersSent) {
      sendJson(res, 500, { error: err.message || 'Internal error' })
    }
  }
})

startBackgroundCollectors()

server.listen(PORT, HOST, () => {
  // eslint-disable-next-line no-console
  console.log(`Sevencols Monitor (read-only) listening on http://${HOST}:${PORT}`)
})
