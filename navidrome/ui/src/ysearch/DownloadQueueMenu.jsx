import React, { useState, useEffect, useCallback, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useNotify, usePermissions } from 'react-admin'
import {
  makeStyles,
  IconButton,
  Badge,
  Popover,
  Tooltip,
  CircularProgress,
} from '@material-ui/core'
import CloudDownloadOutlinedIcon from '@material-ui/icons/CloudDownloadOutlined'
import DeleteOutlineIcon from '@material-ui/icons/DeleteOutline'
import CheckCircleIcon from '@material-ui/icons/CheckCircle'
import ErrorOutlineIcon from '@material-ui/icons/ErrorOutline'
import { ytm3Request } from './SaveLibraryDialog'
import subsonic from '../subsonic'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const STATUS_LABELS = {
  queued: 'Queued',
  retrying: 'Retrying...',
  enriching: 'Fetching Metadata...',
  downloading: 'Downloading & Converting...',
  tagging: 'Tagging ID3 & Cover...',
  done: 'Saved to Library',
  error: 'Failed',
}

const useStyles = makeStyles({
  wrapper: {
    position: 'relative',
    width: 36,
    height: 36,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  ring: {
    color: STUDIO_TOKENS.primary,
    position: 'absolute',
    top: 0,
    left: 0,
    pointerEvents: 'none',
  },
  button: {
    width: 32,
    height: 32,
    padding: 0,
    color: STUDIO_TOKENS.onSurfaceVariant,
    '&:hover': {
      color: STUDIO_TOKENS.onSurface,
    },
  },
  badgeRoot: {
    '& .MuiBadge-badge': {
      fontFamily: '"Spline Sans Mono", monospace',
      fontSize: 10,
      fontWeight: 700,
      minWidth: 16,
      height: 16,
      padding: '0 4px',
      top: -2,
      right: -4,
      border: `2px solid ${STUDIO_TOKENS.surface}`,
    },
  },
  badgeActive: {
    '& .MuiBadge-badge': {
      backgroundColor: STUDIO_TOKENS.primary,
      color: STUDIO_TOKENS.onPrimary,
    },
  },
  badgeDone: {
    '& .MuiBadge-badge': {
      backgroundColor: STUDIO_TOKENS.success,
      color: STUDIO_TOKENS.onPrimary,
    },
  },
  badgeError: {
    '& .MuiBadge-badge': {
      backgroundColor: STUDIO_TOKENS.error,
      color: '#FFFFFF',
    },
  },
  popoverPaper: {
    width: 390,
    maxWidth: '92vw',
    marginTop: 8,
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.75)',
    overflow: 'hidden',
  },
  header: {
    padding: '14px 16px',
    borderBottom: `1px solid ${STUDIO_TOKENS.outline}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 15,
    fontWeight: 700,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
  },
  countPill: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    fontWeight: 500,
    color: STUDIO_TOKENS.primary,
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    padding: '2px 8px',
    borderRadius: 9999,
  },
  clearBtn: {
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surface,
    color: STUDIO_TOKENS.onSurfaceVariant,
    borderRadius: 9999,
    padding: '4px 10px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 11,
    fontWeight: 600,
    cursor: 'pointer',
    '&:hover': {
      color: STUDIO_TOKENS.onSurface,
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
    },
  },
  list: {
    maxHeight: 360,
    overflowY: 'auto',
    padding: 10,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '8px 10px',
    borderRadius: 8,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
  },
  thumb: {
    width: 38,
    height: 38,
    borderRadius: 6,
    objectFit: 'cover',
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    flexShrink: 0,
  },
  info: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  rowMeta: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 11,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: '2px 0 0',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  statusPill: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 10,
    padding: '3px 8px',
    borderRadius: 9999,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  statusActive: {
    color: STUDIO_TOKENS.primary,
    borderColor: 'rgba(255, 102, 0, 0.45)',
    backgroundColor: STUDIO_TOKENS.primaryMuted,
  },
  statusDone: {
    color: STUDIO_TOKENS.success,
    borderColor: 'rgba(34, 197, 94, 0.45)',
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
  },
  statusError: {
    color: STUDIO_TOKENS.error,
    borderColor: 'rgba(239, 68, 68, 0.45)',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
  },
  empty: {
    padding: '28px 20px',
    textAlign: 'center',
    color: STUDIO_TOKENS.onSurfaceVariant,
    fontSize: 13,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 10,
  },
  ysearchLink: {
    color: STUDIO_TOKENS.primary,
    fontWeight: 600,
    textDecoration: 'none',
    fontSize: 12,
    '&:hover': {
      textDecoration: 'underline',
    },
  },
})

const DownloadQueueMenu = () => {
  const classes = useStyles()
  const notify = useNotify()
  const { permissions } = usePermissions()

  const [anchorEl, setAnchorEl] = useState(null)
  const [queueState, setQueueState] = useState({
    jobs: [],
    active_count: 0,
    done_count: 0,
    error_count: 0,
  })

  const initializedRef = useRef(false)
  const seenTerminalIdsRef = useRef(new Set())

  const fetchQueue = useCallback(async () => {
    try {
      const data = await ytm3Request('queue')
      const jobs = data.jobs || []

      if (!initializedRef.current) {
        jobs.forEach((j) => {
          if (j.status === 'done' || j.status === 'error') {
            seenTerminalIdsRef.current.add(j.id)
          }
        })
        initializedRef.current = true
      } else {
        let newlyDoneCount = 0
        jobs.forEach((j) => {
          if (seenTerminalIdsRef.current.has(j.id)) return
          if (j.status === 'done') {
            seenTerminalIdsRef.current.add(j.id)
            newlyDoneCount += 1
            notify(
              `Saved "${j.title || 'Track'}" to Navidrome Library`,
              'info',
              {},
              false,
              5000,
            )
          } else if (j.status === 'error') {
            seenTerminalIdsRef.current.add(j.id)
            notify(
              `Failed "${j.title || 'Download'}": ${j.error || 'Unknown error'}`,
              'error',
              {},
              false,
              7000,
            )
          }
        })

        if (newlyDoneCount > 0 && permissions === 'admin') {
          subsonic.startScan().catch(() => {})
        }
      }

      setQueueState(data)
      window.dispatchEvent(
        new CustomEvent('ysearch-queue-updated', { detail: data }),
      )
    } catch (e) {
      // YTm3 backend unavailable
    }
  }, [notify, permissions])

  useEffect(() => {
    fetchQueue()
    const onRefresh = () => fetchQueue()
    window.addEventListener('ysearch-queue-refresh', onRefresh)
    return () => window.removeEventListener('ysearch-queue-refresh', onRefresh)
  }, [fetchQueue])

  useEffect(() => {
    const intervalMs = queueState.active_count > 0 ? 1500 : 5000
    const timer = setInterval(fetchQueue, intervalMs)
    return () => clearInterval(timer)
  }, [queueState.active_count, fetchQueue])

  const handleRemoveJob = async (jobId) => {
    try {
      await ytm3Request(`queue/${encodeURIComponent(jobId)}`, {
        method: 'DELETE',
      })
      fetchQueue()
    } catch (e) {
      // ignore
    }
  }

  const handleClearFinished = async () => {
    try {
      await ytm3Request('queue/clear', { method: 'POST' })
      fetchQueue()
    } catch (e) {
      // ignore
    }
  }

  const jobs = queueState.jobs || []
  const activeCount = queueState.active_count || 0
  const errorCount = queueState.error_count || 0
  const finishedCount = (queueState.done_count || 0) + errorCount

  // Only show counter while items are actively queued or processing
  const badgeCount = activeCount
  const badgeClass = classes.badgeActive

  const open = Boolean(anchorEl)

  return (
    <>
      <div className={classes.wrapper}>
        {activeCount > 0 && (
          <CircularProgress size={36} thickness={2.2} className={classes.ring} />
        )}
        <Tooltip title="Download Queue">
          <IconButton
            size="small"
            className={classes.button}
            aria-label="Download Queue"
            aria-haspopup="true"
            aria-expanded={open}
            onClick={(e) => setAnchorEl(e.currentTarget)}
          >
            <Badge
              badgeContent={badgeCount}
              max={99}
              invisible={badgeCount === 0}
              className={`${classes.badgeRoot} ${badgeClass}`}
            >
              <CloudDownloadOutlinedIcon />
            </Badge>
          </IconButton>
        </Tooltip>
      </div>

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        PaperProps={{ className: classes.popoverPaper }}
      >
        <div className={classes.header}>
          <div className={classes.headerLeft}>
            <h3 className={classes.title}>Download Queue</h3>
            <span className={classes.countPill}>
              {activeCount > 0
                ? `${activeCount} active`
                : `${jobs.length} items`}
            </span>
          </div>
          {finishedCount > 0 && (
            <button
              type="button"
              className={classes.clearBtn}
              onClick={handleClearFinished}
            >
              Clear Finished
            </button>
          )}
        </div>

        {jobs.length === 0 ? (
          <div className={classes.empty}>
            <span>No items in download queue.</span>
            <Link
              to="/search"
              className={classes.ysearchLink}
              onClick={() => setAnchorEl(null)}
            >
              Open Search &amp; YouTube →
            </Link>
          </div>
        ) : (
          <div className={classes.list}>
            {jobs.map((job) => {
              const isProcessing =
                job.status === 'retrying' ||
                job.status === 'enriching' ||
                job.status === 'downloading' ||
                job.status === 'tagging'
              const isDone = job.status === 'done'
              const isError = job.status === 'error'
              const isRetrying = job.status === 'retrying'
              const thumbSrc = job.cover_url || job.fallback_cover_url
              const subtitle =
                isError || isRetrying
                  ? job.error
                  : isDone && job.relative_path
                    ? job.relative_path
                    : [job.artist, job.album].filter(Boolean).join(' • ') ||
                      job.url

              return (
                <div key={job.id} className={classes.row}>
                  {thumbSrc && (
                    <img
                      src={thumbSrc}
                      alt={job.title || 'Track'}
                      className={classes.thumb}
                    />
                  )}
                  <div className={classes.info}>
                    <p className={classes.rowTitle}>{job.title || job.url}</p>
                    <p
                      className={classes.rowMeta}
                      style={
                        isError
                          ? { color: STUDIO_TOKENS.error }
                          : isRetrying
                            ? { color: STUDIO_TOKENS.warning }
                            : undefined
                      }
                    >
                      {subtitle}
                    </p>
                  </div>

                  <span
                    className={`${classes.statusPill} ${
                      isProcessing
                        ? classes.statusActive
                        : isDone
                          ? classes.statusDone
                          : isError
                            ? classes.statusError
                            : ''
                    }`}
                  >
                    {isProcessing && (
                      <CircularProgress
                        size={11}
                        style={{ color: STUDIO_TOKENS.primary }}
                      />
                    )}
                    {isDone && <CheckCircleIcon style={{ fontSize: 13 }} />}
                    {isError && <ErrorOutlineIcon style={{ fontSize: 13 }} />}
                    <span>{STATUS_LABELS[job.status] || job.status}</span>
                  </span>

                  {!isProcessing && (
                    <IconButton
                      size="small"
                      aria-label="Remove item"
                      onClick={() => handleRemoveJob(job.id)}
                    >
                      <DeleteOutlineIcon style={{ fontSize: 16 }} />
                    </IconButton>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Popover>
    </>
  )
}

export default DownloadQueueMenu
