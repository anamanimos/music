import {
  CONNECT_SET_CONNECTION,
  CONNECT_SET_DEVICE_NAME,
  CONNECT_SET_PROGRESS,
  CONNECT_SET_SNAPSHOT,
} from './connectActions'

const DEVICE_ID_KEY = 'nd_connect_device_id'
const DEVICE_NAME_KEY = 'nd_connect_device_name'

function generateDeviceId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `dev-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`
}

export function detectDefaultDeviceName() {
  if (typeof navigator === 'undefined') return 'Browser Device'
  const ua = navigator.userAgent || ''
  let os = 'Desktop'
  if (/Android/i.test(ua)) os = 'Android'
  else if (/iPhone/i.test(ua)) os = 'iPhone'
  else if (/iPad/i.test(ua)) os = 'iPad'
  else if (/Windows/i.test(ua)) os = 'Windows PC'
  else if (/Macintosh/i.test(ua)) os = 'Mac'
  else if (/Linux/i.test(ua)) os = 'Linux PC'

  let browser = 'Browser'
  if (/Edg\//i.test(ua)) browser = 'Edge'
  else if (/Chrome\//i.test(ua)) browser = 'Chrome'
  else if (/Firefox\//i.test(ua)) browser = 'Firefox'
  else if (/Safari\//i.test(ua)) browser = 'Safari'

  return `${os} · ${browser}`
}

export function getOrCreateDeviceId() {
  if (typeof localStorage === 'undefined') return generateDeviceId()
  let id = localStorage.getItem(DEVICE_ID_KEY)
  if (!id) {
    id = generateDeviceId()
    localStorage.setItem(DEVICE_ID_KEY, id)
  }
  return id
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

export function persistDeviceName(name) {
  if (typeof localStorage !== 'undefined' && name) {
    localStorage.setItem(DEVICE_NAME_KEY, name)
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
      persistDeviceName(nextName)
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
