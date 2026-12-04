import { jwtDecode } from 'jwt-decode'
import { baseUrl } from './utils'
import config from './config'
import connectClient from './connect/connectClient'

const REMEMBER_ME_KEY = 'nd-remember-me'
const REMEMBERED_USER_KEY = 'nd-remembered-username'
const TAB_SESSION_KEY = 'nd-tab-session-active'

export function getRememberMePreference() {
  return localStorage.getItem(REMEMBER_ME_KEY) !== 'false'
}

export function setRememberMePreference(enabled) {
  localStorage.setItem(REMEMBER_ME_KEY, enabled ? 'true' : 'false')
  if (!enabled) {
    localStorage.removeItem(REMEMBERED_USER_KEY)
  }
}

export function getRememberedUsername() {
  if (!getRememberMePreference()) return ''
  return localStorage.getItem(REMEMBERED_USER_KEY) || ''
}

function enforceRememberMeSession() {
  if (
    localStorage.getItem(REMEMBER_ME_KEY) === 'false' &&
    !sessionStorage.getItem(TAB_SESSION_KEY)
  ) {
    removeItems()
  }
}

// config sent from server may contain authentication info, for example when the user is authenticated
// by a reverse proxy request header
if (config.auth) {
  try {
    storeAuthenticationInfo(config.auth)
  } catch (e) {
    // eslint-disable-next-line no-console
    console.log(e)
  }
}

function storeAuthenticationInfo(authInfo) {
  authInfo.token && localStorage.setItem('token', authInfo.token)
  localStorage.setItem('userId', authInfo.id)
  localStorage.setItem('name', authInfo.name)
  localStorage.setItem('username', authInfo.username)
  if (authInfo.avatar) {
    localStorage.setItem('avatar', authInfo.avatar)
  } else {
    localStorage.removeItem('avatar')
  }
  localStorage.setItem('role', authInfo.isAdmin ? 'admin' : 'regular')
  localStorage.setItem('subsonic-salt', authInfo.subsonicSalt)
  localStorage.setItem('subsonic-token', authInfo.subsonicToken)
  localStorage.setItem('is-authenticated', 'true')
}

const isNetworkError = (error) => {
  const msg = error?.message || ''
  return (
    msg === 'Failed to fetch' ||
    msg === 'Load failed' ||
    msg.includes('NetworkError')
  )
}

const authProvider = {
  login: ({ username, password, ssoCode, rememberMe }) => {
    const shouldRemember =
      typeof rememberMe === 'boolean' ? rememberMe : getRememberMePreference()
    let request
    if (ssoCode) {
      request = new Request('/sso-api/exchange', {
        method: 'POST',
        body: JSON.stringify({ code: ssoCode }),
        headers: new Headers({ 'Content-Type': 'application/json' }),
      })
    } else {
      let url = baseUrl('/auth/login')
      if (config.firstTime) {
        url = baseUrl('/auth/createAdmin')
      }
      const trimmedUsername = (username || '').trim()
      request = new Request(url, {
        method: 'POST',
        body: JSON.stringify({ username: trimmedUsername, password }),
        headers: new Headers({ 'Content-Type': 'application/json' }),
      })
    }
    return fetch(request)
      .then(async (response) => {
        if (response.status < 200 || response.status >= 300) {
          let serverError = ''
          try {
            const errBody = await response.json()
            serverError = errBody?.error || ''
          } catch {
            // Non-JSON error body
          }
          throw new Error(
            serverError || response.statusText || 'ra.auth.sign_in_error',
          )
        }
        return response.json()
      })
      .then((response) => {
        jwtDecode(response.token) // Validate token
        storeAuthenticationInfo(response)
        sessionStorage.setItem(TAB_SESSION_KEY, 'true')
        setRememberMePreference(shouldRemember)
        if (shouldRemember && !ssoCode) {
          const savedUser = (username || response.username || '').trim()
          if (savedUser) {
            localStorage.setItem(REMEMBERED_USER_KEY, savedUser)
          }
        }
        // Avoid "going to create admin" dialog after logout/login without a refresh
        config.firstTime = false
        connectClient.connect()
        connectClient.registerDevice()
        return response
      })
      .catch((error) => {
        if (isNetworkError(error)) {
          throw new Error('errors.network_error')
        }

        throw error instanceof Error ? error : new Error(error)
      })
  },

  logout: () => {
    removeItems()
    sessionStorage.removeItem(TAB_SESSION_KEY)
    connectClient.stop()
    // Only proxy-authenticated sessions go to the IdP; others (e.g. direct LAN access) get the login form
    if (config.extAuthLogoutURL && config.auth) {
      window.location.href = config.extAuthLogoutURL
      return Promise.resolve(false)
    }
    return Promise.resolve()
  },

  checkAuth: () => {
    enforceRememberMeSession()
    return localStorage.getItem('is-authenticated')
      ? Promise.resolve()
      : Promise.reject()
  },

  checkError: (error) => {
    if (error?.status === 401) {
      removeItems()
      return Promise.reject()
    }
    if (config.extAuthLogoutURL && config.auth && isNetworkError(error)) {
      const now = Date.now()
      const lastReload =
        Number(sessionStorage.getItem('ext-auth-reload-ts')) || 0
      if (now - lastReload > 30000) {
        sessionStorage.setItem('ext-auth-reload-ts', String(now))
        removeItems()
        window.location.reload()
        return new Promise(() => {})
      }
    }
    return Promise.resolve()
  },

  getPermissions: () => {
    const role = localStorage.getItem('role')
    return role ? Promise.resolve(role) : Promise.reject()
  },

  getIdentity: () => {
    return Promise.resolve({
      id: localStorage.getItem('username'),
      fullName: localStorage.getItem('name'),
      avatar: localStorage.getItem('avatar'),
    })
  },
}

const removeItems = () => {
  localStorage.removeItem('token')
  localStorage.removeItem('userId')
  localStorage.removeItem('name')
  localStorage.removeItem('username')
  localStorage.removeItem('avatar')
  localStorage.removeItem('role')
  localStorage.removeItem('subsonic-salt')
  localStorage.removeItem('subsonic-token')
  localStorage.removeItem('is-authenticated')
}

enforceRememberMeSession()

export default authProvider
