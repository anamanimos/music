import {
  PLAYER_ADD_TRACKS,
  PLAYER_CLEAR_QUEUE,
  PLAYER_PLAY_NEXT,
  PLAYER_PLAY_TRACKS,
  PLAYER_SET_MODE,
  PLAYER_SET_TRACK,
  PLAYER_SET_VOLUME,
} from '../actions'
import connectClient, { serializeQueueItem } from './connectClient'
import { isRemoteModeSelector } from './connectReducer'

function mapSongsObjectToItems(data = {}, selectedId = null) {
  const keys = Object.keys(data)
  let playIndex = 0
  const items = keys
    .map((key, idx) => {
      if (selectedId && key === selectedId) {
        playIndex = idx
      }
      return serializeQueueItem({ song: data[key] })
    })
    .filter(Boolean)
  return { items, playIndex }
}

export const connectMiddleware = (store) => (next) => (action) => {
  if (action?.meta?.fromConnect) {
    return next(action)
  }

  const state = store.getState()
  if (!isRemoteModeSelector(state?.connect)) {
    return next(action)
  }

  switch (action.type) {
    case PLAYER_PLAY_TRACKS: {
      const { items, playIndex } = mapSongsObjectToItems(action.data, action.id)
      if (items.length > 0) {
        connectClient.sendCommand('replace_queue', {
          items,
          playIndex,
          autoPlay: true,
        })
      }
      return action
    }

    case PLAYER_SET_TRACK: {
      const item = serializeQueueItem({ song: action.data })
      if (item) {
        connectClient.sendCommand('replace_queue', {
          items: [item],
          playIndex: 0,
          autoPlay: true,
        })
      }
      return action
    }

    case PLAYER_ADD_TRACKS: {
      const { items } = mapSongsObjectToItems(action.data)
      if (items.length > 0) {
        connectClient.sendCommand('add_tracks', { items, playNext: false })
      }
      return action
    }

    case PLAYER_PLAY_NEXT: {
      const { items } = mapSongsObjectToItems(action.data)
      if (items.length > 0) {
        connectClient.sendCommand('add_tracks', { items, playNext: true })
      }
      return action
    }

    case PLAYER_CLEAR_QUEUE:
      connectClient.sendCommand('clear_queue')
      return action

    case PLAYER_SET_MODE:
      connectClient.sendCommand('set_mode', { mode: action.data?.mode })
      return action

    case PLAYER_SET_VOLUME:
      connectClient.sendCommand('set_volume', { volume: action.data?.volume })
      return action

    default:
      return next(action)
  }
}
