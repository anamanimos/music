import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { makeStyles, Slider, IconButton, Tooltip } from '@material-ui/core'
import PlayArrowIcon from '@material-ui/icons/PlayArrow'
import PauseIcon from '@material-ui/icons/Pause'
import SkipPreviousIcon from '@material-ui/icons/SkipPrevious'
import SkipNextIcon from '@material-ui/icons/SkipNext'
import VolumeUpIcon from '@material-ui/icons/VolumeUp'
import VolumeMuteIcon from '@material-ui/icons/VolumeMute'
import RepeatIcon from '@material-ui/icons/Repeat'
import RepeatOneIcon from '@material-ui/icons/RepeatOne'
import ShuffleIcon from '@material-ui/icons/Shuffle'
import MusicNoteIcon from '@material-ui/icons/MusicNote'
import connectClient from './connectClient'
import DeviceConnectMenu from './DeviceConnectMenu'
import { openNowPlayingDetail } from '../audioplayer/NowPlayingDetail'
import subsonic from '../subsonic'
import { formatDuration } from '../utils'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const PLAY_MODES = ['order', 'orderLoop', 'singleLoop', 'shufflePlay']

const useStyles = makeStyles((theme) => ({
  bar: {
    position: 'fixed',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 99,
    backgroundColor: STUDIO_TOKENS.surface,
    borderTop: `1px solid ${STUDIO_TOKENS.outline}`,
    minHeight: 80,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    padding: '0 24px',
    paddingBottom: 'env(safe-area-inset-bottom, 0px)',
    boxSizing: 'border-box',
    [theme.breakpoints.down('sm')]: {
      minHeight: 68,
      padding: '6px 12px',
    },
    [theme.breakpoints.down('xs')]: {
      bottom: 'calc(60px + env(safe-area-inset-bottom, 0px))',
      paddingBottom: 6,
    },
  },
  banner: {
    position: 'fixed',
    bottom: 0,
    left: 0,
    right: 0,
    height: 20,
    pointerEvents: 'none',
  },
  inner: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 20,
    width: '100%',
    [theme.breakpoints.down('sm')]: {
      gap: 10,
    },
  },
  leftTrack: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
    flex: '1 1 260px',
    maxWidth: 340,
    [theme.breakpoints.down('sm')]: {
      maxWidth: 'none',
      flex: '1 1 auto',
      gap: 10,
    },
  },
  cover: {
    width: 48,
    height: 48,
    borderRadius: 8,
    objectFit: 'cover',
    flexShrink: 0,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    [theme.breakpoints.down('sm')]: {
      width: 44,
      height: 44,
    },
  },
  meta: {
    minWidth: 0,
    flex: 1,
  },
  titleLink: {
    display: 'block',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurface,
    textDecoration: 'none',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    '&:hover': {
      color: STUDIO_TOKENS.primary,
    },
    [theme.breakpoints.down('sm')]: {
      fontSize: 13,
    },
  },
  subRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
    marginTop: 2,
  },
  artist: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    color: STUDIO_TOKENS.onSurfaceVariant,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  deviceTag: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 10,
    fontWeight: 600,
    color: STUDIO_TOKENS.success,
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    border: '1px solid rgba(34, 197, 94, 0.4)',
    borderRadius: 9999,
    padding: '1px 7px',
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  centerSection: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 2,
    flex: '1 1 420px',
    maxWidth: 580,
    [theme.breakpoints.down('sm')]: {
      flex: '0 0 auto',
    },
  },
  controls: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    [theme.breakpoints.down('sm')]: {
      gap: 2,
    },
  },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    border: 'none',
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    boxShadow: '0 6px 18px rgba(255, 102, 0, 0.28)',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.primaryHover,
    },
    [theme.breakpoints.down('sm')]: {
      width: 36,
      height: 36,
    },
  },
  progressRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    [theme.breakpoints.down('sm')]: {
      display: 'none',
    },
  },
  mobileTopProgress: {
    display: 'none',
    [theme.breakpoints.down('sm')]: {
      display: 'block',
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 3,
      backgroundColor: '#242424',
    },
  },
  mobileTopProgressFill: {
    height: '100%',
    backgroundColor: STUDIO_TOKENS.primary,
    transition: 'width 200ms linear',
  },
  time: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    fontVariantNumeric: 'tabular-nums',
    color: STUDIO_TOKENS.onSurfaceVariant,
    minWidth: 36,
    textAlign: 'center',
  },
  slider: {
    color: STUDIO_TOKENS.primary,
    padding: '8px 0',
    '& .MuiSlider-rail': {
      backgroundColor: '#242424',
      height: 5,
      borderRadius: 9999,
    },
    '& .MuiSlider-track': {
      height: 5,
      borderRadius: 9999,
    },
    '& .MuiSlider-thumb': {
      width: 11,
      height: 11,
      marginTop: -3,
      marginLeft: -5,
    },
  },
  rightControls: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flex: '0 0 auto',
    [theme.breakpoints.down('sm')]: {
      display: 'none',
    },
  },
  mobileDeviceWrap: {
    display: 'none',
    [theme.breakpoints.down('sm')]: {
      display: 'inline-flex',
    },
  },
  volumeSlider: {
    width: 90,
    color: STUDIO_TOKENS.primary,
  },
  hideSm: {
    [theme.breakpoints.down('sm')]: {
      display: 'none',
    },
  },
}))

const RemotePlayerBar = () => {
  const classes = useStyles()
  const connect = useSelector((state) => state.connect || {})
  const playback = connect.playback || {}
  const queue = playback.queue || []
  const playIndex = Math.max(0, Math.min(queue.length - 1, playback.playIndex || 0))
  const currentItem = queue[playIndex]
  const currentSong = currentItem?.song || currentItem
  const activeDevice = (connect.devices || []).find(
    (d) => d.id === connect.activeDeviceId,
  )

  const [displayPos, setDisplayPos] = useState(playback.position || 0)
  const [draggingPos, setDraggingPos] = useState(null)

  useEffect(() => {
    const syncPosition = () => {
      if (!playback.playing) {
        setDisplayPos(playback.position || 0)
        return
      }
      const elapsed = Math.max(0, (Date.now() - (playback.updatedAt || Date.now())) / 1000)
      const next = (playback.position || 0) + elapsed
      setDisplayPos(
        playback.duration > 0 ? Math.min(playback.duration, next) : next,
      )
    }

    syncPosition()
    if (!playback.playing) return undefined
    const timer = setInterval(syncPosition, 250)
    return () => clearInterval(timer)
  }, [playback.position, playback.duration, playback.playing, playback.updatedAt])

  const effectivePos = draggingPos !== null ? draggingPos : displayPos
  const duration = playback.duration || currentItem?.duration || 0
  const progressPct = duration > 0 ? Math.min(100, (effectivePos / duration) * 100) : 0

  const coverUrl = currentItem?.isRadio
    ? currentItem.cover
    : currentItem?.trackId
      ? subsonic.getCoverArtUrl(
          {
            id: currentItem.trackId,
            updatedAt: currentSong?.updatedAt,
            album: currentSong?.album,
          },
          300,
        )
      : ''

  const albumLink = currentItem?.isRadio
    ? `/radio/${currentItem.trackId}/show`
    : currentSong?.albumId
      ? `/album/${currentSong.albumId}/show`
      : '/album'

  const cycleMode = () => {
    const idx = PLAY_MODES.indexOf(playback.mode || 'order')
    const nextMode = PLAY_MODES[(idx + 1) % PLAY_MODES.length]
    connectClient.sendCommand('set_mode', { mode: nextMode })
  }

  const ModeIcon =
    playback.mode === 'singleLoop'
      ? RepeatOneIcon
      : playback.mode === 'shufflePlay'
        ? ShuffleIcon
        : RepeatIcon

  return (
    <div className={classes.bar} role="region" aria-label="Remote player control">
      <div className={classes.mobileTopProgress}>
        <div
          className={classes.mobileTopProgressFill}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className={classes.inner}>
        <div
          className={classes.leftTrack}
          style={{ cursor: currentItem?.name ? 'pointer' : 'default' }}
          onClick={() => {
            if (currentItem?.name) openNowPlayingDetail()
          }}
        >
          <div className={classes.cover}>
            {coverUrl ? (
              <img
                src={coverUrl}
                alt={currentItem?.name || 'Cover'}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <MusicNoteIcon style={{ color: STUDIO_TOKENS.outlineVariant }} />
            )}
          </div>
          <div className={classes.meta}>
            <Link
              to={albumLink}
              className={classes.titleLink}
              onClick={(e) => {
                if (window.innerWidth < 810) {
                  e.preventDefault()
                } else {
                  e.stopPropagation()
                }
              }}
            >
              {currentItem?.name || 'Remote Speaker Ready'}
            </Link>
            <div className={classes.subRow}>
              <span className={classes.artist}>
                {currentItem?.singer || 'Select a song to play'}
              </span>
              {activeDevice && (
                <span className={classes.deviceTag}>
                  on {activeDevice.name}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className={classes.centerSection}>
          <div className={classes.controls}>
            <span className={classes.hideSm}>
              <Tooltip title={`Mode: ${playback.mode || 'order'}`}>
                <IconButton
                  size="small"
                  onClick={cycleMode}
                  style={{
                    color:
                      playback.mode && playback.mode !== 'order'
                        ? STUDIO_TOKENS.primary
                        : STUDIO_TOKENS.onSurfaceVariant,
                  }}
                >
                  <ModeIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </span>

            <IconButton
              size="small"
              aria-label="Previous track"
              onClick={() => connectClient.sendCommand('prev')}
              style={{ color: STUDIO_TOKENS.onSurfaceVariant }}
            >
              <SkipPreviousIcon />
            </IconButton>

            <button
              type="button"
              className={classes.playBtn}
              aria-label={playback.playing ? 'Pause remote' : 'Play remote'}
              onClick={() => connectClient.sendCommand('toggle_play')}
            >
              {playback.playing ? <PauseIcon /> : <PlayArrowIcon />}
            </button>

            <IconButton
              size="small"
              aria-label="Next track"
              onClick={() => connectClient.sendCommand('next')}
              style={{ color: STUDIO_TOKENS.onSurfaceVariant }}
            >
              <SkipNextIcon />
            </IconButton>

            <span className={classes.mobileDeviceWrap}>
              <DeviceConnectMenu
                anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
              />
            </span>
          </div>

          <div className={classes.progressRow}>
            <span className={classes.time}>{formatDuration(effectivePos)}</span>
            <Slider
              className={classes.slider}
              min={0}
              max={duration || 100}
              value={Math.min(duration || 100, effectivePos)}
              onChange={(_, val) => setDraggingPos(val)}
              onChangeCommitted={(_, val) => {
                setDraggingPos(null)
                connectClient.sendCommand('seek', { position: val })
              }}
              aria-label="Seek remote track"
            />
            <span className={classes.time}>{formatDuration(duration)}</span>
          </div>
        </div>

        <div className={classes.rightControls}>
          <IconButton
            size="small"
            aria-label="Mute remote"
            onClick={() =>
              connectClient.sendCommand('set_volume', {
                volume: (playback.volume || 0) > 0 ? 0 : 0.8,
              })
            }
            style={{ color: STUDIO_TOKENS.onSurfaceVariant }}
          >
            {(playback.volume || 0) === 0 ? (
              <VolumeMuteIcon fontSize="small" />
            ) : (
              <VolumeUpIcon fontSize="small" />
            )}
          </IconButton>
          <Slider
            className={`${classes.slider} ${classes.volumeSlider}`}
            min={0}
            max={1}
            step={0.02}
            value={playback.volume ?? 1}
            onChange={(_, val) =>
              connectClient.sendCommand('set_volume', { volume: val })
            }
            aria-label="Remote volume"
          />
          <DeviceConnectMenu
            anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
          />
        </div>
      </div>
    </div>
  )
}

export default RemotePlayerBar
