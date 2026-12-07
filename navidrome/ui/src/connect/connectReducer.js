import {
  CONNECT_SET_CONNECTION,
  CONNECT_SET_DEVICE_NAME,
  CONNECT_SET_PROGRESS,
  CONNECT_SET_SNAPSHOT,
} from './connectActions'

const DEVICE_ID_KEY = 'nd_connect_device_id'
const DEVICE_NAME_KEY = 'nd_connect_device_name'
const DEVICE_NAME_CUSTOM_KEY = 'nd_connect_device_name_custom'

function generateDeviceId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `dev-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`
}

export function getClientType() {
  if (typeof window === 'undefined') return 'web'
  if (window.SevencolsNative) return 'apk'
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  return isStandalone ? 'pwa' : 'web'
}

export function inferBrandFromModel(model = '') {
  const m = String(model || '').trim()
  if (!m) return ''
  if (/^SM-/i.test(m) || /^Samsung/i.test(m)) return 'Samsung'
  if (/^(CPH|PE[A-Z]|PG[A-Z])/i.test(m) || /^OPPO/i.test(m)) return 'OPPO'
  if (/^RMX/i.test(m) || /^Realme/i.test(m)) return 'Realme'
  if (/^V\d{4}/i.test(m) || /^vivo/i.test(m)) return 'vivo'
  if (/^Pixel/i.test(m)) return 'Google'
  if (
    /^(Redmi|POCO|Mi\s|M\d{4}|2\d{6,}[A-Z]{2,})/i.test(m) ||
    /^Xiaomi/i.test(m)
  ) {
    return 'Xiaomi'
  }
  if (/^(Infinix|X6\d{3})/i.test(m)) return 'Infinix'
  if (/^(TECNO|LH\d|CK\d)/i.test(m)) return 'TECNO'
  if (/^(iPhone|iPad)/i.test(m)) return 'Apple'
  if (/^(ROG|ASUS)/i.test(m)) return 'ASUS'
  return ''
}

function formatDisplayModel(brand, model) {
  const b = String(brand || '').trim()
  const m = String(model || '').trim()
  if (!m) return b
  if (!b) return m
  if (m.toLowerCase().startsWith(b.toLowerCase())) return m
  return `${b} ${m}`
}

function getBrowserTag() {
  const clientType = getClientType()
  if (clientType === 'apk') return 'APK'
  if (typeof navigator === 'undefined') return 'Browser'
  const ua = navigator.userAgent || ''
  let browser = 'Browser'
  if (/EdgA?\//i.test(ua)) browser = 'Edge'
  else if (/Chrome\//i.test(ua)) browser = 'Chrome'
  else if (/Firefox\//i.test(ua)) browser = 'Firefox'
  else if (/Safari\//i.test(ua)) browser = 'Safari'
  return clientType === 'pwa' ? `${browser} PWA` : browser
}

export function detectDefaultDeviceName() {
  if (typeof window !== 'undefined' && window.SevencolsNative?.getDeviceInfo) {
    try {
      const nativeInfo = JSON.parse(window.SevencolsNative.getDeviceInfo())
      if (nativeInfo?.displayModel) {
        return `${nativeInfo.displayModel} (APK)`
      }
    } catch {
      // Fallback to UA inspection
    }
  }
  if (typeof navigator === 'undefined') return 'Browser Device'
  const ua = navigator.userAgent || ''
  let os = 'Desktop'
  if (/Android/i.test(ua)) os = 'Android'
  else if (/iPhone/i.test(ua)) os = 'iPhone'
  else if (/iPad/i.test(ua)) os = 'iPad'
  else if (/Windows/i.test(ua)) os = 'Windows PC'
  else if (/Macintosh/i.test(ua)) os = 'Mac'
  else if (/Linux/i.test(ua)) os = 'Linux PC'

  return `${os} · ${getBrowserTag()}`
}

export async function resolveHardwareDeviceInfo() {
  const clientType = getClientType()
  const browserTag = getBrowserTag()

  if (typeof window !== 'undefined' && window.SevencolsNative?.getDeviceInfo) {
    try {
      const info = JSON.parse(window.SevencolsNative.getDeviceInfo())
      const displayModel = info.displayModel || 'Android Device'
      return {
        nativeDeviceId: info.nativeDeviceId || '',
        brand: info.brand || '',
        model: info.model || '',
        displayModel,
        platform: info.platform || 'Android',
        clientType: 'apk',
        isMobile: true,
        autoName: `${displayModel} (APK)`,
      }
    } catch {
      // Fallback to UA Client Hints
    }
  }

  let brand = ''
  let model = ''
  let platform = ''
  let isMobile = typeof navigator !== 'undefined' ? /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '') : false

  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent || ''
    if (navigator.userAgentData?.getHighEntropyValues) {
      try {
        const hints = await navigator.userAgentData.getHighEntropyValues([
          'model',
          'platform',
          'platformVersion',
          'mobile',
        ])
        if (typeof hints.mobile === 'boolean') isMobile = hints.mobile
        if (hints.model) {
          model = String(hints.model).trim()
          brand = inferBrandFromModel(model)
        }
        if (hints.platform) {
          const ver = String(hints.platformVersion || '').split('.')[0]
          platform =
            hints.platform === 'Android' && ver && Number(ver) > 0
              ? `Android ${ver}`
              : hints.platform
        }
      } catch {
        // Ignore blocked UA-CH
      }
    }

    if (!model) {
      const parenMatch = ua.match(/Android\s+[\d.]+;\s*([^;)]+?)(?:\s+Build\/|[;)])/i)
      if (parenMatch && parenMatch[1] && parenMatch[1].trim() !== 'K') {
        model = parenMatch[1].trim()
        brand = inferBrandFromModel(model)
      } else if (/iPhone/i.test(ua)) {
        brand = 'Apple'
        model = 'iPhone'
      } else if (/iPad/i.test(ua)) {
        brand = 'Apple'
        model = 'iPad'
      }
    }

    if (!platform) {
      const androidVer = ua.match(/Android\s+([\d.]+)/i)
      if (androidVer) platform = `Android ${androidVer[1]}`
      else if (/iPhone|iPad/i.test(ua)) platform = 'iOS'
      else if (/Windows/i.test(ua)) platform = 'Windows'
      else if (/Macintosh/i.test(ua)) platform = 'macOS'
      else if (/Linux/i.test(ua)) platform = 'Linux'
    }
  }

  const displayModel = formatDisplayModel(brand, model)
  const autoName = displayModel
    ? `${displayModel} · ${browserTag}`
    : detectDefaultDeviceName()

  return {
    nativeDeviceId: '',
    brand,
    model,
    displayModel: displayModel || platform || 'Browser Device',
    platform: platform || (isMobile ? 'Mobile' : 'Desktop'),
    clientType,
    isMobile,
    autoName,
  }
}

export function getOrCreateDeviceId() {
  if (typeof window !== 'undefined' && window.SevencolsNative?.getDeviceInfo) {
    try {
      const info = JSON.parse(window.SevencolsNative.getDeviceInfo())
      if (info?.nativeDeviceId) {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(DEVICE_ID_KEY, info.nativeDeviceId)
        }
        return info.nativeDeviceId
      }
    } catch {
      // Fallback to localStorage UUID
    }
  }
  if (typeof localStorage === 'undefined') return generateDeviceId()
  let id = localStorage.getItem(DEVICE_ID_KEY)
  if (!id) {
    id = generateDeviceId()
    localStorage.setItem(DEVICE_ID_KEY, id)
  }
  return id
}

export function isCustomDeviceName() {
  if (typeof localStorage === 'undefined') return false
  return localStorage.getItem(DEVICE_NAME_CUSTOM_KEY) === '1'
}

export function getOrCreateDeviceName() {
  if (typeof localStorage === 'undefined') return detectDefaultDeviceName()
  let name = localStorage.getItem(DEVICE_NAME_KEY)
  if (!name) {
    name = detectDefaultDeviceName()
    localStorage.setItem(DEVICE_NAME_KEY, name)
  }
  return name
}

export function persistDeviceName(name, isCustom = true) {
  if (typeof localStorage !== 'undefined' && name) {
    localStorage.setItem(DEVICE_NAME_KEY, name)
    if (isCustom) {
      localStorage.setItem(DEVICE_NAME_CUSTOM_KEY, '1')
    }
  }
}

const initialState = {
  connected: false,
  deviceId: getOrCreateDeviceId(),
  deviceName: getOrCreateDeviceName(),
  activeDeviceId: null,
  devices: [],
  playback: {
    queue: [],
    playIndex: 0,
    playing: false,
    position: 0,
    duration: 0,
    volume: 1,
    mode: 'order',
    updatedAt: 0,
    rev: 0,
  },
}

export function isRemoteModeSelector(connectState) {
  if (!connectState?.activeDeviceId) return false
  if (connectState.activeDeviceId === connectState.deviceId) return false
  return (connectState.devices || []).some(
    (d) => d.id === connectState.activeDeviceId && d.online,
  )
}

export const connectReducer = (state = initialState, action) => {
  switch (action.type) {
    case CONNECT_SET_CONNECTION:
      return {
        ...state,
        connected: Boolean(action.data?.connected),
      }
    case CONNECT_SET_DEVICE_NAME: {
      const nextName = (action.data?.name || '').trim() || state.deviceName
      persistDeviceName(nextName, action.data?.isCustom !== false)
      return {
        ...state,
        deviceName: nextName,
      }
    }
    case CONNECT_SET_SNAPSHOT: {
      const snap = action.data || {}
      return {
        ...state,
        activeDeviceId:
          snap.activeDeviceId !== undefined
            ? snap.activeDeviceId
            : state.activeDeviceId,
        devices: Array.isArray(snap.devices) ? snap.devices : state.devices,
        playback: snap.playback
          ? {
              ...state.playback,
              ...snap.playback,
            }
          : state.playback,
      }
    }
    case CONNECT_SET_PROGRESS: {
      const prog = action.data || {}
      return {
        ...state,
        playback: {
          ...state.playback,
          position:
            typeof prog.position === 'number'
              ? prog.position
              : state.playback.position,
          duration:
            typeof prog.duration === 'number'
              ? prog.duration
              : state.playback.duration,
          playing:
            typeof prog.playing === 'boolean'
              ? prog.playing
              : state.playback.playing,
          updatedAt: prog.updatedAt || Date.now(),
        },
      }
    }
    default:
      return state
  }
}
