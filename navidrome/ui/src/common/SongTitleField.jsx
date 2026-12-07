import { makeStyles } from '@material-ui/core/styles'
import React from 'react'
import PropTypes from 'prop-types'
import { useSelector } from 'react-redux'
import { FunctionField } from 'react-admin'
import { useTheme } from '@material-ui/core/styles'
import subsonic from '../subsonic'
import PlayingLight from '../icons/playing-light.gif'
import PlayingDark from '../icons/playing-dark.gif'
import PausedLight from '../icons/paused-light.png'
import PausedDark from '../icons/paused-dark.png'

const useStyles = makeStyles((theme) => ({
  rowWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  thumbBox: {
    position: 'relative',
    width: 40,
    height: 40,
    borderRadius: 8,
    overflow: 'hidden',
    flexShrink: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)',
  },
  thumbBoxPlaying: {
    border: '1px solid rgba(255, 102, 0, 0.75)',
    boxShadow: '0 0 14px rgba(255, 102, 0, 0.28)',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
  },
  thumbOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(10, 10, 10, 0.58)',
    backdropFilter: 'blur(2px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbPlayIcon: {
    width: 22,
    height: 22,
  },
  icon: {
    width: '32px',
    height: '32px',
    verticalAlign: 'text-top',
    marginLeft: '-8px',
    marginTop: '-7px',
    paddingRight: '3px',
  },
  text: {
    verticalAlign: 'text-top',
    fontWeight: 600,
    color: theme.palette.text.primary,
  },
  textPlaying: {
    color: '#FF6600',
  },
  subtitle: {
    opacity: 0.55,
    fontWeight: 400,
  },
}))

export const SongTitleField = ({
  showTrackNumbers,
  showCoverArt,
  ...props
}) => {
  const theme = useTheme()
  const classes = useStyles()
  const { record } = props
  const currentTrack = useSelector((state) => state?.player?.current || {})
  const currentId = currentTrack.trackId
  const paused = currentTrack.paused
  const isCurrent =
    currentId && (currentId === record.id || currentId === record.mediaFileId)

  const subtitle = record?.tags?.['subtitle']

  const trackName = (r) => {
    const name = r.title
    if (r.trackNumber && showTrackNumbers) {
      return r.trackNumber.toString().padStart(2, '0') + ' ' + name
    }
    if (subtitle) {
      return (
        <>
          {name}
          <span className={classes.subtitle}>{' (' + subtitle + ')'}</span>
        </>
      )
    }
    return name
  }

  const statusSrc = paused
    ? theme.palette.type === 'light'
      ? PausedLight
      : PausedDark
    : theme.palette.type === 'light'
      ? PlayingLight
      : PlayingDark

  const Icon = () => (
    <img
      src={statusSrc}
      className={classes.icon}
      alt={paused ? 'paused' : 'playing'}
    />
  )

  if (showCoverArt) {
    return (
      <div className={classes.rowWrap}>
        <div
          className={`${classes.thumbBox} ${
            isCurrent ? classes.thumbBoxPlaying : ''
          }`}
        >
          <img
            src={subsonic.getCoverArtUrl(record, 96)}
            alt=""
            className={classes.thumbImg}
            loading="lazy"
          />
          {isCurrent && (
            <div className={classes.thumbOverlay}>
              <img
                src={statusSrc}
                className={classes.thumbPlayIcon}
                alt={paused ? 'paused' : 'playing'}
              />
            </div>
          )}
        </div>
        <FunctionField
          {...props}
          source="title"
          render={trackName}
          className={`${classes.text} ${isCurrent ? classes.textPlaying : ''}`}
        />
      </div>
    )
  }

  return (
    <>
      {isCurrent && <Icon />}
      <FunctionField
        {...props}
        source="title"
        render={trackName}
        className={`${classes.text} ${isCurrent ? classes.textPlaying : ''}`}
      />
    </>
  )
}

SongTitleField.propTypes = {
  record: PropTypes.object,
  showTrackNumbers: PropTypes.bool,
  showCoverArt: PropTypes.bool,
}

SongTitleField.defaultProps = {
  record: {},
  showTrackNumbers: false,
  showCoverArt: false,
}
