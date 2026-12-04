export const CONNECT_SET_SNAPSHOT = 'CONNECT_SET_SNAPSHOT'
export const CONNECT_SET_PROGRESS = 'CONNECT_SET_PROGRESS'
export const CONNECT_SET_CONNECTION = 'CONNECT_SET_CONNECTION'
export const CONNECT_SET_DEVICE_NAME = 'CONNECT_SET_DEVICE_NAME'
export const PLAYER_HYDRATE_QUEUE = 'PLAYER_HYDRATE_QUEUE'

export const setConnectSnapshot = (snapshot) => ({
  type: CONNECT_SET_SNAPSHOT,
  data: snapshot,
})

export const setConnectProgress = (progress) => ({
  type: CONNECT_SET_PROGRESS,
  data: progress,
})

export const setConnectConnection = (connected) => ({
  type: CONNECT_SET_CONNECTION,
  data: { connected },
})

export const setConnectDeviceName = (name) => ({
  type: CONNECT_SET_DEVICE_NAME,
  data: { name },
})

export const hydrateQueue = (playback, meta = { fromConnect: true }) => ({
  type: PLAYER_HYDRATE_QUEUE,
  data: playback,
  meta,
})
