import React from 'react'
import PropTypes from 'prop-types'
import List from '@material-ui/core/List'
import { makeStyles } from '@material-ui/core/styles'
import { sanitizeListRestProps } from 'react-admin'
import { DurationField, SongContextMenu, RatingField } from './index'
import { setTrack } from '../actions'
import { useDispatch, useSelector } from 'react-redux'
import subsonic from '../subsonic'
import config from '../config'
import PlayingDark from '../icons/playing-dark.gif'
import PausedDark from '../icons/paused-dark.png'

const useStyles = makeStyles(
  {
    glassList: {
      width: '100%',
      maxWidth: '100%',
      boxSizing: 'border-box',
      background:
        'linear-gradient(165deg, rgba(28, 28, 32, 0.76) 0%, rgba(15, 15, 18, 0.88) 100%)',
      backdropFilter: 'blur(20px) saturate(140%)',
      WebkitBackdropFilter: 'blur(20px) saturate(140%)',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      borderRadius: 14,
      padding: 0,
      overflow: 'hidden',
      boxShadow:
        '0 18px 44px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.07)',
    },
    row: {
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      width: '100%',
      minWidth: 0,
      boxSizing: 'border-box',
      padding: '10px 8px 10px 12px',
      borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
      cursor: 'pointer',
      WebkitTapHighlightColor: 'transparent',
      transition: 'background-color 120ms ease',
      '&:last-child': {
        borderBottom: 'none',
      },
      '&:active': {
        backgroundColor: 'rgba(255, 255, 255, 0.07)',
      },
    },
    rowPlaying: {
      background:
        'linear-gradient(90deg, rgba(255, 102, 0, 0.16) 0%, rgba(255, 102, 0, 0.03) 75%, transparent 100%)',
      boxShadow: 'inset 3px 0 0 #FF6600',
    },
    thumbBox: {
      position: 'relative',
      width: 48,
      height: 48,
      borderRadius: 10,
      overflow: 'hidden',
      flexShrink: 0,
      backgroundColor: 'rgba(255, 255, 255, 0.05)',
      border: '1px solid rgba(255, 255, 255, 0.12)',
    },
    thumbBoxPlaying: {
      borderColor: 'rgba(255, 102, 0, 0.75)',
      boxShadow: '0 0 12px rgba(255, 102, 0, 0.3)',
    },
    thumb: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block',
    },
    thumbOverlay: {
      position: 'absolute',
      inset: 0,
      backgroundColor: 'rgba(10, 10, 10, 0.56)',
      backdropFilter: 'blur(2px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    },
    thumbStatusIcon: {
      width: 22,
      height: 22,
    },
    info: {
      flex: 1,
      minWidth: 0,
      overflow: 'hidden',
    },
    title: {
      fontFamily: '"Instrument Sans", sans-serif',
      fontWeight: 600,
      fontSize: 14,
      lineHeight: '19px',
      color: '#FFFFFF',
      display: '-webkit-box',
      WebkitLineClamp: 2,
      WebkitBoxOrient: 'vertical',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      wordBreak: 'break-word',
    },
    titlePlaying: {
      color: '#FF6600',
    },
    metaRow: {
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      marginTop: 3,
      minWidth: 0,
    },
    artist: {
      color: '#A3A3A3',
      fontSize: 12,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
      minWidth: 0,
      flexShrink: 1,
    },
    dot: {
      color: 'rgba(163, 163, 163, 0.45)',
      fontSize: 12,
      flexShrink: 0,
    },
    timeStamp: {
      color: '#A3A3A3',
      fontFamily: '"Spline Sans Mono", monospace',
      fontVariantNumeric: 'tabular-nums',
      fontSize: 11.5,
      flexShrink: 0,
    },
    ratingRow: {
      marginTop: 3,
      lineHeight: 1,
    },
    actions: {
      display: 'flex',
      alignItems: 'center',
      flexShrink: 0,
      color: '#D4D4D8',
      '& .MuiIconButton-root': {
        color: '#D4D4D8',
        padding: 6,
      },
    },
  },
  { name: 'RaSongSimpleList' },
)

export const SongSimpleList = ({
  basePath,
  className,
  classes: classesOverride,
  data,
  hasBulkActions,
  ids,
  loading,
  onToggleItem,
  selectedIds,
  total,
  onRowClick,
  onAddToPlaylist,
  showLove = false,
  ...rest
}) => {
  const dispatch = useDispatch()
  const currentTrack = useSelector((state) => state?.player?.current || {})
  const currentTrackId = currentTrack.trackId
  const paused = currentTrack.paused
  const classes = useStyles({ classes: classesOverride })
  return (
    (loading || total > 0) && (
      <List
        className={`${classes.glassList} ${className || ''}`}
        {...sanitizeListRestProps(rest)}
      >
        {ids.map((id) => {
          const record = data[id]
          if (!record) return null
          const isPlaying = Boolean(
            currentTrackId &&
              (currentTrackId === record.id ||
                currentTrackId === record.mediaFileId),
          )
          return (
            <div
              key={id}
              role="button"
              tabIndex={0}
              className={`${classes.row} ${
                isPlaying ? classes.rowPlaying : ''
              }`}
              onClick={() =>
                onRowClick
                  ? onRowClick(id, record)
                  : dispatch(setTrack(record))
              }
            >
              <div
                className={`${classes.thumbBox} ${
                  isPlaying ? classes.thumbBoxPlaying : ''
                }`}
              >
                <img
                  src={subsonic.getCoverArtUrl(record, 96)}
                  alt=""
                  className={classes.thumb}
                  loading="lazy"
                />
                {isPlaying && (
                  <div className={classes.thumbOverlay}>
                    <img
                      src={paused ? PausedDark : PlayingDark}
                      alt={paused ? 'paused' : 'playing'}
                      className={classes.thumbStatusIcon}
                    />
                  </div>
                )}
              </div>

              <div className={classes.info}>
                <div
                  className={`${classes.title} ${
                    isPlaying ? classes.titlePlaying : ''
                  }`}
                >
                  {record.title}
                </div>
                <div className={classes.metaRow}>
                  <span className={classes.artist}>{record.artist}</span>
                  <span className={classes.dot}>•</span>
                  <span className={classes.timeStamp}>
                    <DurationField record={record} source={'duration'} />
                  </span>
                </div>
                {config.enableStarRating && record.rating > 0 && (
                  <div className={classes.ratingRow}>
                    <RatingField
                      record={record}
                      source={'rating'}
                      resource={'song'}
                      size={'small'}
                    />
                  </div>
                )}
              </div>

              <div
                className={classes.actions}
                onClick={(e) => e.stopPropagation()}
              >
                <SongContextMenu
                  record={record}
                  visible={true}
                  showLove={showLove}
                  onAddToPlaylist={onAddToPlaylist}
                />
              </div>
            </div>
          )
        })}
      </List>
    )
  )
}

SongSimpleList.propTypes = {
  basePath: PropTypes.string,
  className: PropTypes.string,
  classes: PropTypes.object,
  data: PropTypes.object,
  hasBulkActions: PropTypes.bool,
  ids: PropTypes.array,
  loading: PropTypes.bool,
  onToggleItem: PropTypes.func,
  selectedIds: PropTypes.array,
  total: PropTypes.number,
}

SongSimpleList.defaultProps = {
  data: {},
  ids: [],
  hasBulkActions: false,
  selectedIds: [],
}
