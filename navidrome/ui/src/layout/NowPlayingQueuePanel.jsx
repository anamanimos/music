import React, { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { makeStyles } from '@material-ui/core'
import CloseIcon from '@material-ui/icons/Close'
import MusicNoteIcon from '@material-ui/icons/MusicNote'
import { clearQueue, playTracks } from '../actions'
import connectClient from '../connect/connectClient'
import { isRemoteModeSelector } from '../connect/connectReducer'
import subsonic from '../subsonic'
import { formatDuration } from '../utils'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'
import { openNowPlayingDetail } from '../audioplayer/NowPlayingDetail'

const useStyles = makeStyles({
  panel: {
    width: 320,
    flexShrink: 0,
    backgroundColor: STUDIO_TOKENS.surface,
    borderLeft: `1px solid ${STUDIO_TOKENS.outline}`,
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    position: 'sticky',
    top: 0,
    alignSelf: 'flex-start',
  },
  header: {
    height: 64,
    padding: '0 24px',
    borderBottom: '1px solid rgba(42, 42, 42, 0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
  },
  title: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 16,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
  },
  closeBtn: {
    border: 'none',
    background: 'transparent',
    color: STUDIO_TOKENS.onSurfaceVariant,
    cursor: 'pointer',
    padding: 4,
    borderRadius: 9999,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'color 120ms ease-out',
    '&:hover': {
      color: STUDIO_TOKENS.onSurface,
    },
  },
  body: {
    padding: 24,
    display: 'flex',
    flexDirection: 'column',
    gap: 24,
    overflowY: 'auto',
    flex: 1,
    paddingBottom: 112,
  },
  coverBox: {
    aspectRatio: '1',
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    boxShadow: '0 16px 36px rgba(0, 0, 0, 0.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
  },
  trackHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  trackMeta: {
    minWidth: 0,
    flex: 1,
  },
  trackName: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 20,
    fontWeight: 700,
    lineHeight: '28px',
    color: STUDIO_TOKENS.onSurface,
    textDecoration: 'none',
    display: 'block',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    '&:hover': {
      color: STUDIO_TOKENS.primary,
    },
  },
  trackArtist: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    color: STUDIO_TOKENS.onSurfaceVariant,
    textDecoration: 'none',
    display: 'block',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    '&:hover': {
      color: STUDIO_TOKENS.onSurface,
    },
  },
  codecBadge: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 12,
    fontWeight: 500,
    color: STUDIO_TOKENS.primary,
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    padding: '2px 8px',
    borderRadius: 4,
    flexShrink: 0,
    textTransform: 'uppercase',
  },
  queueHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  queueHeading: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
  },
  clearBtn: {
    border: 'none',
    background: 'transparent',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurfaceVariant,
    cursor: 'pointer',
    '&:hover': {
      color: STUDIO_TOKENS.primary,
    },
  },
  queueList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  queueItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: 8,
    borderRadius: 8,
    cursor: 'pointer',
    transition: 'background-color 120ms ease-out',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.surfaceContainer,
    },
    '&:hover $queueItemTitle': {
      color: STUDIO_TOKENS.primary,
    },
  },
  queueItemActive: {
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
  },
  queueThumb: {
    width: 40,
    height: 40,
    borderRadius: 4,
    objectFit: 'cover',
    flexShrink: 0,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
  },
  queueItemMeta: {
    minWidth: 0,
    flex: 1,
  },
  queueItemTitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  queueItemArtist: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  duration: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 12,
    fontVariantNumeric: 'tabular-nums',
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  empty: {
    padding: '24px 0',
    textAlign: 'center',
    color: STUDIO_TOKENS.onSurfaceVariant,
    fontSize: 13,
    lineHeight: '20px',
  },
})

const NowPlayingQueuePanel = ({ onClose }) => {
  const classes = useStyles()
  const dispatch = useDispatch()
  const playerState = useSelector((state) => state.player)
  const connectState = useSelector((state) => state.connect || {})
  const isRemoteMode = isRemoteModeSelector(connectState)
  const activeDevice = (connectState.devices || []).find(
    (d) => d.id === connectState.activeDeviceId,
  )

  const remotePlayback = connectState.playback || {}
  const rawQueue = isRemoteMode ? remotePlayback.queue || [] : playerState?.queue || []
  const queue = rawQueue.map((item) => {
    if (!isRemoteMode) return item
    const song = item.song || item
    return {
      ...item,
      cover: item.isRadio
        ? item.cover
        : item.trackId
          ? subsonic.getCoverArtUrl(
              {
                id: item.trackId,
                updatedAt: song?.updatedAt,
                album: song?.album,
              },
              300,
            )
          : '',
    }
  })

  const remotePlayIdx = Math.max(
    0,
    Math.min(Math.max(0, queue.length - 1), remotePlayback.playIndex || 0),
  )
  const current = isRemoteMode
    ? queue[remotePlayIdx] || {}
    : playerState?.current || {}
  const currentSong = isRemoteMode
    ? current?.song || current
    : current?.song || queue[playerState?.savedPlayIndex || 0]?.song
  const currentCover = isRemoteMode
    ? current?.cover
    : current?.cover || queue[playerState?.savedPlayIndex || 0]?.cover

  const handlePlayQueueItem = useCallback(
    (clickedItem, idx) => {
      if (isRemoteMode) {
        connectClient.sendCommand('play_index', { index: idx })
        return
      }
      const songs = queue.filter((q) => q.song && !q.isRadio).map((q) => q.song)
      if (!songs.length || !clickedItem?.song) return
      const data = {}
      const ids = []
      songs.forEach((s) => {
        const key = s.mediaFileId || s.id
        data[key] = s
        ids.push(key)
      })
      const targetKey = clickedItem.song.mediaFileId || clickedItem.song.id
      dispatch(playTracks(data, ids, targetKey))
    },
    [queue, dispatch, isRemoteMode],
  )

  return (
    <aside className={classes.panel} aria-label="Now Playing">
      <div className={classes.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <h2 className={classes.title}>Now Playing</h2>
          {isRemoteMode && activeDevice && (
            <span
              className={classes.codecBadge}
              style={{
                backgroundColor: 'rgba(34, 197, 94, 0.14)',
                color: STUDIO_TOKENS.success,
              }}
            >
              {activeDevice.name}
            </span>
          )}
        </div>
        <button
          type="button"
          aria-label="Close Now Playing panel"
          className={classes.closeBtn}
          onClick={onClose}
        >
          <CloseIcon fontSize="small" />
        </button>
      </div>

      <div className={classes.body}>
        {currentSong ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              className={classes.coverBox}
              style={{ cursor: 'pointer' }}
              onClick={openNowPlayingDetail}
              title="Open full-screen Now Playing"
            >
              {currentCover ? (
                <img
                  src={currentCover}
                  alt={currentSong.title || currentSong.name}
                  className={classes.coverImg}
                />
              ) : (
                <MusicNoteIcon
                  style={{ fontSize: 56, color: STUDIO_TOKENS.outlineVariant }}
                />
              )}
            </div>
            <div className={classes.trackHeader}>
              <div className={classes.trackMeta}>
                <Link
                  to={
                    currentSong.albumId
                      ? `/album/${currentSong.albumId}/show`
                      : '/album'
                  }
                  className={classes.trackName}
                >
                  {currentSong.title || currentSong.name}
                </Link>
                <Link
                  to={
                    currentSong.artistId
                      ? `/artist/${currentSong.artistId}/show`
                      : '/artist'
                  }
                  className={classes.trackArtist}
                >
                  {currentSong.artist || currentSong.albumArtist || 'Unknown Artist'}
                </Link>
              </div>
              {currentSong.suffix && (
                <span className={classes.codecBadge}>{currentSong.suffix}</span>
              )}
            </div>
          </div>
        ) : (
          <div className={classes.empty}>
            No track playing. Select any album, artist, or song to start listening.
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className={classes.queueHeader}>
            <h3 className={classes.queueHeading}>Next in Queue</h3>
            {queue.length > 0 && (
              <button
                type="button"
                className={classes.clearBtn}
                onClick={() => dispatch(clearQueue())}
              >
                Clear
              </button>
            )}
          </div>

          {queue.length === 0 ? (
            <div className={classes.empty}>Queue is empty</div>
          ) : (
            <div className={classes.queueList}>
              {queue.map((item, idx) => {
                const isPlaying = isRemoteMode
                  ? idx === remotePlayIdx
                  : current?.uuid && current.uuid === item.uuid
                return (
                  <div
                    key={item.uuid || `${item.trackId}-${idx}`}
                    className={`${classes.queueItem} ${
                      isPlaying ? classes.queueItemActive : ''
                    }`}
                    onClick={() => handlePlayQueueItem(item, idx)}
                  >
                    <img
                      src={item.cover}
                      alt={item.name}
                      className={classes.queueThumb}
                    />
                    <div className={classes.queueItemMeta}>
                      <p
                        className={classes.queueItemTitle}
                        style={
                          isPlaying ? { color: STUDIO_TOKENS.primary } : undefined
                        }
                      >
                        {item.name}
                      </p>
                      <p className={classes.queueItemArtist}>{item.singer}</p>
                    </div>
                    {item.duration != null && (
                      <span className={classes.duration}>
                        {formatDuration(item.duration)}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}

export default NowPlayingQueuePanel
