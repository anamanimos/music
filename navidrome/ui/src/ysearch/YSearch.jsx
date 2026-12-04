import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useHistory, useLocation } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import {
  useDataProvider,
  useNotify,
  Title as RaTitle,
} from 'react-admin'
import { makeStyles, Button, CircularProgress, IconButton } from '@material-ui/core'
import SearchIcon from '@material-ui/icons/Search'
import PlayArrowIcon from '@material-ui/icons/PlayArrow'
import OndemandVideoIcon from '@material-ui/icons/OndemandVideo'
import PlaylistAddIcon from '@material-ui/icons/PlaylistAdd'
import EditOutlinedIcon from '@material-ui/icons/EditOutlined'
import CheckCircleIcon from '@material-ui/icons/CheckCircle'
import AccessTimeIcon from '@material-ui/icons/AccessTime'
import SaveLibraryDialog, { ytm3Request } from './SaveLibraryDialog'
import { findLocalSongMatch } from './localMatch'
import { setTrack } from '../actions'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const useStyles = makeStyles((theme) => ({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: 24,
    paddingBottom: 32,
  },
  header: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  heading: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 32,
    fontWeight: 700,
    lineHeight: '40px',
    letterSpacing: '-0.6px',
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    [theme.breakpoints.down('xs')]: {
      fontSize: 24,
      lineHeight: '32px',
    },
  },
  badge: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 12,
    fontWeight: 500,
    color: STUDIO_TOKENS.primary,
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    padding: '3px 10px',
    borderRadius: 9999,
  },
  subtitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: 0,
  },
  searchForm: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    maxWidth: 720,
    [theme.breakpoints.down('xs')]: {
      flexDirection: 'column',
      alignItems: 'stretch',
    },
  },
  inputWrap: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    flex: 1,
  },
  inputIcon: {
    position: 'absolute',
    left: 16,
    color: STUDIO_TOKENS.onSurfaceVariant,
    pointerEvents: 'none',
    fontSize: 20,
  },
  input: {
    width: '100%',
    borderRadius: 9999,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '12px 18px 12px 46px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    color: STUDIO_TOKENS.onSurface,
    outline: 'none',
    transition: 'border-color 120ms ease-out',
    '&::placeholder': {
      color: STUDIO_TOKENS.onSurfaceVariant,
    },
    '&:focus': {
      borderColor: STUDIO_TOKENS.primary,
    },
  },
  searchBtn: {
    borderRadius: 9999,
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    padding: '12px 24px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    border: 'none',
    cursor: 'pointer',
    boxShadow: '0 8px 24px rgba(255, 102, 0, 0.25)',
    transition: 'background-color 120ms ease-out, transform 120ms ease-out',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.primaryHover,
    },
    '&:active': {
      transform: 'scale(0.97)',
    },
  },
  tableWrap: {
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    overflow: 'hidden',
  },
  tableHeader: {
    display: 'grid',
    gridTemplateColumns: '48px minmax(0, 1fr) 90px 130px 190px',
    alignItems: 'center',
    gap: 12,
    padding: '12px 16px',
    borderBottom: `1px solid ${STUDIO_TOKENS.outline}`,
    color: STUDIO_TOKENS.onSurfaceVariant,
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    [theme.breakpoints.down('sm')]: {
      gridTemplateColumns: 'minmax(0, 1fr) 110px 160px',
    },
    [theme.breakpoints.down('xs')]: {
      gridTemplateColumns: 'minmax(0, 1fr) 118px',
      padding: '10px 12px',
      gap: 8,
    },
  },
  row: {
    display: 'grid',
    gridTemplateColumns: '48px minmax(0, 1fr) 90px 130px 190px',
    alignItems: 'center',
    gap: 12,
    padding: '10px 16px',
    borderBottom: '1px solid rgba(42, 42, 42, 0.45)',
    transition: 'background-color 120ms ease-out',
    '&:last-child': {
      borderBottom: 'none',
    },
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
    },
    [theme.breakpoints.down('sm')]: {
      gridTemplateColumns: 'minmax(0, 1fr) 110px 160px',
    },
    [theme.breakpoints.down('xs')]: {
      gridTemplateColumns: 'minmax(0, 1fr) 118px',
      padding: '10px 12px',
      gap: 8,
    },
  },
  hideSm: {
    [theme.breakpoints.down('sm')]: {
      display: 'none',
    },
  },
  hideXs: {
    [theme.breakpoints.down('xs')]: {
      display: 'none',
    },
  },
  indexCell: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 13,
    fontVariantNumeric: 'tabular-nums',
    color: STUDIO_TOKENS.onSurfaceVariant,
    textAlign: 'center',
  },
  trackCell: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 6,
    objectFit: 'cover',
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    flexShrink: 0,
  },
  trackMeta: {
    minWidth: 0,
    flex: 1,
  },
  trackTitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    lineHeight: '20px',
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  trackArtist: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: '2px 0 0',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  durationCell: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 12,
    fontVariantNumeric: 'tabular-nums',
    color: STUDIO_TOKENS.onSurfaceVariant,
    textAlign: 'right',
  },
  liveTag: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    fontWeight: 600,
    color: '#FFFFFF',
    backgroundColor: STUDIO_TOKENS.error,
    padding: '2px 7px',
    borderRadius: 4,
  },
  statusBadge: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    fontWeight: 600,
    borderRadius: 9999,
    padding: '4px 10px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    width: 'fit-content',
  },
  badgeInLocal: {
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    border: '1px solid rgba(34, 197, 94, 0.5)',
    color: STUDIO_TOKENS.success,
  },
  badgeNotLocal: {
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  badgeQueued: {
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    border: '1px solid rgba(255, 102, 0, 0.6)',
    color: STUDIO_TOKENS.primary,
  },
  actionsCell: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    [theme.breakpoints.down('xs')]: {
      gap: 6,
    },
  },
  primaryActionBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 9999,
    border: 'none',
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    padding: '7px 14px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    transition: 'background-color 120ms ease-out',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.primaryHover,
    },
    '&:disabled': {
      backgroundColor: STUDIO_TOKENS.primaryMuted,
      color: STUDIO_TOKENS.primary,
      cursor: 'default',
    },
    [theme.breakpoints.down('xs')]: {
      padding: '6px 10px',
      gap: 4,
    },
  },
  playLocalBtn: {
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    border: '1px solid rgba(34, 197, 94, 0.45)',
    color: STUDIO_TOKENS.success,
    '&:hover': {
      backgroundColor: 'rgba(34, 197, 94, 0.24)',
    },
  },
  editIconBtn: {
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    color: STUDIO_TOKENS.onSurfaceVariant,
    width: 32,
    height: 32,
    '&:hover': {
      color: STUDIO_TOKENS.onSurface,
      borderColor: STUDIO_TOKENS.primary,
    },
  },
  stateCard: {
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: 32,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    gap: 10,
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  errorText: {
    color: STUDIO_TOKENS.error,
    fontSize: 14,
    margin: 0,
  },
  loadMoreWrap: {
    display: 'flex',
    justifyContent: 'center',
    paddingTop: 4,
  },
}))

const YSearch = () => {
  const classes = useStyles()
  const history = useHistory()
  const location = useLocation()
  const dispatch = useDispatch()
  const dataProvider = useDataProvider()
  const notify = useNotify()

  const urlQuery = new URLSearchParams(location.search).get('q') || ''
  const [inputValue, setInputValue] = useState(urlQuery)
  const [items, setItems] = useState([])
  const [nextPage, setNextPage] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [localSongs, setLocalSongs] = useState([])
  const [queueState, setQueueState] = useState({ jobs: [], active_count: 0 })
  const [saveTarget, setSaveTarget] = useState(null)
  const doneIdsRef = useRef(new Set())

  const loadLocalSongs = useCallback(async () => {
    try {
      const res = await dataProvider.getList('song', {
        pagination: { page: 1, perPage: 1000 },
        sort: { field: 'updatedAt', order: 'DESC' },
        filter: {},
      })
      setLocalSongs(res.data || [])
    } catch (e) {
      // Ignore if not loaded yet
    }
  }, [dataProvider])

  useEffect(() => {
    loadLocalSongs()
    ytm3Request('queue')
      .then((data) => {
        setQueueState(data)
        ;(data.jobs || []).forEach((j) => {
          if (j.status === 'done') doneIdsRef.current.add(j.id)
        })
      })
      .catch(() => {})

    const onQueueUpdated = (e) => {
      const data = e.detail || { jobs: [] }
      setQueueState(data)
      const newlyDone = (data.jobs || []).filter(
        (j) => j.status === 'done' && !doneIdsRef.current.has(j.id),
      )
      if (newlyDone.length > 0) {
        newlyDone.forEach((j) => doneIdsRef.current.add(j.id))
        setTimeout(() => loadLocalSongs(), 1200)
      }
    }
    window.addEventListener('ysearch-queue-updated', onQueueUpdated)
    return () =>
      window.removeEventListener('ysearch-queue-updated', onQueueUpdated)
  }, [loadLocalSongs])

  const performSearch = useCallback(async (q) => {
    const trimmed = q.trim()
    if (!trimmed) {
      setItems([])
      setNextPage(null)
      setError('')
      return
    }
    setLoading(true)
    setError('')
    try {
      const resp = await fetch(
        `/ysearch-api/search?q=${encodeURIComponent(trimmed)}&type=video&limit=20`,
      )
      const contentType = resp.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Endpoint /ysearch-api/ belum aktif di Apache. Silakan Reload Apache di Laragon lalu coba lagi.',
        )
      }
      const data = await resp.json()
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to search YouTube')
      }
      setItems((data.items || []).filter((i) => i.type === 'video'))
      setNextPage(data.nextPage || null)
    } catch (err) {
      setError(err?.message || 'Unable to reach ysearch service')
      setItems([])
      setNextPage(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    setInputValue(urlQuery)
    performSearch(urlQuery)
  }, [urlQuery, performSearch])

  const handleSubmit = (e) => {
    e.preventDefault()
    const trimmed = inputValue.trim()
    history.push(
      trimmed ? `/ysearch?q=${encodeURIComponent(trimmed)}` : '/ysearch',
    )
  }

  const handleLoadMore = async () => {
    if (!nextPage || loadingMore) return
    setLoadingMore(true)
    try {
      const resp = await fetch('/ysearch-api/next', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nextPage,
          withPlaylist: false,
          type: 'video',
          limit: 20,
        }),
      })
      const data = await resp.json()
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to load next page')
      }
      const nextVideos = (data.items || []).filter((i) => i.type === 'video')
      setItems((prev) => [...prev, ...nextVideos])
      setNextPage(data.nextPage || null)
    } catch (err) {
      setError(err?.message || 'Failed to load more results')
    } finally {
      setLoadingMore(false)
    }
  }

  const handleQuickQueue = async (item) => {
    try {
      const res = await ytm3Request('queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video_id: item.id,
          url: item.url,
          auto_enrich: true,
          title: item.title,
          artist: item.channelTitle,
          fallback_cover_url: item.thumbnailUrl,
        }),
      })
      notify(
        res.already_queued
          ? `"${item.title}" is already in queue`
          : `Added "${item.title}" to download queue`,
        'info',
      )
      window.dispatchEvent(new Event('ysearch-queue-refresh'))
    } catch (err) {
      notify(err?.message || 'Failed to add to queue', 'warning')
    }
  }

  const jobsByVideoId = new Map()
  ;(queueState.jobs || []).forEach((j) => {
    if (j.video_id) jobsByVideoId.set(j.video_id, j)
  })

  return (
    <div className={classes.root}>
      <RaTitle title={urlQuery ? `YSearch: ${urlQuery}` : 'YouTube Search'} />

      <div className={classes.header}>
        <div className={classes.titleRow}>
          <h1 className={classes.heading}>YouTube Search</h1>
          <span className={classes.badge}>/ysearch</span>
          {items.length > 0 && (
            <span
              className={classes.badge}
              style={{
                backgroundColor: STUDIO_TOKENS.surfaceContainer,
                color: STUDIO_TOKENS.onSurfaceVariant,
                border: `1px solid ${STUDIO_TOKENS.outline}`,
              }}
            >
              {items.length} videos
            </span>
          )}
        </div>
        <p className={classes.subtitle}>
          Search YouTube tracks, check local availability, and queue downloads
          with YouTube metadata, Cover Art &amp; ID3 tags.
        </p>
      </div>

      <form onSubmit={handleSubmit} className={classes.searchForm}>
        <div className={classes.inputWrap}>
          <SearchIcon className={classes.inputIcon} />
          <input
            type="search"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Search YouTube songs, live sets, artists..."
            aria-label="Search YouTube"
            className={classes.input}
          />
        </div>
        <button type="submit" className={classes.searchBtn}>
          Search
        </button>
      </form>

      {loading ? (
        <div className={classes.stateCard}>
          <CircularProgress
            style={{ color: STUDIO_TOKENS.primary }}
            size={32}
          />
          <span>Searching YouTube...</span>
        </div>
      ) : error ? (
        <div className={classes.stateCard}>
          <p className={classes.errorText}>{error}</p>
        </div>
      ) : !urlQuery.trim() ? (
        <div className={classes.stateCard}>
          <OndemandVideoIcon
            style={{ fontSize: 40, color: STUDIO_TOKENS.primary }}
          />
          <span style={{ color: STUDIO_TOKENS.onSurface, fontWeight: 600 }}>
            Discover &amp; Queue Music from YouTube
          </span>
          <span>
            Search any artist or song above to check local availability and add
            tracks to the download queue.
          </span>
        </div>
      ) : items.length === 0 ? (
        <div className={classes.stateCard}>
          <span>No YouTube videos found for &ldquo;{urlQuery}&rdquo;.</span>
        </div>
      ) : (
        <>
          <div className={classes.tableWrap} role="table" aria-label="YouTube results">
            <div className={classes.tableHeader} role="row">
              <span className={classes.hideSm} style={{ textAlign: 'center' }}>
                #
              </span>
              <span>Title</span>
              <span className={classes.hideSm} style={{ textAlign: 'right' }}>
                <AccessTimeIcon style={{ fontSize: 16, verticalAlign: 'middle' }} />
              </span>
              <span className={classes.hideXs}>Status</span>
              <span style={{ textAlign: 'right' }}>Action</span>
            </div>

            {items.map((item, idx) => {
              const localMatch = findLocalSongMatch(item, localSongs)
              const queueJob = jobsByVideoId.get(item.id)
              const isJobActive =
                queueJob &&
                ['queued', 'enriching', 'downloading', 'tagging'].includes(
                  queueJob.status,
                )
              const isInLocal =
                Boolean(localMatch) || queueJob?.status === 'done'

              return (
                <div key={item.id} className={classes.row} role="row">
                  <span className={`${classes.indexCell} ${classes.hideSm}`}>
                    {idx + 1}
                  </span>

                  <div className={classes.trackCell}>
                    {item.thumbnailUrl && (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        className={classes.thumb}
                        loading="lazy"
                      />
                    )}
                    <div className={classes.trackMeta}>
                      <p className={classes.trackTitle}>{item.title}</p>
                      <p className={classes.trackArtist}>
                        {item.channelTitle || 'YouTube'}
                      </p>
                    </div>
                  </div>

                  <div className={`${classes.durationCell} ${classes.hideSm}`}>
                    {item.isLive ? (
                      <span className={classes.liveTag}>LIVE</span>
                    ) : (
                      item.lengthText || '—'
                    )}
                  </div>

                  <div className={classes.hideXs}>
                    <span
                      className={`${classes.statusBadge} ${
                        isInLocal
                          ? classes.badgeInLocal
                          : isJobActive
                            ? classes.badgeQueued
                            : classes.badgeNotLocal
                      }`}
                    >
                      {isInLocal ? (
                        <>
                          <CheckCircleIcon style={{ fontSize: 12 }} />
                          <span>In Local</span>
                        </>
                      ) : isJobActive ? (
                        <span>
                          {queueJob.status === 'queued'
                            ? 'Queued'
                            : 'Processing'}
                        </span>
                      ) : (
                        <span>Not in Local</span>
                      )}
                    </span>
                  </div>

                  <div className={classes.actionsCell}>
                    {localMatch ? (
                      <button
                        type="button"
                        className={`${classes.primaryActionBtn} ${classes.playLocalBtn}`}
                        onClick={() => dispatch(setTrack(localMatch))}
                      >
                        <PlayArrowIcon style={{ fontSize: 16 }} />
                        <span>Play Local</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={classes.primaryActionBtn}
                        disabled={isJobActive || isInLocal}
                        onClick={() => handleQuickQueue(item)}
                      >
                        <PlaylistAddIcon style={{ fontSize: 16 }} />
                        <span>
                          {isInLocal
                            ? 'Saved'
                            : isJobActive
                              ? queueJob.status === 'queued'
                                ? 'Queued'
                                : 'Saving...'
                              : 'Add to Queue'}
                        </span>
                      </button>
                    )}
                    <IconButton
                      size="small"
                      aria-label="Edit metadata and queue"
                      className={classes.editIconBtn}
                      onClick={() => setSaveTarget(item)}
                    >
                      <EditOutlinedIcon style={{ fontSize: 16 }} />
                    </IconButton>
                  </div>
                </div>
              )
            })}
          </div>

          {nextPage && (
            <div className={classes.loadMoreWrap}>
              <Button
                variant="outlined"
                onClick={handleLoadMore}
                disabled={loadingMore}
              >
                {loadingMore ? 'Loading...' : 'Load More'}
              </Button>
            </div>
          )}
        </>
      )}

      <SaveLibraryDialog
        item={saveTarget}
        onClose={() => setSaveTarget(null)}
      />
    </div>
  )
}

export default YSearch
