import { describe, it, expect } from 'vitest'
import { findLocalSongMatch } from './localMatch'

describe('findLocalSongMatch', () => {
  const localSongs = [
    { id: '1', title: 'Looped', artist: 'Kiasmos', album: 'Kiasmos' },
    { id: '2', title: 'Swayed', artist: 'Kiasmos', album: 'Blurred' },
  ]

  it('matches YouTube "Artist - Title (Official Video)" against local song', () => {
    const match = findLocalSongMatch(
      {
        id: '7tqCc6H51jw',
        title: 'Kiasmos - Looped (Official Audio)',
        channelTitle: 'Erased Tapes',
      },
      localSongs,
    )
    expect(match?.id).toBe('1')
  })

  it('returns null when song is not in local library', () => {
    const match = findLocalSongMatch(
      {
        id: 'xyz',
        title: 'Unknown Band - Missing Track',
        channelTitle: 'Some Channel',
      },
      localSongs,
    )
    expect(match).toBeNull()
  })
})
