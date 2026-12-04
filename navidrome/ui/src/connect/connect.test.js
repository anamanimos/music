import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  connectReducer,
  isRemoteModeSelector,
} from './connectReducer'
import {
  setConnectSnapshot,
  setConnectProgress,
  hydrateQueue,
} from './connectActions'
import { connectMiddleware } from './connectMiddleware'
import connectClient from './connectClient'
import { playTracks, clearQueue, setVolume } from '../actions'
import { playerReducer } from '../reducers/playerReducer'

describe('connectReducer & isRemoteModeSelector', () => {
  it('identifies remote mode when an online device other than self is active', () => {
    let state = connectReducer(undefined, { type: '@@INIT' })
    state = connectReducer(
      state,
      setConnectSnapshot({
        activeDeviceId: 'remote-pc',
        devices: [
          { id: state.deviceId, name: 'HP', online: true },
          { id: 'remote-pc', name: 'PC Kasir', online: true },
        ],
      }),
    )
    expect(isRemoteModeSelector(state)).toBe(true)

    state = connectReducer(
      state,
      setConnectSnapshot({ activeDeviceId: state.deviceId }),
    )
    expect(isRemoteModeSelector(state)).toBe(false)
  })

  it('updates live progress cleanly', () => {
    let state = connectReducer(undefined, { type: '@@INIT' })
    state = connectReducer(
      state,
      setConnectProgress({ position: 42.5, duration: 180, playing: true, updatedAt: 1000 }),
    )
    expect(state.playback.position).toBe(42.5)
    expect(state.playback.duration).toBe(180)
    expect(state.playback.playing).toBe(true)
  })
})

describe('connectMiddleware', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('forwards play/clear/volume commands remotely when in remote mode', () => {
    const sendSpy = vi.spyOn(connectClient, 'sendCommand').mockReturnValue(true)
    const next = vi.fn()
    const fakeStore = {
      getState: () => ({
        connect: {
          deviceId: 'hp-1',
          activeDeviceId: 'pc-1',
          devices: [{ id: 'pc-1', online: true }],
        },
      }),
    }

    const mw = connectMiddleware(fakeStore)(next)
    mw(playTracks({ s1: { id: 's1', title: 'Tak Bertuan', artist: 'Superiots' } }, ['s1'], 's1'))
    expect(next).not.toHaveBeenCalled()
    expect(sendSpy).toHaveBeenCalledWith('replace_queue', expect.objectContaining({
      playIndex: 0,
      autoPlay: true,
    }))

    mw(setVolume(0.65))
    expect(sendSpy).toHaveBeenCalledWith('set_volume', { volume: 0.65 })

    mw(clearQueue())
    expect(sendSpy).toHaveBeenCalledWith('clear_queue')

    // Actions marked fromConnect bypass interception
    mw({ ...clearQueue(), meta: { fromConnect: true } })
    expect(next).toHaveBeenCalledTimes(1)
  })
})

describe('playerReducer PLAYER_HYDRATE_QUEUE', () => {
  it('rebuilds queue using local track metadata and preserves playIndex/position intent', () => {
    const res = playerReducer(
      undefined,
      hydrateQueue({
        items: [
          { trackId: 'a1', song: { id: 'a1', title: 'Song 1', artist: 'Band' } },
          { trackId: 'a2', song: { id: 'a2', title: 'Song 2', artist: 'Band' } },
        ],
        playIndex: 1,
        autoPlay: true,
        volume: 0.5,
        mode: 'orderLoop',
      }),
    )
    expect(res.queue).toHaveLength(2)
    expect(res.playIndex).toBe(1)
    expect(res.savedPlayIndex).toBe(1)
    expect(res.autoPlay).toBe(true)
    expect(res.volume).toBe(0.5)
    expect(res.mode).toBe('orderLoop')
  })
})
