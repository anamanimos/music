const state = {
  activeTab: 'overview',
  overview: null,
  logSources: [],
  activeLogSource: 'file:nginx-error',
  logLines: [],
  logPaused: false,
  eventSource: null,
  pollTimer: null,
}

const el = (id) => document.getElementById(id)

function formatBytes(bytes) {
  const n = Number(bytes || 0)
  if (n <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let idx = 0
  let v = n
  while (v >= 1024 && idx < units.length - 1) {
    v /= 1024
    idx += 1
  }
  return `${v.toFixed(v >= 100 || idx === 0 ? 0 : 1)} ${units[idx]}`
}

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec || 0)))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function barColorClass(pct) {
  if (pct >= 90) return 'err'
  if (pct >= 75) return 'warn'
  return 'ok'
}

async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  if (res.status === 401) {
    showLogin()
    throw new Error('Unauthorized')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
  return data
}

function showLogin() {
  stopPolling()
  closeLogStream()
  el('appView').classList.add('hidden')
  el('loginView').classList.remove('hidden')
  setTimeout(() => el('loginPin')?.focus(), 50)
}

function showApp() {
  el('loginView').classList.add('hidden')
  el('appView').classList.remove('hidden')
}

function setActiveTab(tabName) {
  state.activeTab = tabName
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName)
  })
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `tab-${tabName}`)
  })
  const titles = {
    overview: 'Overview',
    websites: 'Websites (Nginx & Apache)',
    services: 'Systemd Services & Processes',
    docker: 'Docker Containers',
    logs: 'Live Log Viewer (Read-Only)',
  }
  el('pageTitle').textContent = titles[tabName] || 'Overview'
  document.querySelector('.sidebar')?.classList.remove('open')

  if (tabName === 'logs') {
    ensureLogSources().then(() => {
      if (!state.logPaused && !state.eventSource) {
        startLogStream(state.activeLogSource)
      }
    })
  }
}

function openLogForSource(sourceId) {
  state.activeLogSource = sourceId
  state.logPaused = false
  el('logPauseBtn').textContent = 'Pause Stream'
  setActiveTab('logs')
  ensureLogSources().then(() => {
    el('logSourceSelect').value = sourceId
    startLogStream(sourceId)
  })
}

function renderOverview(data) {
  state.overview = data
  const sys = data.system || {}
  const cpuPct = sys.cpu?.usagePercent ?? 0
  const mem = sys.memory || {}
  const rootDisk =
    (sys.disks || []).find((d) => d.target === '/') || (sys.disks || [])[0]
  const websites = data.websites || []
  const healthyWebs = websites.filter((w) => w.probe?.ok).length
  const docker = data.docker || []
  const runningDocker = docker.filter((c) => c.state === 'running').length
  const systemd = data.systemd || []
  const activeSvc = systemd.filter((s) => s.activeState === 'active').length

  el('sidebarHost').textContent = sys.hostname || '-'
  el('sidebarUptime').textContent = `Uptime: ${formatDuration(sys.uptimeSeconds)}`
  el('lastSyncText').textContent = `Update: ${new Date().toLocaleTimeString('id-ID')} • ${sys.platform || ''}`

  el('navWebCount').textContent = String(websites.length)
  el('navSvcCount').textContent = String(systemd.length)
  el('navDockerCount').textContent = String(docker.length)

  el('kpiCpu').textContent = `${cpuPct}%`
  el('kpiCpuSub').textContent = `${sys.cpu?.cores || 0} cores • load ${(sys.cpu?.loadAvg || []).join(' ')}`
  el('barCpu').style.width = `${Math.min(100, cpuPct)}%`
  el('barCpu').className = `bar-fill ${barColorClass(cpuPct)}`

  el('kpiRam').textContent = `${mem.usedPercent || 0}%`
  el('kpiRamSub').textContent = `${formatBytes(mem.usedBytes)} / ${formatBytes(mem.totalBytes)}`
  el('barRam').style.width = `${Math.min(100, mem.usedPercent || 0)}%`
  el('barRam').className = `bar-fill ${barColorClass(mem.usedPercent || 0)}`

  if (rootDisk) {
    el('kpiDisk').textContent = `${rootDisk.usedPercent}%`
    el('kpiDiskSub').textContent = `${formatBytes(rootDisk.usedBytes)} / ${formatBytes(rootDisk.sizeBytes)}`
    el('barDisk').style.width = `${Math.min(100, rootDisk.usedPercent)}%`
    el('barDisk').className = `bar-fill ${barColorClass(rootDisk.usedPercent)}`
  }

  el('kpiWeb').textContent = `${healthyWebs} / ${websites.length}`
  el('kpiWebSub').textContent =
    healthyWebs === websites.length ? 'Semua origin merespons OK' : `${websites.length - healthyWebs} bermasalah`

  el('kpiInfra').textContent = `${activeSvc}/${systemd.length} • ${runningDocker}/${docker.length}`
  el('kpiInfraSub').textContent = `${(data.failedUnits || []).length} failed systemd`

  el('kpiNet').textContent = `↓ ${formatBytes(sys.network?.rxBps)}/s`
  el('kpiNetSub').textContent = `↑ ${formatBytes(sys.network?.txBps)}/s (${sys.network?.iface || '-'})`

  // Alerts
  const alerts = data.alerts || []
  el('alertsBox').classList.toggle('hidden', alerts.length === 0)
  el('alertCountBadge').textContent = String(alerts.length)
  el('alertsList').innerHTML = alerts
    .map(
      (a) => `
      <div class="alert-item ${a.severity === 'warning' ? 'warning' : ''}">
        <div>
          <div class="alert-title">[${escapeHtml(a.category)}] ${escapeHtml(a.title)}</div>
          <div class="alert-detail">${escapeHtml(a.detail)}</div>
        </div>
        ${
          a.logSourceId
            ? `<button class="btn-sm" data-open-log="${escapeHtml(a.logSourceId)}">Log</button>`
            : ''
        }
      </div>`,
    )
    .join('')

  // Sevencols Music Stack
  const music = data.musicStack || {}
  const q = music.ytmQueue || {}
  el('ytmSummaryBadge').textContent = `YTm3 Queue: ${q.active || 0} aktif, ${q.done || 0} selesai, ${q.error || 0} gagal`
  el('musicGrid').innerHTML = (music.services || [])
    .map(
      (s) => `
      <div class="music-card">
        <div class="music-card-top">
          <strong>${escapeHtml(s.name)}</strong>
          <span class="badge ${s.ok ? 'ok' : 'err'} mono">${s.ok ? 'UP' : 'DOWN'} :${s.port}</span>
        </div>
        <div class="muted mono">${escapeHtml(s.detail)} (${s.latencyMs}ms)</div>
        <div>
          <button class="btn-sm" data-open-log="systemd:${escapeHtml(s.unit)}">Live Log</button>
        </div>
      </div>`,
    )
    .join('')

  const ytmErrs = q.recentErrors || []
  el('ytmErrorsBox').classList.toggle('hidden', ytmErrs.length === 0)
  el('ytmErrorsList').innerHTML = ytmErrs
    .map(
      (j) =>
        `<div class="muted mono" style="margin-bottom:4px;">• [${escapeHtml(j.status)}] ${escapeHtml(j.title)} — ${escapeHtml(j.error)}</div>`,
    )
    .join('')

  // Disks
  el('disksList').innerHTML = (sys.disks || [])
    .map(
      (d) => `
      <div class="disk-item">
        <div class="disk-row">
          <strong class="mono">${escapeHtml(d.target)}</strong>
          <span class="mono">${d.usedPercent}% (${formatBytes(d.usedBytes)} / ${formatBytes(d.sizeBytes)})</span>
        </div>
        <div class="bar-track"><div class="bar-fill ${barColorClass(d.usedPercent)}" style="width:${d.usedPercent}%"></div></div>
        <div class="muted mono" style="font-size:11px;margin-top:6px;">${escapeHtml(d.source)} • ${escapeHtml(d.fstype)} • Free ${formatBytes(d.availBytes)}</div>
      </div>`,
    )
    .join('')

  // Overview top procs
  el('overviewTopProcs').innerHTML = (data.processes || [])
    .slice(0, 8)
    .map(
      (p) => `
      <tr>
        <td class="mono">${p.pid}</td>
        <td class="mono">${escapeHtml(p.user)}</td>
        <td class="mono">${p.cpuPercent}%</td>
        <td class="mono">${formatBytes(p.rssBytes)}</td>
        <td class="cmd-cell mono" title="${escapeHtml(p.command)}">${escapeHtml(p.command)}</td>
      </tr>`,
    )
    .join('')

  renderWebsitesTable()
  renderServicesAndProcesses()
  renderDockerTable()
}

function renderWebsitesTable() {
  const data = state.overview
  if (!data) return
  const q = (el('webSearchInput').value || '').trim().toLowerCase()
  const rows = (data.websites || []).filter((w) => {
    if (!q) return true
    return (
      w.primaryDomain.toLowerCase().includes(q) ||
      w.stack.toLowerCase().includes(q) ||
      w.target.toLowerCase().includes(q)
    )
  })
  el('websitesTableBody').innerHTML = rows
    .map((w) => {
      const ok = w.probe?.ok
      const code = w.probe?.statusCode || 0
      const badgeCls = ok ? (code >= 400 ? 'warn' : 'ok') : 'err'
      const badgeLabel = ok ? `HTTP ${code}` : w.probe?.error || 'DOWN'
      const primaryLog =
        w.appLogs?.[0]?.path
          ? null
          : w.server === 'apache2'
            ? 'file:apache-navidrome-error'
            : 'file:nginx-error'
      return `
        <tr>
          <td><span class="badge ${badgeCls} mono">${escapeHtml(badgeLabel)}</span></td>
          <td>
            <div><strong>${escapeHtml(w.primaryDomain)}</strong></div>
            <div class="muted mono" style="font-size:11px;">${escapeHtml(w.server)} :${w.listenPort}</div>
          </td>
          <td class="mono">${escapeHtml(w.stack)}</td>
          <td class="cmd-cell mono" title="${escapeHtml(w.target)}">${escapeHtml(w.target)}</td>
          <td class="mono">${w.probe?.latencyMs ?? '-'} ms</td>
          <td>
            <button class="btn-sm" data-open-web-log="${escapeHtml(w.primaryDomain)}" data-fallback-log="${primaryLog || 'file:nginx-error'}">
              ${w.appLogs?.length ? `Logs (${w.appLogs.length})` : 'Web Log'}
            </button>
          </td>
        </tr>`
    })
    .join('')
}

function renderServicesAndProcesses() {
  const data = state.overview
  if (!data) return
  const q = (el('svcSearchInput').value || '').trim().toLowerCase()
  const svcs = (data.systemd || []).filter(
    (s) =>
      !q ||
      s.unit.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q),
  )
  el('systemdTableBody').innerHTML = svcs
    .map((s) => {
      const cls =
        s.activeState === 'active' ? 'ok' : s.activeState === 'failed' ? 'err' : 'warn'
      return `
        <tr>
          <td><span class="badge ${cls} mono">${escapeHtml(s.activeState)} (${escapeHtml(s.subState)})</span></td>
          <td>
            <div><strong>${escapeHtml(s.name)}</strong></div>
            <div class="muted" style="font-size:12px;">${escapeHtml(s.description)}</div>
          </td>
          <td class="mono">${s.mainPid || '-'}</td>
          <td class="mono">${s.memoryBytes ? formatBytes(s.memoryBytes) : '-'}</td>
          <td class="mono">${s.restarts}</td>
          <td><button class="btn-sm" data-open-log="systemd:${escapeHtml(s.unit)}">Live Log</button></td>
        </tr>`
    })
    .join('')

  el('processesTableBody').innerHTML = (data.processes || [])
    .map(
      (p) => `
      <tr>
        <td class="mono">${p.pid}</td>
        <td class="mono">${escapeHtml(p.user)}</td>
        <td class="mono">${p.cpuPercent}%</td>
        <td class="mono">${formatBytes(p.rssBytes)}</td>
        <td class="mono">${formatDuration(p.elapsedSec)}</td>
        <td class="cmd-cell mono" title="${escapeHtml(p.command)}">${escapeHtml(p.command)}</td>
      </tr>`,
    )
    .join('')
}

function renderDockerTable() {
  const data = state.overview
  if (!data) return
  const q = (el('dockerSearchInput').value || '').trim().toLowerCase()
  const list = (data.docker || []).filter(
    (c) => !q || c.name.toLowerCase().includes(q) || c.image.toLowerCase().includes(q),
  )
  el('dockerTableBody').innerHTML = list
    .map((c) => {
      const cls = c.state === 'running' ? 'ok' : 'err'
      return `
        <tr>
          <td><span class="badge ${cls} mono">${escapeHtml(c.state)}</span></td>
          <td>
            <div><strong>${escapeHtml(c.name)}</strong></div>
            <div class="muted mono" style="font-size:11px;">${escapeHtml(c.status)}</div>
          </td>
          <td class="cmd-cell mono" title="${escapeHtml(c.image)}">${escapeHtml(c.image)}</td>
          <td class="mono">${c.cpuPercent}%</td>
          <td class="mono">${c.memUsedBytes ? `${formatBytes(c.memUsedBytes)} (${c.memPercent}%)` : '-'}</td>
          <td class="cmd-cell mono">${escapeHtml((c.ports || []).join(', ') || '-')}</td>
          <td><button class="btn-sm" data-open-log="docker:${escapeHtml(c.name)}">Live Log</button></td>
        </tr>`
    })
    .join('')
}

// --- Live Logs ---
async function ensureLogSources() {
  if (state.logSources.length > 0) return
  const data = await apiJson('/api/logs/sources')
  state.logSources = data.sources || []
  const groups = new Map()
  for (const src of state.logSources) {
    if (!groups.has(src.group)) groups.set(src.group, [])
    groups.get(src.group).push(src)
  }
  const select = el('logSourceSelect')
  select.innerHTML = ''
  for (const [groupName, items] of groups.entries()) {
    const og = document.createElement('optgroup')
    og.label = groupName
    for (const item of items) {
      const opt = document.createElement('option')
      opt.value = item.id
      opt.textContent = item.label
      og.appendChild(opt)
    }
    select.appendChild(og)
  }
  if (!state.logSources.some((s) => s.id === state.activeLogSource) && state.logSources[0]) {
    state.activeLogSource = state.logSources[0].id
  }
  select.value = state.activeLogSource
}

function closeLogStream() {
  if (state.eventSource) {
    state.eventSource.close()
    state.eventSource = null
  }
  el('navLiveDot').classList.remove('streaming')
}

function renderLogTerminal() {
  const filter = (el('logFilterInput').value || '').trim().toLowerCase()
  const errOnly = el('logErrorsOnly').checked
  const terminal = el('logTerminal')
  const wasNearBottom =
    terminal.scrollHeight - terminal.scrollTop - terminal.clientHeight < 60

  const filtered = state.logLines.filter((line) => {
    const lower = line.toLowerCase()
    if (errOnly && !/error|exception|fatal|crit|emerg|fail|50[0-9]|404|warn/.test(lower)) {
      return false
    }
    if (filter && !lower.includes(filter)) return false
    return true
  })

  terminal.innerHTML = filtered
    .map((line) => {
      const lower = line.toLowerCase()
      let cls = 'info'
      if (/error|exception|fatal|crit|emerg| 50[0-9] /.test(lower)) cls = 'err'
      else if (/warn|retry|timeout| 40[0-9] /.test(lower)) cls = 'warn'
      return `<span class="log-line ${cls}">${escapeHtml(line)}</span>`
    })
    .join('\n')

  el('logLineCount').textContent = `${filtered.length} / ${state.logLines.length} lines`
  if (wasNearBottom || !state.logPaused) {
    terminal.scrollTop = terminal.scrollHeight
  }
}

function appendLogLines(newLines, replace = false) {
  if (replace) {
    state.logLines = newLines.slice(-1500)
  } else {
    state.logLines.push(...newLines)
    if (state.logLines.length > 1500) {
      state.logLines = state.logLines.slice(-1500)
    }
  }
  renderLogTerminal()
}

function startLogStream(sourceId) {
  closeLogStream()
  state.activeLogSource = sourceId
  state.logLines = []
  renderLogTerminal()
  el('logStatusBadge').textContent = `Connecting: ${sourceId}`

  const es = new EventSource(
    `/api/logs/stream?source=${encodeURIComponent(sourceId)}&lines=150`,
  )
  state.eventSource = es

  es.addEventListener('meta', (ev) => {
    const meta = JSON.parse(ev.data)
    el('logStatusBadge').textContent = `LIVE • ${meta.group} / ${meta.label}`
    el('navLiveDot').classList.add('streaming')
  })
  es.addEventListener('init', (ev) => {
    const payload = JSON.parse(ev.data)
    appendLogLines(payload.lines || [], true)
  })
  es.addEventListener('lines', (ev) => {
    if (state.logPaused) return
    const payload = JSON.parse(ev.data)
    appendLogLines(payload.lines || [], false)
  })
  es.onerror = () => {
    el('logStatusBadge').textContent = 'Reconnecting stream...'
    el('navLiveDot').classList.remove('streaming')
  }
}

// --- Polling ---
async function fetchOverview(forceRefresh = false) {
  const qs = forceRefresh ? '?refresh=1' : ''
  const data = await apiJson(`/api/overview${qs}`)
  renderOverview(data)
}

function startPolling() {
  stopPolling()
  const ms = Number(el('refreshIntervalSelect').value || 10000)
  if (ms > 0) {
    state.pollTimer = setInterval(() => {
      fetchOverview(false).catch(() => {})
    }, ms)
  }
}

function stopPolling() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer)
    state.pollTimer = null
  }
}

// --- Events ---
document.addEventListener('click', (e) => {
  const tabBtn = e.target.closest('.nav-item')
  if (tabBtn) {
    setActiveTab(tabBtn.dataset.tab)
    return
  }
  const jumpBtn = e.target.closest('[data-jump-tab]')
  if (jumpBtn) {
    setActiveTab(jumpBtn.dataset.jumpTab)
    return
  }
  const logBtn = e.target.closest('[data-open-log]')
  if (logBtn) {
    openLogForSource(logBtn.dataset.openLog)
    return
  }
  const webLogBtn = e.target.closest('[data-open-web-log]')
  if (webLogBtn) {
    const domain = webLogBtn.dataset.openWebLog
    const fallback = webLogBtn.dataset.fallbackLog
    ensureLogSources().then(() => {
      const match = state.logSources.find((s) =>
        s.label.toLowerCase().includes(domain.toLowerCase()),
      )
      openLogForSource(match ? match.id : fallback)
    })
  }
})

el('mobileMenuBtn').addEventListener('click', () => {
  document.querySelector('.sidebar')?.classList.toggle('open')
})

el('refreshNowBtn').addEventListener('click', () => {
  el('refreshNowBtn').disabled = true
  fetchOverview(true)
    .catch(() => {})
    .finally(() => {
      el('refreshNowBtn').disabled = false
    })
})

el('refreshIntervalSelect').addEventListener('change', startPolling)
el('webSearchInput').addEventListener('input', renderWebsitesTable)
el('svcSearchInput').addEventListener('input', renderServicesAndProcesses)
el('dockerSearchInput').addEventListener('input', renderDockerTable)

el('logSourceSelect').addEventListener('change', (e) => {
  state.logPaused = false
  el('logPauseBtn').textContent = 'Pause Stream'
  startLogStream(e.target.value)
})
el('logFilterInput').addEventListener('input', renderLogTerminal)
el('logErrorsOnly').addEventListener('change', renderLogTerminal)
el('logPauseBtn').addEventListener('click', () => {
  state.logPaused = !state.logPaused
  if (state.logPaused) {
    el('logPauseBtn').textContent = 'Resume Stream'
    el('logStatusBadge').textContent = `PAUSED • ${state.activeLogSource}`
  } else {
    el('logPauseBtn').textContent = 'Pause Stream'
    startLogStream(state.activeLogSource)
  }
})
el('logClearBtn').addEventListener('click', () => {
  state.logLines = []
  renderLogTerminal()
})
el('logDownloadBtn').addEventListener('click', () => {
  const blob = new Blob([state.logLines.join('\n')], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${state.activeLogSource.replace(/[:/]/g, '_')}.log`
  a.click()
  URL.revokeObjectURL(url)
})

async function submitPinLogin() {
  const pin = (el('loginPin').value || '').trim()
  if (!pin) return
  el('loginError').classList.add('hidden')
  el('loginSubmit').disabled = true
  try {
    await apiJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    })
    el('loginPin').value = ''
    showApp()
    await fetchOverview(true)
    startPolling()
  } catch (err) {
    el('loginError').textContent = err.message
    el('loginError').classList.remove('hidden')
    el('loginPin').select()
  } finally {
    el('loginSubmit').disabled = false
  }
}

el('pinPad').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pin-key]')
  if (!btn) return
  const key = btn.dataset.pinKey
  const input = el('loginPin')
  if (key === 'clear') {
    input.value = ''
  } else if (key === 'back') {
    input.value = input.value.slice(0, -1)
  } else if (input.value.length < 12) {
    input.value += key
  }
  input.focus()
})

el('loginForm').addEventListener('submit', (e) => {
  e.preventDefault()
  submitPinLogin()
})

el('logoutBtn').addEventListener('click', async () => {
  await apiJson('/api/auth/logout', { method: 'POST' }).catch(() => {})
  showLogin()
})

// Boot
apiJson('/api/auth/me')
  .then(async (me) => {
    if (me.authenticated) {
      showApp()
      await fetchOverview(true)
      startPolling()
    } else {
      showLogin()
    }
  })
  .catch(() => showLogin())
