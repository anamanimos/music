import React, { useState, useEffect } from 'react'
import { useNotify } from 'react-admin'
import {
  makeStyles,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  CircularProgress,
} from '@material-ui/core'
import CloseIcon from '@material-ui/icons/Close'
import SaveAltIcon from '@material-ui/icons/SaveAlt'
import PlaylistAddIcon from '@material-ui/icons/PlaylistAdd'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const useStyles = makeStyles((theme) => ({
  paper: {
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    borderRadius: 12,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    fontFamily: '"Plus Jakarta Sans", sans-serif',
  },
  topMeta: {
    display: 'flex',
    gap: 20,
    alignItems: 'flex-start',
    marginBottom: 16,
    [theme.breakpoints.down('xs')]: {
      flexDirection: 'column',
    },
  },
  coverBox: {
    width: 128,
    height: 128,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    flexShrink: 0,
  },
  coverImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
  },
  badgeRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    marginBottom: 8,
  },
  sourceBadge: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    fontWeight: 500,
    textTransform: 'uppercase',
    color: STUDIO_TOKENS.primary,
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    padding: '2px 8px',
    borderRadius: 9999,
  },
  durationBadge: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    fontVariantNumeric: 'tabular-nums',
    color: STUDIO_TOKENS.onSurfaceVariant,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '2px 8px',
    borderRadius: 9999,
  },
  candidatesWrap: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  candChip: {
    borderRadius: 9999,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surface,
    color: STUDIO_TOKENS.onSurfaceVariant,
    padding: '4px 10px',
    fontSize: 11,
    fontFamily: '"Instrument Sans", sans-serif',
    cursor: 'pointer',
    '&:hover': {
      borderColor: STUDIO_TOKENS.primary,
      color: STUDIO_TOKENS.onSurface,
    },
  },
  candChipActive: {
    borderColor: STUDIO_TOKENS.primary,
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    color: STUDIO_TOKENS.primary,
  },
  formGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 14,
    [theme.breakpoints.down('xs')]: {
      gridTemplateColumns: '1fr',
    },
  },
  fullSpan: {
    gridColumn: '1 / -1',
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  label: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    borderRadius: 8,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '10px 12px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    color: STUDIO_TOKENS.onSurface,
    outline: 'none',
    '&:focus': {
      borderColor: STUDIO_TOKENS.primary,
    },
  },
  errorBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    border: '1px solid rgba(239, 68, 68, 0.4)',
    color: STUDIO_TOKENS.error,
    fontSize: 13,
  },
  loadingWrap: {
    padding: '32px 0',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 12,
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
}))

export async function ytm3Request(endpoint, options = {}) {
  const resp = await fetch(`/ytm3-api/${endpoint}`, options)
  const ct = resp.headers.get('content-type') || ''
  if (!ct.includes('application/json')) {
    throw new Error(
      'Endpoint /ytm3-api/ belum aktif di Apache. Silakan Reload Apache di Laragon lalu coba lagi.',
    )
  }
  const data = await resp.json()
  if (!resp.ok) {
    throw new Error(data.error || 'YTm3 request failed')
  }
  return data
}

const SaveLibraryDialog = ({ item, onClose, onQueued }) => {
  const classes = useStyles()
  const notify = useNotify()

  const [loadingMeta, setLoadingMeta] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [candidates, setCandidates] = useState([])
  const [selectedCandIdx, setSelectedCandIdx] = useState(-1)
  const [youtubeMeta, setYoutubeMeta] = useState(null)

  const [form, setForm] = useState({
    title: '',
    artist: '',
    album_artist: '',
    album: 'Singles',
    year: '',
    cover_url: '',
    fallback_cover_url: '',
    duration: '',
    source: '',
  })

  useEffect(() => {
    if (!item) return
    let active = true
    setLoadingMeta(true)
    setError('')
    setCandidates([])
    setSelectedCandIdx(-1)
    const initialForm = {
      title: item.title || '',
      artist: item.channelTitle || '',
      album_artist: item.channelTitle || '',
      album: 'Singles',
      year: '',
      cover_url: item.thumbnailUrl || '',
      fallback_cover_url: item.thumbnailUrl || '',
      duration: item.lengthText || '',
      source: 'youtube',
    }
    setYoutubeMeta(initialForm)
    setForm(initialForm)

    ytm3Request('metadata', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: item.url }),
    })
      .then((meta) => {
        if (!active) return
        const resolved = {
          title: meta.title || item.title || '',
          artist: meta.artist || '',
          album_artist: meta.album_artist || meta.artist || '',
          album: meta.album || 'Singles',
          year: meta.year || '',
          cover_url: meta.cover_url || item.thumbnailUrl || '',
          fallback_cover_url:
            meta.fallback_cover_url || item.thumbnailUrl || '',
          duration: meta.duration || item.lengthText || '',
          source: meta.source || 'youtube',
        }
        setYoutubeMeta(resolved)
        setForm(resolved)
        setCandidates(meta.candidates || [])
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Failed to load metadata')
      })
      .finally(() => {
        if (active) setLoadingMeta(false)
      })

    return () => {
      active = false
    }
  }, [item])

  const updateField = (key) => (e) => {
    const val = e.target.value
    setForm((prev) => ({ ...prev, [key]: val }))
  }

  const applyYoutubeOriginal = () => {
    setSelectedCandIdx(-1)
    if (youtubeMeta) {
      setForm(youtubeMeta)
    }
  }

  const applyCandidate = (cand, idx) => {
    setSelectedCandIdx(idx)
    setForm((prev) => ({
      ...prev,
      title: cand.title || prev.title,
      artist: cand.artist || prev.artist,
      album_artist: cand.album_artist || cand.artist || prev.album_artist,
      album: cand.album || prev.album,
      year: cand.year || prev.year,
      cover_url: cand.cover_url || prev.fallback_cover_url,
      source: 'musicbrainz',
    }))
  }

  const handleAddToQueue = async () => {
    if (!item || submitting) return
    setSubmitting(true)
    setError('')
    try {
      const res = await ytm3Request('queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video_id: item.id,
          url: item.url,
          auto_enrich: false,
          ...form,
        }),
      })
      notify(
        res.already_queued
          ? `"${form.title}" is already in queue`
          : `Added "${form.title}" to download queue`,
        'info',
      )
      window.dispatchEvent(new Event('ysearch-queue-refresh'))
      onQueued && onQueued()
      onClose()
    } catch (err) {
      setError(err?.message || 'Failed to enqueue download')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDirectDownload = async () => {
    if (!item || downloading) return
    setDownloading(true)
    setError('')
    try {
      const res = await ytm3Request('download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: item.url }),
      })
      window.location.href = `/ytm3-api/file/${encodeURIComponent(res.file_id)}?download=1`
    } catch (err) {
      setError(err?.message || 'Failed to download MP3')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Dialog
      open={Boolean(item)}
      onClose={submitting ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{ className: classes.paper }}
    >
      {item && (
        <>
          <DialogTitle disableTypography className={classes.header}>
            <span style={{ fontSize: 18, fontWeight: 700 }}>
              Review Metadata &amp; Add to Queue
            </span>
            <IconButton
              size="small"
              onClick={onClose}
              disabled={submitting}
              aria-label="Close"
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>

          <DialogContent>
            {loadingMeta ? (
              <div className={classes.loadingWrap}>
                <CircularProgress
                  size={28}
                  style={{ color: STUDIO_TOKENS.primary }}
                />
                <span>Fetching YouTube metadata &amp; Cover Art...</span>
              </div>
            ) : (
              <>
                <div className={classes.topMeta}>
                  <div className={classes.coverBox}>
                    {(form.cover_url || form.fallback_cover_url) && (
                      <img
                        src={form.cover_url || form.fallback_cover_url}
                        alt={form.title}
                        className={classes.coverImg}
                      />
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className={classes.badgeRow}>
                      <span className={classes.sourceBadge}>
                        Source: {form.source || 'youtube'}
                      </span>
                      {form.duration && (
                        <span className={classes.durationBadge}>
                          {form.duration}
                        </span>
                      )}
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 12,
                        color: STUDIO_TOKENS.onSurfaceVariant,
                      }}
                    >
                      Verify or edit Title, Artist, Album, and Cover before
                      adding to your Navidrome Library queue.
                    </p>
                    {candidates.length > 0 && (
                      <div className={classes.candidatesWrap}>
                        <button
                          type="button"
                          className={`${classes.candChip} ${
                            selectedCandIdx === -1
                              ? classes.candChipActive
                              : ''
                          }`}
                          onClick={applyYoutubeOriginal}
                        >
                          YouTube Original
                        </button>
                        {candidates.map((cand, idx) => (
                          <button
                            key={`${cand.release_id}-${idx}`}
                            type="button"
                            className={`${classes.candChip} ${
                              selectedCandIdx === idx
                                ? classes.candChipActive
                                : ''
                            }`}
                            onClick={() => applyCandidate(cand, idx)}
                          >
                            {cand.album}
                            {cand.year ? ` (${cand.year})` : ''}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className={classes.formGrid}>
                  <div className={`${classes.field} ${classes.fullSpan}`}>
                    <label className={classes.label}>Title (Judul Lagu)</label>
                    <input
                      type="text"
                      value={form.title}
                      onChange={updateField('title')}
                      className={classes.input}
                    />
                  </div>

                  <div className={classes.field}>
                    <label className={classes.label}>
                      Artist / Band (Penyanyi)
                    </label>
                    <input
                      type="text"
                      value={form.artist}
                      onChange={updateField('artist')}
                      className={classes.input}
                    />
                  </div>

                  <div className={classes.field}>
                    <label className={classes.label}>Album</label>
                    <input
                      type="text"
                      value={form.album}
                      onChange={updateField('album')}
                      className={classes.input}
                    />
                  </div>

                  <div className={classes.field}>
                    <label className={classes.label}>Album Artist</label>
                    <input
                      type="text"
                      value={form.album_artist}
                      onChange={updateField('album_artist')}
                      className={classes.input}
                    />
                  </div>

                  <div className={classes.field}>
                    <label className={classes.label}>Year (Tahun)</label>
                    <input
                      type="text"
                      value={form.year}
                      onChange={updateField('year')}
                      placeholder="e.g. 2024"
                      className={classes.input}
                    />
                  </div>

                  <div className={`${classes.field} ${classes.fullSpan}`}>
                    <label className={classes.label}>Cover Image URL</label>
                    <input
                      type="url"
                      value={form.cover_url}
                      onChange={updateField('cover_url')}
                      className={classes.input}
                    />
                  </div>
                </div>
              </>
            )}

            {error && <div className={classes.errorBox}>{error}</div>}
          </DialogContent>

          <DialogActions style={{ padding: '12px 24px 20px', gap: 8 }}>
            <Button
              variant="outlined"
              startIcon={<SaveAltIcon />}
              onClick={handleDirectDownload}
              disabled={loadingMeta || submitting || downloading}
            >
              {downloading ? 'Preparing...' : 'Download MP3'}
            </Button>
            <Button
              variant="contained"
              color="primary"
              startIcon={
                submitting ? (
                  <CircularProgress
                    size={16}
                    style={{ color: STUDIO_TOKENS.onPrimary }}
                  />
                ) : (
                  <PlaylistAddIcon />
                )
              }
              onClick={handleAddToQueue}
              disabled={loadingMeta || submitting}
            >
              {submitting ? 'Adding...' : 'Add to Queue'}
            </Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  )
}

export default SaveLibraryDialog
