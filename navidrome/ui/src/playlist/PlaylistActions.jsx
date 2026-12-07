import React from 'react'
import { useDispatch } from 'react-redux'
import {
  sanitizeListRestProps,
  TopToolbar,
  useTranslate,
  useDataProvider,
  useNotify,
} from 'react-admin'
import { useDirectDataProvider } from '../dataProvider'
import {
  Button,
  IconButton,
  Tooltip,
  useMediaQuery,
  makeStyles,
} from '@material-ui/core'
import PlayArrowIcon from '@material-ui/icons/PlayArrow'
import ShuffleIcon from '@material-ui/icons/Shuffle'
import CloudDownloadOutlinedIcon from '@material-ui/icons/CloudDownloadOutlined'
import { RiPlayListAddFill, RiPlayList2Fill } from 'react-icons/ri'
import QueueMusicIcon from '@material-ui/icons/QueueMusic'
import ShareIcon from '@material-ui/icons/Share'
import {
  playNext,
  addTracks,
  playTracks,
  shuffleTracks,
  openDownloadMenu,
  DOWNLOAD_MENU_PLAY,
  openShareMenu,
} from '../actions'
import { M3U_MIME_TYPE } from '../consts'
import PropTypes from 'prop-types'
import { formatBytes } from '../utils'
import config from '../config'
import { ToggleFieldsMenu } from '../common'

const useStyles = makeStyles((theme) => ({
  rootToolbar: {
    padding: 0,
    minHeight: 'auto',
    width: '100%',
  },
  toolbar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    flexWrap: 'wrap',
  },
  actionRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  playButton: {
    height: 40,
    padding: '0 18px',
    borderRadius: 9999,
    backgroundColor: '#FF6600',
    color: '#0A0A0A',
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontWeight: 700,
    fontSize: 13,
    textTransform: 'none',
    boxShadow: '0 8px 22px rgba(255, 102, 0, 0.32)',
    '&:hover': {
      backgroundColor: '#FF8533',
    },
  },
  glassBtn: {
    height: 38,
    padding: '0 14px',
    borderRadius: 9999,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    color: '#FFFFFF',
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontWeight: 600,
    fontSize: 13,
    textTransform: 'none',
    '& svg': {
      color: '#FF6600',
    },
    '&:hover': {
      backgroundColor: 'rgba(255, 102, 0, 0.14)',
      borderColor: 'rgba(255, 102, 0, 0.35)',
    },
  },
  glassIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 9999,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    color: '#FF6600',
    '&:hover': {
      backgroundColor: 'rgba(255, 102, 0, 0.14)',
      borderColor: 'rgba(255, 102, 0, 0.35)',
    },
  },
}))

const PlaylistActions = ({ className, ids, data, record, ...rest }) => {
  const dispatch = useDispatch()
  const translate = useTranslate()
  const classes = useStyles()
  const dataProvider = useDataProvider()
  const directDataProvider = useDirectDataProvider()
  const notify = useNotify()
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up('md'))
  const isNotSmall = useMediaQuery((theme) => theme.breakpoints.up('sm'))

  const getAllSongsAndDispatch = React.useCallback(
    (action) => {
      if (ids?.length === record.songCount) {
        return dispatch(action(data, ids))
      }

      dataProvider
        .getList('playlistTrack', {
          pagination: { page: 1, perPage: 0 },
          sort: { field: 'id', order: 'ASC' },
          filter: { playlist_id: record.id },
        })
        .then((res) => {
          const data = res.data.reduce(
            (acc, curr) => ({ ...acc, [curr.id]: curr }),
            {},
          )
          dispatch(action(data))
        })
        .catch(() => {
          notify('ra.page.error', 'warning')
        })
    },
    [dataProvider, dispatch, record, data, ids, notify],
  )

  const handlePlay = React.useCallback(() => {
    getAllSongsAndDispatch(playTracks)
  }, [getAllSongsAndDispatch])

  const handlePlayNext = React.useCallback(() => {
    getAllSongsAndDispatch(playNext)
  }, [getAllSongsAndDispatch])

  const handlePlayLater = React.useCallback(() => {
    getAllSongsAndDispatch(addTracks)
  }, [getAllSongsAndDispatch])

  const handleShuffle = React.useCallback(() => {
    getAllSongsAndDispatch(shuffleTracks)
  }, [getAllSongsAndDispatch])

  const handleShare = React.useCallback(() => {
    dispatch(openShareMenu([record.id], 'playlist', record.name))
  }, [dispatch, record])

  const handleDownload = React.useCallback(() => {
    dispatch(openDownloadMenu(record, DOWNLOAD_MENU_PLAY))
  }, [dispatch, record])

  const handleExport = React.useCallback(
    () =>
      directDataProvider.exportPlaylist(record.id).then((res) => {
        const blob = new Blob([res.data], { type: M3U_MIME_TYPE })
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `${record.name}.m3u`
        document.body.appendChild(link)
        link.click()
        link.parentNode.removeChild(link)
      }),
    [directDataProvider, record],
  )

  return (
    <TopToolbar
      className={`${classes.rootToolbar} ${className || ''}`}
      {...sanitizeListRestProps(rest)}
    >
      <div className={classes.toolbar}>
        <div className={classes.actionRow}>
          <Button
            variant="contained"
            disableElevation
            onClick={handlePlay}
            startIcon={<PlayArrowIcon />}
            className={classes.playButton}
          >
            {translate('resources.album.actions.playAll')}
          </Button>
          <Button
            onClick={handleShuffle}
            startIcon={<ShuffleIcon />}
            className={classes.glassBtn}
          >
            {translate('resources.album.actions.shuffle')}
          </Button>
          <Tooltip title={translate('resources.album.actions.playNext')}>
            <IconButton
              aria-label={translate('resources.album.actions.playNext')}
              onClick={handlePlayNext}
              className={classes.glassIconBtn}
            >
              <RiPlayList2Fill size={18} />
            </IconButton>
          </Tooltip>
          <Tooltip title={translate('resources.album.actions.addToQueue')}>
            <IconButton
              aria-label={translate('resources.album.actions.addToQueue')}
              onClick={handlePlayLater}
              className={classes.glassIconBtn}
            >
              <RiPlayListAddFill size={18} />
            </IconButton>
          </Tooltip>
          {config.enableSharing && (
            <Tooltip title={translate('ra.action.share')}>
              <IconButton
                aria-label={translate('ra.action.share')}
                onClick={handleShare}
                className={classes.glassIconBtn}
              >
                <ShareIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {config.enableDownloads && (
            <Tooltip
              title={
                translate('ra.action.download') +
                (isDesktop ? ` (${formatBytes(record.size)})` : '')
              }
            >
              <IconButton
                aria-label={translate('ra.action.download')}
                onClick={handleDownload}
                className={classes.glassIconBtn}
              >
                <CloudDownloadOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title={translate('resources.playlist.actions.export')}>
            <IconButton
              aria-label={translate('resources.playlist.actions.export')}
              onClick={handleExport}
              className={classes.glassIconBtn}
            >
              <QueueMusicIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </div>
        <div>{isNotSmall && <ToggleFieldsMenu resource="playlistTrack" />}</div>
      </div>
    </TopToolbar>
  )
}

PlaylistActions.propTypes = {
  record: PropTypes.object.isRequired,
  selectedIds: PropTypes.arrayOf(PropTypes.number),
}

PlaylistActions.defaultProps = {
  record: {},
  selectedIds: [],
  onUnselectItems: () => null,
}

export default PlaylistActions
