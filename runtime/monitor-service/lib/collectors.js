const { execFile } = require('child_process')
const fs = require('fs')
const http = require('http')
const net = require('net')
const os = require('os')
const path = require('path')

const DOCKER_SOCK = '/var/run/docker.sock'
const NGINX_SITES_DIR = '/etc/nginx/sites-enabled'
const APACHE_SITES_DIR = '/etc/apache2/sites-enabled'

const PRIORITY_SERVICES = [
  'navidrome.service',
  'ytm3.service',
  'ysearch.service',
  'connect.service',
  'sso.service',
  'announcer.service',
  'monitor.service',
  'nginx.service',
  'apache2.service',
  'mariadb.service',
  'php8.3-fpm.service',
  'php8.2-fpm.service',
  'docker.service',
  'containerd.service',
  'pm2-root.service',
  'casaos.service',
  'casaos-gateway.service',
  'casaos-app-management.service',
  'rclone.service',
  'smbd.service',
  'ssh.service',
  'cron.service',
]

function execFileAsync(cmd, args, timeoutMs = 4000) {
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          code: err?.code ?? 0,
          stdout: String(stdout || ''),
          stderr: String(stderr || ''),
        })
      },
    )
  })
}

function dockerGetJson(apiPath, timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (!fs.existsSync(DOCKER_SOCK)) {
      resolve(null)
      return
    }
    const req = http.get(
      { socketPath: DOCKER_SOCK, path: apiPath, timeout: timeoutMs },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          try {
            const text = Buffer.concat(chunks).toString('utf8')
            resolve(JSON.parse(text))
          } catch {
            resolve(null)
          }
        })
      },
    )
    req.on('timeout', () => {
      req.destroy()
      resolve(null)
    })
    req.on('error', () => resolve(null))
  })
}

function httpProbe(url, { hostHeader = '', timeoutMs = 3500 } = {}) {
  return new Promise((resolve) => {
    const start = Date.now()
    let settled = false
    const done = (result) => {
      if (settled) return
      settled = true
      resolve({ ...result, latencyMs: Date.now() - start })
    }
    try {
      const parsed = new URL(url)
      const headers = { 'User-Agent': 'SevencolsMonitor/1.0' }
      if (hostHeader) headers.Host = hostHeader
      const req = http.request(
        {
          hostname: parsed.hostname,
          port: parsed.port || 80,
          path: parsed.pathname + parsed.search,
          method: 'GET',
          headers,
          timeout: timeoutMs,
        },
        (res) => {
          res.on('data', () => {})
          res.on('end', () => {
            const status = res.statusCode || 0
            const healthy = status >= 200 && status < 500
            done({
              ok: healthy,
              statusCode: status,
              location: res.headers.location || '',
              error: status >= 500 ? `HTTP ${status}` : '',
            })
          })
        },
      )
      req.on('timeout', () => {
        req.destroy()
        done({ ok: false, statusCode: 0, error: 'Timeout' })
      })
      req.on('error', (err) => {
        done({ ok: false, statusCode: 0, error: err.code || err.message })
      })
      req.end()
    } catch (err) {
      done({ ok: false, statusCode: 0, error: err.message })
    }
  })
}

function tcpProbe(host, port, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const start = Date.now()
    const socket = new net.Socket()
    let settled = false
    const finish = (ok, error = '') => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve({ ok, latencyMs: Date.now() - start, error })
    }
    socket.setTimeout(timeoutMs)
    socket.on('connect', () => finish(true))
    socket.on('timeout', () => finish(false, 'Timeout'))
    socket.on('error', (err) => finish(false, err.code || err.message))
    socket.connect(port, host)
  })
}

// --- CPU & Network live deltas ---
let prevCpu = null
let cpuUsagePercent = 0
let prevNet = null
let netRates = { rxBps: 0, txBps: 0, iface: '' }

function readProcStat() {
  try {
    const line = fs.readFileSync('/proc/stat', 'utf8').split('\n')[0]
    const parts = line.trim().split(/\s+/).slice(1).map(Number)
    const idle = (parts[3] || 0) + (parts[4] || 0)
    const total = parts.reduce((acc, n) => acc + (n || 0), 0)
    return { idle, total }
  } catch {
    return null
  }
}

function readProcNetDev() {
  try {
    const lines = fs.readFileSync('/proc/net/dev', 'utf8').split('\n').slice(2)
    let rx = 0
    let tx = 0
    const activeIfaces = []
    for (const raw of lines) {
      const line = raw.trim()
      if (!line) continue
      const colon = line.indexOf(':')
      if (colon <= 0) continue
      const iface = line.slice(0, colon).trim()
      if (iface === 'lo' || iface.startsWith('veth') || iface.startsWith('br-') || iface.startsWith('docker')) {
        continue
      }
      const cols = line.slice(colon + 1).trim().split(/\s+/).map(Number)
      rx += cols[0] || 0
      tx += cols[8] || 0
      if ((cols[0] || 0) > 0 || (cols[8] || 0) > 0) activeIfaces.push(iface)
    }
    return { rx, tx, ts: Date.now(), iface: activeIfaces.join(', ') }
  } catch {
    return null
  }
}

function sampleCpuAndNet() {
  const curCpu = readProcStat()
  if (curCpu && prevCpu) {
    const diffTotal = curCpu.total - prevCpu.total
    const diffIdle = curCpu.idle - prevCpu.idle
    if (diffTotal > 0) {
      cpuUsagePercent = Number((((diffTotal - diffIdle) / diffTotal) * 100).toFixed(1))
    }
  }
  prevCpu = curCpu

  const curNet = readProcNetDev()
  if (curNet && prevNet) {
    const dt = (curNet.ts - prevNet.ts) / 1000
    if (dt > 0) {
      netRates = {
        rxBps: Math.max(0, Math.round((curNet.rx - prevNet.rx) / dt)),
        txBps: Math.max(0, Math.round((curNet.tx - prevNet.tx) / dt)),
        iface: curNet.iface,
      }
    }
  }
  prevNet = curNet
}

function readMemInfo() {
  try {
    const raw = fs.readFileSync('/proc/meminfo', 'utf8')
    const map = {}
    for (const line of raw.split('\n')) {
      const m = line.match(/^([A-Za-z0-9_()]+):\s+(\d+)\s+kB/)
      if (m) map[m[1]] = Number(m[2]) * 1024
    }
    const total = map.MemTotal || os.totalmem()
    const available = map.MemAvailable || os.freemem()
    const used = Math.max(0, total - available)
    const swapTotal = map.SwapTotal || 0
    const swapFree = map.SwapFree || 0
    return {
      totalBytes: total,
      availableBytes: available,
      usedBytes: used,
      usedPercent: total > 0 ? Number(((used / total) * 100).toFixed(1)) : 0,
      cachedBytes: (map.Cached || 0) + (map.Buffers || 0),
      swapTotalBytes: swapTotal,
      swapUsedBytes: Math.max(0, swapTotal - swapFree),
    }
  } catch {
    const total = os.totalmem()
    const free = os.freemem()
    const used = total - free
    return {
      totalBytes: total,
      availableBytes: free,
      usedBytes: used,
      usedPercent: total > 0 ? Number(((used / total) * 100).toFixed(1)) : 0,
      cachedBytes: 0,
      swapTotalBytes: 0,
      swapUsedBytes: 0,
    }
}
}

async function readDiskMounts() {
  const res = await execFileAsync(
    'df',
    ['-B1', '-P', '-T', '-x', 'tmpfs', '-x', 'devtmpfs', '-x', 'squashfs', '-x', 'overlay'],
    3000,
  )
  if (!res.ok) return []
  const lines = res.stdout.trim().split('\n').slice(1)
  const seenTargets = new Set()
  const mounts = []
  for (const line of lines) {
    const parts = line.trim().split(/\s+/)
    if (parts.length < 7) continue
    const [source, fstype, sizeStr, usedStr, availStr, pcentStr, ...mountParts] = parts
    const target = mountParts.join(' ')
    if (seenTargets.has(target)) continue
    if (target.startsWith('/boot/efi') || target.startsWith('/snap')) continue
    seenTargets.add(target)
    const sizeBytes = Number(sizeStr) || 0
    if (sizeBytes <= 0) continue
    mounts.push({
      source,
      fstype,
      target,
      sizeBytes,
      usedBytes: Number(usedStr) || 0,
      availBytes: Number(availStr) || 0,
      usedPercent: parseInt(pcentStr, 10) || 0,
    })
  }
  return mounts
}

async function getSystemStats() {
  const cpus = os.cpus()
  const [mounts, loadAvg] = await Promise.all([readDiskMounts(), Promise.resolve(os.loadavg())])
  return {
    hostname: os.hostname(),
    platform: `${os.type()} ${os.release()} (${os.arch()})`,
    uptimeSeconds: Math.floor(os.uptime()),
    cpu: {
      model: cpus[0]?.model || 'CPU',
      cores: cpus.length,
      usagePercent: cpuUsagePercent,
      loadAvg: loadAvg.map((n) => Number(n.toFixed(2))),
    },
    memory: readMemInfo(),
    network: netRates,
    disks: mounts,
    sampledAt: new Date().toISOString(),
  }
}

// --- Nginx & Apache vhost parsing + health probe cache ---
function stripComments(text) {
  return text
    .split('\n')
    .map((line) => line.replace(/#.*$/, ''))
    .join('\n')
}

function splitNginxServerBlocks(content) {
  const clean = stripComments(content)
  const blocks = []
  let idx = 0
  while (idx < clean.length) {
    const match = clean.slice(idx).search(/\bserver\s*\{/)
    if (match === -1) break
    const braceStart = clean.indexOf('{', idx + match)
    if (braceStart === -1) break
    let depth = 0
    let end = braceStart
    for (; end < clean.length; end++) {
      if (clean[end] === '{') depth += 1
      else if (clean[end] === '}') {
        depth -= 1
        if (depth === 0) break
      }
    }
    blocks.push(clean.slice(braceStart + 1, end))
    idx = end + 1
  }
  return blocks
}

function findLaravelLogsNearRoot(rootDir) {
  if (!rootDir) return []
  const candidates = [
    path.join(rootDir, 'storage', 'logs'),
    path.join(path.dirname(rootDir), 'storage', 'logs'),
  ]
  const found = []
  const seen = new Set()
  for (const dir of candidates) {
    if (seen.has(dir)) continue
    seen.add(dir)
    try {
      if (!fs.existsSync(dir)) continue
      const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.log'))
        .map((f) => {
          const full = path.join(dir, f)
          const st = fs.statSync(full)
          return { name: f, path: full, size: st.size, mtimeMs: st.mtimeMs }
        })
        .sort((a, b) => b.mtimeMs - a.mtimeMs)
      if (files.length > 0) {
        found.push(...files.slice(0, 2))
      }
    } catch {
      // Ignore permission errors
    }
  }
  return found
}

function discoverNginxSites() {
  const sites = []
  if (!fs.existsSync(NGINX_SITES_DIR)) return sites
  let files = []
  try {
    files = fs.readdirSync(NGINX_SITES_DIR).sort()
  } catch {
    return sites
  }
  for (const file of files) {
    const fullPath = path.join(NGINX_SITES_DIR, file)
    let raw = ''
    try {
      raw = fs.readFileSync(fullPath, 'utf8')
    } catch {
      continue
    }
    const blocks = splitNginxServerBlocks(raw)
    blocks.forEach((block, blockIdx) => {
      const serverNameMatch = block.match(/\bserver_name\s+([^;]+);/)
      if (!serverNameMatch) return
      const domains = serverNameMatch[1]
        .trim()
        .split(/\s+/)
        .filter((d) => d && d !== '_' && d !== 'localhost')
      if (domains.length === 0) return

      const listenMatch = block.match(/\blisten\s+(?:\[::\]:)?(\d+)/)
      const listenPort = listenMatch ? Number(listenMatch[1]) : 80
      const rootMatch = block.match(/\broot\s+([^;]+);/)
      const rootDir = rootMatch ? rootMatch[1].trim() : ''
      const proxyMatches = [...block.matchAll(/\bproxy_pass\s+([^;]+);/g)].map((m) =>
        m[1].trim(),
      )
      const phpMatch = block.match(/\bfastcgi_pass\s+([^;]+);/)
      const errorLogMatch = block.match(/\berror_log\s+([^\s;]+)/)
      const accessLogMatch = block.match(/\baccess_log\s+([^\s;]+)/)

      let stack = 'Static'
      let target = rootDir || '-'
      if (proxyMatches.length > 0) {
        stack = 'Reverse Proxy'
        target = [...new Set(proxyMatches)].join(', ')
      } else if (phpMatch) {
        const sock = phpMatch[1].trim()
        const ver = sock.match(/php(\d+\.\d+)/)
        stack = ver ? `PHP ${ver[1]}` : 'PHP-FPM'
        target = sock
      }

      const appLogs = findLaravelLogsNearRoot(rootDir)
      const customLogs = []
      if (errorLogMatch && errorLogMatch[1] !== 'off' && fs.existsSync(errorLogMatch[1])) {
        customLogs.push({ label: `${domains[0]} Nginx Error`, path: errorLogMatch[1] })
      }
      if (accessLogMatch && accessLogMatch[1] !== 'off' && fs.existsSync(accessLogMatch[1])) {
        customLogs.push({ label: `${domains[0]} Nginx Access`, path: accessLogMatch[1] })
      }
      for (const lg of appLogs) {
        customLogs.push({
          label: `${domains[0]} (${lg.name})`,
          path: lg.path,
          size: lg.size,
        })
      }

      sites.push({
        id: `nginx:${file}:${blockIdx}`,
        server: 'nginx',
        configName: file,
        primaryDomain: domains[0],
        domains,
        listenPort,
        rootDir,
        stack,
        target,
        appLogs: customLogs,
      })
    })
  }
  return sites
}

function discoverApacheSites() {
  const sites = []
  if (!fs.existsSync(APACHE_SITES_DIR)) return sites
  let files = []
  try {
    files = fs.readdirSync(APACHE_SITES_DIR).sort()
  } catch {
    return sites
  }
  for (const file of files) {
    const fullPath = path.join(APACHE_SITES_DIR, file)
    let raw = ''
    try {
      raw = fs.readFileSync(fullPath, 'utf8')
    } catch {
      continue
    }
    const clean = stripComments(raw)
    const portMatch = clean.match(/<VirtualHost\s+[^:>]*:(\d+)\s*>/i)
    const listenPort = portMatch ? Number(portMatch[1]) : 80
    const serverNameMatch = clean.match(/\bServerName\s+(\S+)/i)
    const rootMatch = clean.match(/\bDocumentRoot\s+(\S+)/i)
    const proxyMatches = [...clean.matchAll(/\bProxyPass\s+\S+\s+(\S+)/gi)].map((m) =>
      m[1].trim(),
    )
    const errorLogMatch = clean.match(/\bErrorLog\s+(\S+)/i)
    const customLogMatch = clean.match(/\bCustomLog\s+(\S+)/i)

    const resolveApacheLog = (p) =>
      p ? p.replace(/\$\{APACHE_LOG_DIR\}/g, '/var/log/apache2') : ''

    const domain =
      serverNameMatch?.[1] ||
      (file === 'navidrome.conf' ? 'music.sevencols.com' : `apache:${listenPort}`)
    const rootDir = rootMatch?.[1] || ''
    const customLogs = []
    const errLog = resolveApacheLog(errorLogMatch?.[1])
    const accLog = resolveApacheLog(customLogMatch?.[1])
    if (errLog && fs.existsSync(errLog)) {
      customLogs.push({ label: `${domain} Apache Error`, path: errLog })
    }
    if (accLog && fs.existsSync(accLog)) {
      customLogs.push({ label: `${domain} Apache Access`, path: accLog })
    }
    for (const lg of findLaravelLogsNearRoot(rootDir)) {
      customLogs.push({ label: `${domain} (${lg.name})`, path: lg.path, size: lg.size })
    }

    sites.push({
      id: `apache:${file}`,
      server: 'apache2',
      configName: file,
      primaryDomain: domain,
      domains: [domain],
      listenPort,
      rootDir,
      stack: proxyMatches.length ? 'Apache + Proxy' : 'Apache',
      target: proxyMatches.length ? [...new Set(proxyMatches)].join(', ') : rootDir || '-',
      appLogs: customLogs,
    })
  }
  return sites
}

let cachedWebsites = []
let refreshWebsitesPromise = null

function seedWebsitesIfEmpty() {
  if (cachedWebsites.length > 0) return
  cachedWebsites = [...discoverNginxSites(), ...discoverApacheSites()].map((site) => ({
    ...site,
    probe: { ok: true, statusCode: 0, latencyMs: 0, pending: true },
    checkedAt: null,
  }))
}

async function refreshWebsites() {
  if (refreshWebsitesPromise) return refreshWebsitesPromise
  seedWebsitesIfEmpty()
  refreshWebsitesPromise = (async () => {
    try {
      const discovered = [...discoverNginxSites(), ...discoverApacheSites()]
      const results = await Promise.all(
        discovered.map(async (site) => {
          const isInternalHost = site.primaryDomain.startsWith('apache:')
          const probe = await httpProbe(`http://127.0.0.1:${site.listenPort}/`, {
            hostHeader: isInternalHost ? '' : site.primaryDomain,
            timeoutMs: 2500,
          })
          return {
            ...site,
            probe,
            checkedAt: new Date().toISOString(),
          }
        }),
      )
      cachedWebsites = results
      return results
    } finally {
      refreshWebsitesPromise = null
    }
  })()
  return refreshWebsitesPromise
}

function getCachedWebsites() {
  seedWebsitesIfEmpty()
  return cachedWebsites
}

// --- Docker containers + cached CPU/Mem stats ---
let cachedContainers = []
let refreshingDocker = false

function calcDockerCpuPercent(stats) {
  const cpuDelta =
    (stats?.cpu_stats?.cpu_usage?.total_usage || 0) -
    (stats?.precpu_stats?.cpu_usage?.total_usage || 0)
  const sysDelta =
    (stats?.cpu_stats?.system_cpu_usage || 0) -
    (stats?.precpu_stats?.system_cpu_usage || 0)
  const onlineCpus =
    stats?.cpu_stats?.online_cpus ||
    stats?.cpu_stats?.cpu_usage?.percpu_usage?.length ||
    1
  if (cpuDelta > 0 && sysDelta > 0) {
    return Number(((cpuDelta / sysDelta) * onlineCpus * 100).toFixed(2))
  }
  return 0
}

async function refreshDockerContainers() {
  if (refreshingDocker) return cachedContainers
  refreshingDocker = true
  try {
    const list = await dockerGetJson('/containers/json?all=true', 4000)
    if (!Array.isArray(list)) {
      cachedContainers = []
      return cachedContainers
    }
    const detailed = await Promise.all(
      list.map(async (c) => {
        const id = c.Id
        const name = (c.Names?.[0] || id.slice(0, 12)).replace(/^\//, '')
        const ports = (c.Ports || [])
          .filter((p) => p.PublicPort)
          .map((p) => `${p.PublicPort}->${p.PrivatePort}/${p.Type}`)
        let cpuPercent = 0
        let memUsedBytes = 0
        let memLimitBytes = 0
        let memPercent = 0
        if (c.State === 'running') {
          const stats = await dockerGetJson(`/containers/${id}/stats?stream=false`, 4500)
          if (stats) {
            cpuPercent = calcDockerCpuPercent(stats)
            const cacheBytes = stats.memory_stats?.stats?.inactive_file || stats.memory_stats?.stats?.cache || 0
            memUsedBytes = Math.max(0, (stats.memory_stats?.usage || 0) - cacheBytes)
            memLimitBytes = stats.memory_stats?.limit || 0
            memPercent =
              memLimitBytes > 0
                ? Number(((memUsedBytes / memLimitBytes) * 100).toFixed(1))
                : 0
          }
        }
        return {
          id,
          shortId: id.slice(0, 12),
          name,
          image: c.Image,
          state: c.State,
          status: c.Status,
          created: c.Created,
          ports: [...new Set(ports)],
          cpuPercent,
          memUsedBytes,
          memLimitBytes,
          memPercent,
        }
      }),
    )
    detailed.sort((a, b) => a.name.localeCompare(b.name))
    cachedContainers = detailed
    return detailed
  } finally {
    refreshingDocker = false
  }
}

function getCachedDockerContainers() {
  return cachedContainers
}

// --- Systemd services ---
function parseSystemctlShowBlocks(raw) {
  const blocks = raw.trim().split(/\n{2,}/)
  const services = []
  for (const block of blocks) {
    if (!block.trim()) continue
    const map = {}
    for (const line of block.split('\n')) {
      const eq = line.indexOf('=')
      if (eq <= 0) continue
      map[line.slice(0, eq)] = line.slice(eq + 1)
    }
    if (!map.Id) continue
    const memRaw = Number(map.MemoryCurrent)
    const memoryBytes =
      Number.isFinite(memRaw) && memRaw > 0 && memRaw < 1e15 ? memRaw : 0
    services.push({
      unit: map.Id,
      name: map.Id.replace(/\.service$/, ''),
      description: map.Description || map.Id,
      loadState: map.LoadState || 'unknown',
      activeState: map.ActiveState || 'unknown',
      subState: map.SubState || 'unknown',
      mainPid: Number(map.MainPID) || 0,
      memoryBytes,
      restarts: Number(map.NRestarts) || 0,
      startedAt: map.ExecMainStartTimestamp || '',
    })
  }
  return services
}

async function getSystemdServices() {
  const listRes = await execFileAsync(
    'systemctl',
    ['list-units', '--type=service', '--all', '--no-pager', '--plain', '--no-legend'],
    4000,
  )
  const units = new Set(PRIORITY_SERVICES)
  const failedUnits = []
  if (listRes.ok) {
    for (const line of listRes.stdout.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const cols = trimmed.split(/\s+/)
      const unit = cols[0]
      const active = cols[2]
      if (!unit || !unit.endsWith('.service')) continue
      if (active === 'failed') {
        failedUnits.push(unit)
        units.add(unit)
      }
    }
  }

  const showRes = await execFileAsync(
    'systemctl',
    [
      'show',
      ...units,
      '--property=Id,Description,LoadState,ActiveState,SubState,MainPID,MemoryCurrent,NRestarts,ExecMainStartTimestamp',
    ],
    4000,
  )
  if (!showRes.ok) return { services: [], failedUnits }
  const parsed = parseSystemctlShowBlocks(showRes.stdout).filter(
    (s) => s.loadState !== 'not-found',
  )
  const orderIndex = new Map(PRIORITY_SERVICES.map((u, idx) => [u, idx]))
  parsed.sort((a, b) => {
    const ia = orderIndex.has(a.unit) ? orderIndex.get(a.unit) : 999
    const ib = orderIndex.has(b.unit) ? orderIndex.get(b.unit) : 999
    if (ia !== ib) return ia - ib
    return a.name.localeCompare(b.name)
  })
  return { services: parsed, failedUnits }
}

// --- Top Processes (covers PM2, OpenClaw, Node, Python, MariaDB, etc.) ---
async function getTopProcesses(limit = 30) {
  const res = await execFileAsync(
    'ps',
    ['-eo', 'pid,ppid,user,pcpu,pmem,rss,etimes,comm,args', '--sort=-rss'],
    3000,
  )
  if (!res.ok) return []
  const lines = res.stdout.trim().split('\n').slice(1, limit + 1)
  const procs = []
  for (const line of lines) {
    const m = line
      .trim()
      .match(/^(\d+)\s+(\d+)\s+(\S+)\s+([\d.]+)\s+([\d.]+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/)
    if (!m) continue
    procs.push({
      pid: Number(m[1]),
      ppid: Number(m[2]),
      user: m[3],
      cpuPercent: Number(m[4]),
      memPercent: Number(m[5]),
      rssBytes: Number(m[6]) * 1024,
      elapsedSec: Number(m[7]),
      comm: m[8],
      command: m[9],
    })
  }
  return procs
}

// --- Sevencols Music Stack app-level health ---
async function getMusicStackTelemetry() {
  const [navProbe, ytmStatus, ytmQueue, ysearchProbe, connectProbe, ssoProbe, announcerProbe] =
    await Promise.all([
      httpProbe('http://127.0.0.1:4533/rest/ping.view?f=json', { timeoutMs: 2500 }),
      httpProbe('http://127.0.0.1:5000/api/status', { timeoutMs: 2500 }),
      httpProbe('http://127.0.0.1:5000/api/queue', { timeoutMs: 2500 }),
      tcpProbe('127.0.0.1', 4534, 2000),
      tcpProbe('127.0.0.1', 4537, 2000),
      tcpProbe('127.0.0.1', 4538, 2000),
      tcpProbe('127.0.0.1', 4536, 2000),
    ])

  let ytmQueueSummary = {
    total: 0,
    active: 0,
    done: 0,
    error: 0,
    recentErrors: [],
  }
  if (ytmQueue.ok) {
    try {
      // Fetch full queue if JSON
      const fullQueue = await new Promise((resolve) => {
        http
          .get('http://127.0.0.1:5000/api/queue', { timeout: 2500 }, (res) => {
            const chunks = []
            res.on('data', (c) => chunks.push(c))
            res.on('end', () => {
              try {
                resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
              } catch {
                resolve(null)
              }
            })
          })
          .on('error', () => resolve(null))
      })
      const jobs = Array.isArray(fullQueue?.jobs)
        ? fullQueue.jobs
        : Array.isArray(fullQueue)
          ? fullQueue
          : []
      const activeStatuses = new Set(['queued', 'retrying', 'enriching', 'downloading', 'tagging'])
      ytmQueueSummary = {
        total: jobs.length,
        active: jobs.filter((j) => activeStatuses.has(j.status)).length,
        done: jobs.filter((j) => j.status === 'done').length,
        error: jobs.filter((j) => j.status === 'error').length,
        recentErrors: jobs
          .filter((j) => j.status === 'error' || j.status === 'retrying')
          .slice(0, 5)
          .map((j) => ({
            id: j.id,
            title: j.title || j.url,
            status: j.status,
            error: j.error || '',
          })),
      }
    } catch {
      // Ignore parse errors
    }
  }

  return {
    services: [
      {
        name: 'Navidrome',
        unit: 'navidrome.service',
        port: 4533,
        ok: navProbe.ok,
        latencyMs: navProbe.latencyMs,
        detail: navProbe.ok ? 'Subsonic API OK' : navProbe.error,
      },
      {
        name: 'YTm3 Downloader',
        unit: 'ytm3.service',
        port: 5000,
        ok: ytmStatus.ok,
        latencyMs: ytmStatus.latencyMs,
        detail: ytmStatus.ok
          ? `${ytmQueueSummary.active} aktif, ${ytmQueueSummary.done} selesai, ${ytmQueueSummary.error} gagal`
          : ytmStatus.error,
      },
      {
        name: 'YouTube Search',
        unit: 'ysearch.service',
        port: 4534,
        ok: ysearchProbe.ok,
        latencyMs: ysearchProbe.latencyMs,
        detail: ysearchProbe.ok ? 'Port 4534 listening' : ysearchProbe.error,
      },
      {
        name: 'Multi-Device Connect',
        unit: 'connect.service',
        port: 4537,
        ok: connectProbe.ok,
        latencyMs: connectProbe.latencyMs,
        detail: connectProbe.ok ? 'WebSocket hub listening' : connectProbe.error,
      },
      {
        name: 'SSO Bridge',
        unit: 'sso.service',
        port: 4538,
        ok: ssoProbe.ok,
        latencyMs: ssoProbe.latencyMs,
        detail: ssoProbe.ok ? 'SSO bridge listening' : ssoProbe.error,
      },
      {
        name: 'Voice Announcer',
        unit: 'announcer.service',
        port: 4536,
        ok: announcerProbe.ok,
        latencyMs: announcerProbe.latencyMs,
        detail: announcerProbe.ok ? 'TTS service listening' : announcerProbe.error,
      },
    ],
    ytmQueue: ytmQueueSummary,
  }
}

function startBackgroundCollectors() {
  sampleCpuAndNet()
  setInterval(sampleCpuAndNet, 2000)

  refreshWebsites()
  setInterval(refreshWebsites, 25000)

  refreshDockerContainers()
  setInterval(refreshDockerContainers, 10000)
}

module.exports = {
  DOCKER_SOCK,
  PRIORITY_SERVICES,
  execFileAsync,
  dockerGetJson,
  getSystemStats,
  getCachedWebsites,
  refreshWebsites,
  getCachedDockerContainers,
  refreshDockerContainers,
  getSystemdServices,
  getTopProcesses,
  getMusicStackTelemetry,
  startBackgroundCollectors,
}
