const http = require('http')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { execFileSync } = require('child_process')
const { URL } = require('url')

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIdx = line.indexOf('=')
    if (eqIdx <= 0) continue
    const key = line.slice(0, eqIdx).trim()
    let val = line.slice(eqIdx + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (process.env[key] === undefined) {
      process.env[key] = val
    }
  }
}

loadEnvFile(path.join(__dirname, '.env'))

const HOST = process.env.SSO_HOST || '127.0.0.1'
const PORT = parseInt(process.env.SSO_PORT || '4538', 10)
const SSO_BASE_URL = (process.env.SSO_BASE_URL || 'https://app.damaijaya.my.id').replace(/\/+$/, '')
const SSO_APP_UUID = (process.env.SSO_APP_UUID || '').trim()
const SSO_CLIENT_SECRET = (process.env.SSO_CLIENT_SECRET || '').trim()
const SSO_MODE = (process.env.SSO_MODE || 'sso').trim().toLowerCase()
const SSO_PROVIDER_NAME = (process.env.SSO_PROVIDER_NAME || 'Damai Jaya Super App').trim()
const SSO_UI_BASE_PATH = normalizeUiBasePath(process.env.SSO_UI_BASE_PATH || '/')
const SSO_PUBLIC_ORIGIN = (process.env.SSO_PUBLIC_ORIGIN || '').replace(/\/+$/, '')
const NAVIDROME_URL = (process.env.NAVIDROME_URL || 'http://127.0.0.1:4533').replace(/\/+$/, '')
const NAVIDROME_DB_PATH =
  process.env.NAVIDROME_DB_PATH ||
  path.resolve(__dirname, '..', 'data', 'navidrome.db')
const NAVIDROME_TOML_PATH =
  process.env.NAVIDROME_TOML_PATH ||
  path.resolve(__dirname, '..', 'navidrome.toml')
const SSO_ADMIN_EMAILS = new Set(
  (process.env.SSO_ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
)

const DEFAULT_ENCRYPTION_KEY = 'just for obfuscation'
const JWT_ISSUER = 'ND'
const JWT_TTL_SECONDS = 48 * 3600
const CODE_TTL_MS = 60 * 1000
const OIDC_STATE_TTL_MS = 5 * 60 * 1000
const REQUEST_TIMEOUT_MS = 12000

const DB_HELPER_PATH = path.join(__dirname, 'db_helper.py')

// Short-lived one-time authorization codes exchanged by the SPA for Navidrome tokens
const pendingCodes = new Map()
// Short-lived OIDC states created when initiating /sso-api/login in oidc mode
const pendingStates = new Map()

function normalizeUiBasePath(raw) {
  let s = (raw || '/').trim()
  if (!s.startsWith('/')) s = '/' + s
  if (!s.endsWith('/')) s += '/'
  return s
}

function resolvePythonBin() {
  if (process.env.SSO_PYTHON_BIN) return process.env.SSO_PYTHON_BIN
  if (process.platform === 'win32') {
    const venvPy = path.resolve(__dirname, '..', 'YTm3', 'venv', 'Scripts', 'python.exe')
    if (fs.existsSync(venvPy)) return venvPy
    return 'python'
  }
  return 'python3'
}

const PYTHON_BIN = resolvePythonBin()

function runDbHelper(payload) {
  const stdout = execFileSync(PYTHON_BIN, [DB_HELPER_PATH], {
    input: JSON.stringify({ ...payload, dbPath: NAVIDROME_DB_PATH }),
    encoding: 'utf8',
    timeout: 10000,
  })
  return JSON.parse(stdout.trim())
}

function readEncryptionKeySeed() {
  try {
    if (fs.existsSync(NAVIDROME_TOML_PATH)) {
      const text = fs.readFileSync(NAVIDROME_TOML_PATH, 'utf8')
      const match = text.match(/^\s*PasswordEncryptionKey\s*=\s*["']([^"']*)["']/m)
      if (match && match[1]) {
        return match[1]
      }
    }
  } catch (err) {
    console.warn('[sso] Failed reading navidrome.toml encryption key:', err.message)
  }
  return DEFAULT_ENCRYPTION_KEY
}

function decryptNavidromeValue(encB64) {
  if (!encB64) return ''
  const keySeed = readEncryptionKeySeed()
  const aesKey = crypto.createHash('sha256').update(keySeed, 'utf8').digest()
  const raw = Buffer.from(encB64, 'base64')
  if (raw.length <= 28) {
    throw new Error('Encrypted payload too short')
  }
  const nonce = raw.subarray(0, 12)
  const tag = raw.subarray(raw.length - 16)
  const ciphertext = raw.subarray(12, raw.length - 16)
  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, nonce)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}

function base64Url(input) {
  return Buffer.from(input).toString('base64url')
}

function mintNavidromeToken(user, jwtSecret) {
  const now = Math.floor(Date.now() / 1000)
  const claims = {
    iss: JWT_ISSUER,
    sub: user.user_name,
    iat: now,
    exp: now + JWT_TTL_SECONDS,
    uid: user.id,
  }
  if (user.is_admin) {
    claims.adm = true
  }
  if (user.token_epoch) {
    claims.ep = Number(user.token_epoch)
  }
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = base64Url(JSON.stringify(claims))
  const sig = crypto
    .createHmac('sha256', jwtSecret)
    .update(`${header}.${payload}`)
    .digest('base64url')
  return `${header}.${payload}.${sig}`
}

function sanitizeUsername(raw) {
  let cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
  if (cleaned.length < 3) {
    cleaned = `dj_${cleaned || 'user'}`
  }
  return cleaned.slice(0, 48)
}

function cleanupExpiredMaps() {
  const now = Date.now()
  for (const [k, v] of pendingCodes.entries()) {
    if (v.expiresAt <= now) pendingCodes.delete(k)
  }
  for (const [k, v] of pendingStates.entries()) {
    if (v.expiresAt <= now) pendingStates.delete(k)
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || ''
  const cookies = {}
  for (const pair of header.split(';')) {
    const idx = pair.indexOf('=')
    if (idx <= 0) continue
    const name = pair.slice(0, idx).trim()
    const value = pair.slice(idx + 1).trim()
    cookies[name] = decodeURIComponent(value)
  }
  return cookies
}

function detectPublicOrigin(req) {
  if (SSO_PUBLIC_ORIGIN) return SSO_PUBLIC_ORIGIN
  const protoHeader = (req.headers['x-forwarded-proto'] || '').split(',')[0].trim()
  const proto = protoHeader || 'http'
  const host = (req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim()
  return `${proto}://${host}`
}

function resolveUiBasePath(req, queryUiPath) {
  if (queryUiPath) {
    const normalized = normalizeUiBasePath(queryUiPath)
    if (normalized === '/' || normalized === '/app/') return normalized
  }
  const cookies = parseCookies(req)
  if (cookies.nd_sso_ui_path === '/' || cookies.nd_sso_ui_path === '/app/') {
    return cookies.nd_sso_ui_path
  }
  const referer = req.headers.referer || ''
  try {
    if (referer) {
      const u = new URL(referer)
      if (u.pathname.startsWith('/app/') || u.pathname === '/app') {
        return '/app/'
      }
      return '/'
    }
  } catch {
    // ignore invalid referer
  }
  return SSO_UI_BASE_PATH
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function redirect(res, location, extraHeaders = {}) {
  res.writeHead(302, {
    Location: location,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  })
  res.end()
}

function redirectWithError(req, res, message, queryUiPath) {
  const uiBasePath = resolveUiBasePath(req, queryUiPath)
  const target = `${uiBasePath}#/login?sso_error=${encodeURIComponent(message)}`
  redirect(res, target)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > 64 * 1024) {
        reject(new Error('Request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? JSON.parse(text) : {})
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function verifyDamaiJayaToken(token, email) {
  const res = await fetchWithTimeout(`${SSO_BASE_URL}/api/auth/verify-sso`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ token, email }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.success || !data.user || !data.user.email) {
    throw new Error(data.message || `SSO verification failed (${res.status})`)
  }
  return {
    email: String(data.user.email).trim().toLowerCase(),
    name: String(data.user.name || '').trim(),
    username: String(data.user.username || data.user.email.split('@')[0] || '').trim(),
    avatar: String(data.user.avatar || data.user.profile_photo_url || '').trim(),
    role: String(data.user.role || '').trim().toLowerCase(),
  }
}

async function verifyDamaiJayaOidc(code, redirectUri) {
  if (!SSO_APP_UUID || !SSO_CLIENT_SECRET) {
    throw new Error('OIDC client credentials are not configured on this server')
  }
  const params = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: SSO_APP_UUID,
    client_secret: SSO_CLIENT_SECRET,
    code,
    redirect_uri: redirectUri,
  })
  const tokenRes = await fetchWithTimeout(`${SSO_BASE_URL}/oauth/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: params.toString(),
  })
  const tokenData = await tokenRes.json().catch(() => ({}))
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(tokenData.error_description || tokenData.error || 'OAuth token exchange failed')
  }

  const userRes = await fetchWithTimeout(`${SSO_BASE_URL}/oauth/userinfo`, {
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/json',
    },
  })
  const info = await userRes.json().catch(() => ({}))
  if (!userRes.ok || !info.email) {
    throw new Error('Failed to fetch user profile from Damai Jaya OIDC')
  }
  return {
    email: String(info.email).trim().toLowerCase(),
    name: String(info.name || '').trim(),
    username: String(info.preferred_username || info.email.split('@')[0] || '').trim(),
    avatar: String(info.picture || '').trim(),
    role: String(info.role || '').trim().toLowerCase(),
  }
}

async function provisionNavidromeUser(username) {
  const res = await fetchWithTimeout(`${NAVIDROME_URL}/app/`, {
    method: 'GET',
    headers: {
      'X-Sevencols-Sso-User': username,
    },
  })
  if (!res.ok) {
    throw new Error(`Navidrome ExtAuth provisioning failed (${res.status})`)
  }
}

async function buildNavidromeSession(ssoUser) {
  const email = ssoUser.email
  const usernameHint = sanitizeUsername(ssoUser.username || email.split('@')[0])
  const forceAdmin = SSO_ADMIN_EMAILS.has(email) ? true : null

  const prep = runDbHelper({
    action: 'find_or_prepare',
    email,
    usernameHint,
  })

  let targetUsername = prep.found ? prep.user.user_name : prep.desiredUsername
  if (!prep.found) {
    await provisionNavidromeUser(targetUsername)
  }

  const finalized = runDbHelper({
    action: 'finalize_user',
    userName: targetUsername,
    email,
    name: ssoUser.name || targetUsername,
    setAdmin: prep.found ? (forceAdmin === true ? true : null) : (forceAdmin === true),
    touchLogin: true,
  })

  if (!finalized.found || !finalized.user) {
    throw new Error('Failed to locate Navidrome user after provisioning')
  }
  if (!finalized.jwtSecretEnc) {
    throw new Error('Navidrome JWTSecret is missing in database')
  }

  const user = finalized.user
  const jwtSecret = decryptNavidromeValue(finalized.jwtSecretEnc)
  const plainPwd = decryptNavidromeValue(user.password)
  const subsonicSalt = crypto.randomBytes(6).toString('hex')
  const subsonicToken = crypto
    .createHash('md5')
    .update(plainPwd + subsonicSalt, 'utf8')
    .digest('hex')
  const token = mintNavidromeToken(user, jwtSecret)

  return {
    id: user.id,
    name: user.name || user.user_name,
    username: user.user_name,
    isAdmin: Boolean(user.is_admin),
    avatar: ssoUser.avatar || '',
    subsonicSalt,
    subsonicToken,
    token,
  }
}

function normalizePath(pathname) {
  return pathname.startsWith('/sso-api/')
    ? pathname.slice('/sso-api'.length)
    : pathname === '/sso-api'
      ? '/'
      : pathname
}

const server = http.createServer(async (req, res) => {
  cleanupExpiredMaps()
  const reqUrl = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`)
  const route = normalizePath(reqUrl.pathname)

  try {
    if (req.method === 'GET' && route === '/health') {
      return sendJson(res, 200, {
        ok: true,
        enabled: Boolean(SSO_APP_UUID),
        mode: SSO_MODE,
        baseUrl: SSO_BASE_URL,
      })
    }

    if (req.method === 'GET' && route === '/config') {
      return sendJson(res, 200, {
        enabled: Boolean(SSO_APP_UUID),
        providerName: SSO_PROVIDER_NAME,
        loginUrl: '/sso-api/login',
        baseUrl: SSO_BASE_URL,
        mode: SSO_MODE,
      })
    }

    if (req.method === 'GET' && route === '/login') {
      const uiPathParam = reqUrl.searchParams.get('ui_path')
      const resolvedUiPath = resolveUiBasePath(req, uiPathParam)
      const cookieHeader = `nd_sso_ui_path=${encodeURIComponent(resolvedUiPath)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`

      if (!SSO_APP_UUID) {
        return redirect(res, `${resolvedUiPath}#/login?sso_error=${encodeURIComponent('SSO belum dikonfigurasi (SSO_APP_UUID kosong).')}`, {
          'Set-Cookie': cookieHeader,
        })
      }

      const requestedMode = (reqUrl.searchParams.get('mode') || SSO_MODE).toLowerCase()
      if (requestedMode === 'oidc' && SSO_CLIENT_SECRET) {
        const state = crypto.randomBytes(16).toString('hex')
        pendingStates.set(state, {
          uiBasePath: resolvedUiPath,
          expiresAt: Date.now() + OIDC_STATE_TTL_MS,
        })
        const redirectUri = `${detectPublicOrigin(req)}/sso-api/enter`
        const authUrl = new URL(`${SSO_BASE_URL}/oauth/authorize`)
        authUrl.searchParams.set('client_id', SSO_APP_UUID)
        authUrl.searchParams.set('redirect_uri', redirectUri)
        authUrl.searchParams.set('response_type', 'code')
        authUrl.searchParams.set('scope', 'openid profile email')
        authUrl.searchParams.set('state', state)
        return redirect(res, authUrl.toString(), { 'Set-Cookie': cookieHeader })
      }

      const ssoUrl = new URL(`${SSO_BASE_URL}/auth/sso_request`)
      ssoUrl.searchParams.set('app', SSO_APP_UUID)
      return redirect(res, ssoUrl.toString(), { 'Set-Cookie': cookieHeader })
    }

    if (req.method === 'GET' && (route === '/enter' || route === '/callback')) {
      const token = reqUrl.searchParams.get('token')
      const email = reqUrl.searchParams.get('email')
      const code = reqUrl.searchParams.get('code')
      const state = reqUrl.searchParams.get('state')
      const errorParam = reqUrl.searchParams.get('error') || reqUrl.searchParams.get('sso_error')

      let uiBasePath = resolveUiBasePath(req)
      if (state && pendingStates.has(state)) {
        const stateObj = pendingStates.get(state)
        pendingStates.delete(state)
        if (stateObj && stateObj.uiBasePath) {
          uiBasePath = stateObj.uiBasePath
        }
      }

      if (errorParam) {
        return redirectWithError(req, res, errorParam, uiBasePath)
      }

      let ssoUser
      if (token && email) {
        ssoUser = await verifyDamaiJayaToken(token, email)
      } else if (code) {
        const redirectUri = `${detectPublicOrigin(req)}/sso-api${route}`
        ssoUser = await verifyDamaiJayaOidc(code, redirectUri)
      } else {
        return redirectWithError(req, res, 'Parameter token/email atau code SSO tidak ditemukan.', uiBasePath)
      }

      const sessionPayload = await buildNavidromeSession(ssoUser)
      const oneTimeCode = crypto.randomBytes(24).toString('base64url')
      pendingCodes.set(oneTimeCode, {
        payload: sessionPayload,
        expiresAt: Date.now() + CODE_TTL_MS,
      })

      return redirect(res, `${uiBasePath}#/login?sso_code=${encodeURIComponent(oneTimeCode)}`, {
        'Set-Cookie': 'nd_sso_ui_path=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
      })
    }

    if (req.method === 'POST' && route === '/exchange') {
      const body = await readJsonBody(req)
      const code = String(body.code || '').trim()
      if (!code || !pendingCodes.has(code)) {
        return sendJson(res, 401, { error: 'Kode SSO tidak valid atau sudah kadaluarsa.' })
      }
      const entry = pendingCodes.get(code)
      pendingCodes.delete(code)
      if (!entry || entry.expiresAt <= Date.now()) {
        return sendJson(res, 401, { error: 'Kode SSO sudah kadaluarsa, silakan login ulang.' })
      }
      return sendJson(res, 200, entry.payload)
    }

    return sendJson(res, 404, { error: 'Not found' })
  } catch (err) {
    console.error(`[sso] Error on ${req.method} ${route}:`, err)
    if (req.method === 'GET' && (route === '/enter' || route === '/callback' || route === '/login')) {
      return redirectWithError(req, res, err.message || 'Gagal memproses login SSO.')
    }
    return sendJson(res, 500, { error: err.message || 'Internal SSO bridge error' })
  }
})

server.listen(PORT, HOST, () => {
  console.log(`[sso] Sevencols SSO Bridge listening on http://${HOST}:${PORT} (enabled=${Boolean(SSO_APP_UUID)}, python=${PYTHON_BIN})`)
})
