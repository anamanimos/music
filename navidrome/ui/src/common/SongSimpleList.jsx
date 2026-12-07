import React from 'react'
import PropTypes from 'prop-types'
import List from '@material-ui/core/List'
import ListItem from '@material-ui/core/ListItem'
import ListItemIcon from '@material-ui/core/ListItemIcon'
import ListItemSecondaryAction from '@material-ui/core/ListItemSecondaryAction'
import ListItemText from '@material-ui/core/ListItemText'
import { makeStyles } from '@material-ui/core/styles'
import { sanitizeListRestProps } from 'react-admin'
import { DurationField, SongContextMenu, RatingField } from './index'
import { setTrack } from '../actions'
import { useDispatch, useSelector } from 'react-redux'
import subsonic from '../subsonic'
import config from '../config'

const useStyles = makeStyles(
  {
    glassList: {
      background:
        'linear-gradient(165deg, rgba(28, 28, 32, 0.72) 0%, rgba(15, 15, 18, 0.86) 100%)',
      backdropFilter: 'blur(20px) saturate(140%)',
      WebkitBackdropFilter: 'blur(20px) saturate(140%)',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      borderRadius: 14,
      padding: 0,
      overflow: 'hidden',
      boxShadow:
        '0 18px 44px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.07)',
    },
    link: {
      textDecoration: 'none',
      color: 'inherit',
    },
    listItem: {
      padding: '10px 44px 10px 12px',
      borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
      gap: 12,
      transition: 'background-color 120ms ease',
      '&:hover': {
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
      },
    },
    listItemPlaying: {
      background:
        'linear-gradient(90deg, rgba(255, 102, 0, 0.14) 0%, rgba(255, 102, 0, 0.03) 70%, transparent 100%)',
      boxShadow: 'inset 3px 0 0 #FF6600',
    },
    thumb: {
      width: 46,
      height: 46,
      borderRadius: 8,
      objectFit: 'cover',
      flexShrink: 0,
      backgroundColor: 'rgba(255, 255, 255, 0.05)',
      border: '1px solid rgba(255, 255, 255, 0.1)',
    },
    title: {
      fontFamily: '"Instrument Sans", sans-serif',
      fontWeight: 600,
      fontSize: 14,
      lineHeight: '19px',
      color: '#FFFFFF',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
    titlePlaying: {
      color: '#FF6600',
    },
    secondary: {
      marginTop: 2,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    artist: {
      color: '#A3A3A3',
      fontSize: 12,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
      flex: 1,
      minWidth: 0,
    },
    timeStamp: {
      color: '#A3A3A3',
      fontFamily: '"Spline Sans Mono", monospace',
      fontVariantNumeric: 'tabular-nums',
      fontSize: 12,
      flexShrink: 0,
    },
    rightIcon: {
      right: 4,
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
  ...rest
}) => {
  const dispatch = useDispatch()
  const currentTrackId = useSelector((state) => state?.player?.current?.trackId)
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
            <span key={id} onClick={() => dispatch(setTrack(record))}>
              <ListItem
                className={`${classes.listItem} ${
                  isPlaying ? classes.listItemPlaying : ''
                }`}
                button={true}
              >
                <img
                  src={subsonic.getCoverArtUrl(record, 96)}
                  alt=""
                  className={classes.thumb}
                  loading="lazy"
                />
                <ListItemText
                  style={{ minWidth: 0 }}
                  primary={
                    <div
                      className={`${classes.title} ${
                        isPlaying ? classes.titlePlaying : ''
                      }`}
                    >
                      {record.title}
                    </div>
                  }
                  secondary={
                    <>
                      <span className={classes.secondary}>
                        <span className={classes.artist}>{record.artist}</span>
                        <span className={classes.timeStamp}>
                          <DurationField record={record} source={'duration'} />
                        </span>
                      </span>
                      {config.enableStarRating && (
                        <RatingField
                          record={record}
                          source={'rating'}
                          resource={'song'}
                          size={'small'}
                        />
                      )}
                    </>
                  }
                />
                <ListItemSecondaryAction className={classes.rightIcon}>
                  <ListItemIcon>
                    <SongContextMenu record={record} visible={true} />
                  </ListItemIcon>
                </ListItemSecondaryAction>
              </ListItem>
            </span>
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
  hasBulkActions: PropTypes.bool.isRequired,
  ids: PropTypes.array,
  onToggleItem: PropTypes.func,
  selectedIds: PropTypes.arrayOf(PropTypes.any).isRequired,
}

SongSimpleList.defaultProps = {
  hasBulkActions: false,
  selectedIds: [],
}
