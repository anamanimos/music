const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const COOKIE_NAME = 'sevencols_monitor_session'
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
const LOGIN_WINDOW_MS = 10 * 60 * 1000
const MAX_LOGIN_ATTEMPTS = 15

const loginAttempts = new Map()

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return
  const raw = fs.readFileSync(envPath, 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (!process.env[key]) {
      process.env[key] = val
    }
  }
}

function getAuthConfig(serviceDir) {
  loadEnvFile(path.join(serviceDir, '.env'))
  const username = (process.env.MONITOR_USERNAME || 'admin').trim()
  const password = (process.env.MONITOR_PASSWORD || '').trim()
  const secret =
    (process.env.MONITOR_SESSION_SECRET || '').trim() ||
    crypto.randomBytes(32).toString('hex')
  return { username, password, secret }
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8')
  const bufB = Buffer.from(String(b || ''), 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function signSession(username, secret) {
  const payload = {
    u: username,
    exp: Date.now() + SESSION_TTL_MS,
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url')
  return `${encoded}.${sig}`
}

function verifySessionToken(token, secret) {
  if (!token || typeof token !== 'string') return null
  const dot = token.indexOf('.')
  if (dot <= 0) return null
  const encoded = token.slice(0, dot)
  const sig = token.slice(dot + 1)
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url')
  if (!safeEqual(sig, expectedSig)) return null
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    if (!payload || !payload.u || !payload.exp || Date.now() > Number(payload.exp)) {
      return null
    }
    return payload
  } catch {
    return null
  }
}

function parseCookies(cookieHeader) {
  const result = {}
  if (!cookieHeader) return result
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=')
    if (eq <= 0) continue
    const k = part.slice(0, eq).trim()
    const v = part.slice(eq + 1).trim()
    result[k] = decodeURIComponent(v)
  }
  return result
}

function getAuthenticatedUser(req, authCfg) {
  const cookies = parseCookies(req.headers.cookie || '')
  const token = cookies[COOKIE_NAME]
  return verifySessionToken(token, authCfg.secret)
}

function getClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip']
  if (cfIp) return String(cfIp).trim()
  const xff = req.headers['x-forwarded-for']
  if (xff) return String(xff).split(',')[0].trim()
  return req.socket?.remoteAddress || 'unknown'
}

function checkRateLimit(ip) {
  const now = Date.now()
  const entry = loginAttempts.get(ip)
  if (!entry || now - entry.windowStart > LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, { windowStart: now, count: 0 })
    return { allowed: true, remaining: MAX_LOGIN_ATTEMPTS }
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    return { allowed: false, remaining: 0 }
  }
  return { allowed: true, remaining: MAX_LOGIN_ATTEMPTS - entry.count }
}

function recordFailedLogin(ip) {
  const now = Date.now()
  const entry = loginAttempts.get(ip)
  if (!entry || now - entry.windowStart > LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, { windowStart: now, count: 1 })
  } else {
    entry.count += 1
  }
}

function clearFailedLogin(ip) {
  loginAttempts.delete(ip)
}

function buildCookieHeader(token, req, maxAgeSeconds) {
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean(req.headers['cf-visitor'] && String(req.headers['cf-visitor']).includes('https'))
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ]
  if (isHttps) {
    attrs.push('Secure')
  }
  return attrs.join('; ')
}

module.exports = {
  COOKIE_NAME,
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
}
