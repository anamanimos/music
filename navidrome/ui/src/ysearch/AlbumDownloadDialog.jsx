import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNotify } from 'react-admin'
import {
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  makeStyles,
} from '@material-ui/core'
import CloseIcon from '@material-ui/icons/Close'
import CloudDownloadOutlinedIcon from '@material-ui/icons/CloudDownloadOutlined'
import CheckCircleIcon from '@material-ui/icons/CheckCircle'
import WarningAmberRoundedIcon from '@material-ui/icons/Warning'
import SwapHorizIcon from '@material-ui/icons/SwapHoriz'
import PlayCircleOutlineIcon from '@material-ui/icons/PlayCircleOutline'
import OpenInNewIcon from '@material-ui/icons/OpenInNew'
import SearchIcon from '@material-ui/icons/Search'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'
import { ytm3Request } from './SaveLibraryDialog'
import { findLocalSongMatch } from './localMatch'

const useStyles = makeStyles((theme) => ({
  paper: {
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    borderRadius: 12,
    color: STUDIO_TOKENS.onSurface,
  },
  titleBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottom: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '14px 20px',
  },
  dialogTitleText: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 18,
    fontWeight: 700,
    margin: 0,
  },
  content: {
    padding: '18px 20px !important',
    backgroundColor: STUDIO_TOKENS.background,
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  albumHeader: {
    display: 'flex',
    gap: 18,
    alignItems: 'center',
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    borderRadius: 12,
    padding: 14,
    [theme.breakpoints.down('xs')]: {
      flexDirection: 'column',
      alignItems: 'flex-start',
    },
  },
  albumCover: {
    width: 108,
    height: 108,
    borderRadius: 8,
    objectFit: 'cover',
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    flexShrink: 0,
  },
  albumMeta: {
    flex: 1,
    minWidth: 0,
  },
  pillBadge: {
    display: 'inline-block',
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 10,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    color: STUDIO_TOKENS.primary,
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    padding: '2px 8px',
    borderRadius: 9999,
    marginBottom: 6,
  },
  albumTitle: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 20,
    fontWeight: 700,
    margin: 0,
    lineHeight: 1.25,
  },
  albumSub: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: '4px 0 0',
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  toolbarLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  chipBtn: {
    borderRadius: 9999,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    color: STUDIO_TOKENS.onSurfaceVariant,
    fontSize: 12,
    padding: '5px 12px',
    cursor: 'pointer',
    fontFamily: '"Instrument Sans", sans-serif',
    '&:hover': {
      borderColor: STUDIO_TOKENS.primary,
      color: STUDIO_TOKENS.onSurface,
    },
  },
  previewBox: {
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.primary}`,
    borderRadius: 12,
    padding: 12,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  previewTop: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewFrame: {
    width: '100%',
    height: 180,
    border: 'none',
    borderRadius: 8,
    backgroundColor: '#000',
  },
  trackList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  trackCard: {
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    borderRadius: 12,
    padding: '12px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    transition: 'border-color 120ms ease',
    '&:hover': {
      borderColor: STUDIO_TOKENS.outlineHover,
    },
  },
  trackTopRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  trackNum: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 12,
    fontVariantNumeric: 'tabular-nums',
    color: STUDIO_TOKENS.onSurfaceVariant,
    width: 24,
    textAlign: 'center',
    flexShrink: 0,
  },
  trackMainInfo: {
    flex: 1,
    minWidth: 0,
  },
  trackTitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    margin: 0,
    color: STUDIO_TOKENS.onSurface,
  },
  trackArtist: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: '2px 0 0',
  },
  monoDur: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 12,
    fontVariantNumeric: 'tabular-nums',
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  statusPill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 9999,
  },
  pillOk: {
    color: STUDIO_TOKENS.success,
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    border: '1px solid rgba(34, 197, 94, 0.35)',
  },
  pillWarn: {
    color: STUDIO_TOKENS.warning,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    border: '1px solid rgba(245, 158, 11, 0.35)',
  },
  pillErr: {
    color: STUDIO_TOKENS.error,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    border: '1px solid rgba(239, 68, 68, 0.35)',
  },
  pillMuted: {
    color: STUDIO_TOKENS.onSurfaceVariant,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
  },
  sourceBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    borderRadius: 8,
    padding: '8px 10px',
    marginLeft: 34,
    [theme.breakpoints.down('xs')]: {
      marginLeft: 0,
    },
  },
  sourceLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
    flex: 1,
  },
  srcThumb: {
    width: 48,
    height: 36,
    borderRadius: 6,
    objectFit: 'cover',
    backgroundColor: '#000',
    flexShrink: 0,
  },
  srcInfo: {
    minWidth: 0,
    flex: 1,
  },
  srcTitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurface,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  srcMeta: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    color: STUDIO_TOKENS.onSurfaceVariant,
    marginTop: 2,
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  sourceActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  smallActionBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surface,
    color: STUDIO_TOKENS.onSurface,
    fontSize: 12,
    fontWeight: 500,
    padding: '5px 9px',
    cursor: 'pointer',
    fontFamily: '"Instrument Sans", sans-serif',
    '&:hover': {
      borderColor: STUDIO_TOKENS.primary,
      color: STUDIO_TOKENS.primary,
    },
  },
  primaryBtn: {
    borderRadius: 9999,
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    fontWeight: 700,
    textTransform: 'none',
    padding: '8px 20px',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.primaryHover,
    },
  },
  footer: {
    borderTop: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '12px 20px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  candSearchForm: {
    display: 'flex',
    gap: 8,
    marginBottom: 12,
  },
  candInput: {
    flex: 1,
    backgroundColor: STUDIO_TOKENS.background,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    color: STUDIO_TOKENS.onSurface,
    borderRadius: 8,
    padding: '8px 12px',
    fontSize: 13,
    outline: 'none',
    '&:focus': {
      borderColor: STUDIO_TOKENS.primary,
    },
  },
  candCard: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surface,
    marginBottom: 8,
    flexWrap: 'wrap',
  },
}))

const ACTIVE_STATUSES = new Set([
  'queued',
  'retrying',
  'enriching',
  'downloading',
  'tagging',
])

const AlbumDownloadDialog = ({
  album,
  localSongs = [],
  queueJobs = [],
  onClose,
}) => {
  const classes = useStyles()
  const notify = useNotify()

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [albumDetail, setAlbumDetail] = useState(null)
  const [tracks, setTracks] = useState([])
  const [selectedSet, setSelectedSet] = useState(new Set())
  const [submitting, setSubmitting] = useState(false)
  const [previewTrack, setPreviewTrack] = useState(null)

  // Source picker modal state
  const [pickerTrack, setPickerTrack] = useState(null)
  const [pickerQuery, setPickerQuery] = useState('')
  const [pickerLoading, setPickerLoading] = useState(false)
  const [pickerCandidates, setPickerCandidates] = useState([])

  const jobsByVideoId = useMemo(() => {
    const map = new Map()
    ;(queueJobs || []).forEach((j) => {
      if (j.video_id) map.set(j.video_id, j)
    })
    return map
  }, [queueJobs])

  useEffect(() => {
    if (!album?.browse_id) return undefined
    let active = true
    setLoading(true)
    setError('')
    setAlbumDetail(album)
    setTracks([])
    setSelectedSet(new Set())
    setPreviewTrack(null)

    ytm3Request(
      `album/detail?browseId=${encodeURIComponent(album.browse_id)}`,
    )
      .then((data) => {
        if (!active) return
        setAlbumDetail(data.album || album)
        const list = data.tracks || []
        setTracks(list)
        const nextSel = new Set()
        list.forEach((t) => {
          const localMatch = findLocalSongMatch(
            { title: t.title, channelTitle: t.artist },
            localSongs,
          )
          if (!localMatch && t.source?.url) {
            nextSel.add(t.index)
          }
        })
        setSelectedSet(nextSel)
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'Gagal memuat detail album')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [album?.browse_id]) // eslint-disable-line react-hooks/exhaustive-deps

  const loadCandidates = useCallback(async (track, customQuery = '') => {
    setPickerLoading(true)
    try {
      const params = new URLSearchParams({
        q: customQuery || `${track.artist} ${track.title} official audio`,
        title: track.title || '',
        artist: track.artist || '',
        duration: String(track.duration_sec || 0),
      })
      const res = await ytm3Request(`album/source-candidates?${params.toString()}`)
      setPickerCandidates(res.candidates || [])
    } catch (err) {
      notify(err?.message || 'Gagal memuat kandidat sumber', 'warning')
      setPickerCandidates([])
    } finally {
      setPickerLoading(false)
    }
  }, [notify])

  const openSourcePicker = (track) => {
    const q = `${track.artist} ${track.title} official audio`
    setPickerTrack(track)
    setPickerQuery(q)
    setPickerCandidates([])
    loadCandidates(track, q)
  }

  const applyCandidateToTrack = (cand) => {
    if (!pickerTrack) return
    const targetIdx = pickerTrack.index
    setTracks((prev) =>
      prev.map((t) => {
        if (t.index !== targetIdx) return t
        return {
          ...t,
          source: cand,
          match_status: cand.match_status || 'matched',
          match_reasons: cand.match_reasons || [],
        }
      }),
    )
    setSelectedSet((prev) => {
      const next = new Set(prev)
      next.add(targetIdx)
      return next
    })
    setPickerTrack(null)
  }

  const toggleSelectTrack = (index) => {
    setSelectedSet((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  const selectAllAvailable = () => {
    const next = new Set()
    tracks.forEach((t) => {
      if (t.source?.url) next.add(t.index)
    })
    setSelectedSet(next)
  }

  const selectMissingOnly = () => {
    const next = new Set()
    tracks.forEach((t) => {
      const localMatch = findLocalSongMatch(
        { title: t.title, channelTitle: t.artist },
        localSongs,
      )
      if (!localMatch && t.source?.url) {
        next.add(t.index)
      }
    })
    setSelectedSet(next)
  }

  const selectedTracks = useMemo(
    () => tracks.filter((t) => selectedSet.has(t.index) && t.source?.url),
    [tracks, selectedSet],
  )

  const handleQueueAlbum = async () => {
    if (selectedTracks.length === 0 || submitting) return
    setSubmitting(true)
    try {
      const payload = {
        album: {
          title: albumDetail?.title || album?.title || 'Unknown Album',
          artist: albumDetail?.artist || album?.artist || 'Unknown Artist',
          album_artist:
            albumDetail?.album_artist ||
            albumDetail?.artist ||
            album?.artist ||
            'Unknown Artist',
          year: albumDetail?.year || album?.year || '',
          cover_url: albumDetail?.cover_url || album?.cover_url || '',
          track_count: albumDetail?.track_count || tracks.length,
        },
        tracks: selectedTracks.map((t) => ({
          url: t.source.url,
          video_id: t.source.video_id,
          title: t.title,
          artist: t.artist,
          track_number: t.track_number,
          thumbnail: t.source.thumbnail || '',
        })),
      }
      const res = await ytm3Request('queue/album', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      window.dispatchEvent(new Event('ysearch-queue-refresh'))
      notify(
        `${res.queued_count || 0} lagu album "${payload.album.title}" ditambahkan ke Download Queue`,
        'info',
      )
      onClose()
    } catch (err) {
      notify(err?.message || 'Gagal memasukkan album ke antrean', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Dialog
        open={Boolean(album)}
        onClose={onClose}
        fullWidth
        maxWidth="md"
        classes={{ paper: classes.paper }}
      >
        <div className={classes.titleBar}>
          <h2 className={classes.dialogTitleText}>Detail Album &amp; Sumber Lagu</h2>
          <IconButton
            size="small"
            onClick={onClose}
            style={{ color: STUDIO_TOKENS.onSurfaceVariant }}
          >
            <CloseIcon />
          </IconButton>
        </div>

        <DialogContent className={classes.content}>
          {albumDetail && (
            <div className={classes.albumHeader}>
              <img
                src={albumDetail.cover_url}
                alt={albumDetail.title}
                className={classes.albumCover}
              />
              <div className={classes.albumMeta}>
                <span className={classes.pillBadge}>
                  {albumDetail.type || 'Album'}
                </span>
                <h3 className={classes.albumTitle}>{albumDetail.title}</h3>
                <p className={classes.albumSub}>
                  {albumDetail.artist}
                  {albumDetail.year ? ` • ${albumDetail.year}` : ''}
                  {tracks.length > 0 ? ` • ${tracks.length} lagu` : ''}
                  {albumDetail.duration ? ` • ${albumDetail.duration}` : ''}
                </p>
              </div>
            </div>
          )}

          {previewTrack?.video_id && (
            <div className={classes.previewBox}>
              <div className={classes.previewTop}>
                <span className={classes.srcTitle}>
                  Preview: {previewTrack.title} ({previewTrack.channel})
                </span>
                <button
                  type="button"
                  className={classes.smallActionBtn}
                  onClick={() => setPreviewTrack(null)}
                >
                  <CloseIcon style={{ fontSize: 14 }} /> Tutup
                </button>
              </div>
              <iframe
                title={`Preview ${previewTrack.title}`}
                className={classes.previewFrame}
                src={`https://www.youtube.com/embed/${encodeURIComponent(previewTrack.video_id)}?autoplay=1`}
                allow="autoplay; encrypted-media"
              />
            </div>
          )}

          {loading ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                padding: '36px 0',
                gap: 12,
              }}
            >
              <CircularProgress style={{ color: STUDIO_TOKENS.primary }} />
              <span style={{ color: STUDIO_TOKENS.onSurfaceVariant, fontSize: 13 }}>
                Mengambil daftar lagu album &amp; mencocokkan sumber YouTube per lagu...
              </span>
            </div>
          ) : error ? (
            <p style={{ color: STUDIO_TOKENS.error }}>{error}</p>
          ) : (
            <>
              <div className={classes.toolbar}>
                <div className={classes.toolbarLeft}>
                  <button
                    type="button"
                    className={classes.chipBtn}
                    onClick={selectMissingOnly}
                  >
                    Pilih Belum Ada di Lokal
                  </button>
                  <button
                    type="button"
                    className={classes.chipBtn}
                    onClick={selectAllAvailable}
                  >
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    className={classes.chipBtn}
                    onClick={() => setSelectedSet(new Set())}
                  >
                    Kosongkan
                  </button>
                </div>
                <span className={classes.monoDur}>
                  {selectedTracks.length} dari {tracks.length} lagu dipilih
                </span>
              </div>

              <div className={classes.trackList}>
                {tracks.map((track) => {
                  const localMatch = findLocalSongMatch(
                    { title: track.title, channelTitle: track.artist },
                    localSongs,
                  )
                  const src = track.source
                  const queueJob = src?.video_id
                    ? jobsByVideoId.get(src.video_id)
                    : null
                  const isJobActive =
                    queueJob && ACTIVE_STATUSES.has(queueJob.status)
                  const isInLocal =
                    Boolean(localMatch) || queueJob?.status === 'done'

                  const matchCls =
                    track.match_status === 'matched'
                      ? classes.pillOk
                      : track.match_status === 'warning'
                        ? classes.pillWarn
                        : classes.pillErr
                  const matchLabel =
                    track.match_status === 'matched'
                      ? 'Sesuai'
                      : track.match_status === 'warning'
                        ? 'Perlu Cek'
                        : 'Tidak Ada'

                  return (
                    <div key={track.index} className={classes.trackCard}>
                      <div className={classes.trackTopRow}>
                        <Checkbox
                          checked={selectedSet.has(track.index)}
                          disabled={!src?.url}
                          onChange={() => toggleSelectTrack(track.index)}
                          style={{
                            color: STUDIO_TOKENS.primary,
                            padding: 4,
                          }}
                        />
                        <span className={classes.trackNum}>
                          {track.track_number}
                        </span>
                        <div className={classes.trackMainInfo}>
                          <p className={classes.trackTitle}>{track.title}</p>
                          <p className={classes.trackArtist}>{track.artist}</p>
                        </div>
                        <span className={classes.monoDur}>
                          {track.duration_text || '--:--'}
                        </span>
                        {isInLocal ? (
                          <span className={`${classes.statusPill} ${classes.pillOk}`}>
                            <CheckCircleIcon style={{ fontSize: 13 }} /> Di Lokal
                          </span>
                        ) : isJobActive ? (
                          <span className={`${classes.statusPill} ${classes.pillWarn}`}>
                            {queueJob.status}
                          </span>
                        ) : (
                          <span className={`${classes.statusPill} ${classes.pillMuted}`}>
                            Belum Ada
                          </span>
                        )}
                      </div>

                      <div className={classes.sourceBar}>
                        <div className={classes.sourceLeft}>
                          {src?.thumbnail && (
                            <img
                              src={src.thumbnail}
                              alt={src.title}
                              className={classes.srcThumb}
                            />
                          )}
                          <div className={classes.srcInfo}>
                            <div className={classes.srcTitle}>
                              {src
                                ? `Sumber YT: ${src.title}`
                                : 'Sumber YouTube belum ditemukan — klik Ganti Sumber'}
                            </div>
                            <div className={classes.srcMeta}>
                              <span className={`${classes.statusPill} ${matchCls}`}>
                                {track.match_status === 'warning' && (
                                  <WarningAmberRoundedIcon style={{ fontSize: 12 }} />
                                )}
                                {matchLabel}
                              </span>
                              {src && (
                                <>
                                  <span>{src.channel || 'YouTube'}</span>
                                  <span>• {src.duration_text || '--:--'}</span>
                                </>
                              )}
                              {track.match_reasons?.length > 0 && (
                                <span>• {track.match_reasons.join(', ')}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className={classes.sourceActions}>
                          {src?.video_id && (
                            <>
                              <button
                                type="button"
                                className={classes.smallActionBtn}
                                onClick={() => setPreviewTrack(src)}
                                title="Putar preview video sumber"
                              >
                                <PlayCircleOutlineIcon style={{ fontSize: 15 }} />{' '}
                                Preview
                              </button>
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={classes.smallActionBtn}
                                title="Buka di YouTube"
                                style={{ textDecoration: 'none' }}
                              >
                                <OpenInNewIcon style={{ fontSize: 14 }} />
                              </a>
                            </>
                          )}
                          <button
                            type="button"
                            className={classes.smallActionBtn}
                            onClick={() => openSourcePicker(track)}
                          >
                            <SwapHorizIcon style={{ fontSize: 15 }} /> Ganti Sumber
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </DialogContent>

        <DialogActions className={classes.footer}>
          <Button
            onClick={onClose}
            style={{ color: STUDIO_TOKENS.onSurfaceVariant }}
          >
            Tutup
          </Button>
          <Button
            variant="contained"
            disabled={loading || submitting || selectedTracks.length === 0}
            onClick={handleQueueAlbum}
            className={classes.primaryBtn}
            startIcon={
              submitting ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <CloudDownloadOutlinedIcon />
              )
            }
          >
            {submitting
              ? 'Menambahkan...'
              : `Download Album (${selectedTracks.length} lagu)`}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Nested Source Picker Modal */}
      <Dialog
        open={Boolean(pickerTrack)}
        onClose={() => setPickerTrack(null)}
        fullWidth
        maxWidth="sm"
        classes={{ paper: classes.paper }}
      >
        <DialogTitle className={classes.titleBar}>
          <span className={classes.dialogTitleText} style={{ fontSize: 15 }}>
            Pilih Sumber YouTube — {pickerTrack?.title}
          </span>
          <IconButton
            size="small"
            onClick={() => setPickerTrack(null)}
            style={{ color: STUDIO_TOKENS.onSurfaceVariant }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent className={classes.content}>
          <form
            className={classes.candSearchForm}
            onSubmit={(e) => {
              e.preventDefault()
              if (pickerTrack) loadCandidates(pickerTrack, pickerQuery)
            }}
          >
            <input
              type="text"
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder="Cari video sumber lain di YouTube..."
              className={classes.candInput}
            />
            <Button
              type="submit"
              variant="contained"
              className={classes.primaryBtn}
              startIcon={<SearchIcon />}
            >
              Cari
            </Button>
          </form>

          {pickerLoading ? (
            <div style={{ textAlign: 'center', padding: 24 }}>
              <CircularProgress style={{ color: STUDIO_TOKENS.primary }} size={28} />
            </div>
          ) : pickerCandidates.length === 0 ? (
            <p style={{ color: STUDIO_TOKENS.onSurfaceVariant, textAlign: 'center' }}>
              Tidak ada kandidat ditemukan. Coba ubah kata kunci pencarian di atas.
            </p>
          ) : (
            pickerCandidates.map((cand) => {
              const cls =
                cand.match_status === 'matched'
                  ? classes.pillOk
                  : cand.match_status === 'warning'
                    ? classes.pillWarn
                    : classes.pillErr
              return (
                <div key={cand.video_id} className={classes.candCard}>
                  <div className={classes.sourceLeft}>
                    <img
                      src={cand.thumbnail}
                      alt={cand.title}
                      className={classes.srcThumb}
                    />
                    <div className={classes.srcInfo}>
                      <div className={classes.srcTitle}>{cand.title}</div>
                      <div className={classes.srcMeta}>
                        <span className={`${classes.statusPill} ${cls}`}>
                          {cand.match_status === 'matched' ? 'Sesuai' : 'Perlu Cek'}
                        </span>
                        <span>{cand.channel}</span>
                        <span>• {cand.duration_text || '--:--'}</span>
                        {cand.match_reasons?.length > 0 && (
                          <span>• {cand.match_reasons.join(', ')}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className={classes.sourceActions}>
                    <button
                      type="button"
                      className={classes.smallActionBtn}
                      onClick={() => setPreviewTrack(cand)}
                    >
                      <PlayCircleOutlineIcon style={{ fontSize: 15 }} />
                    </button>
                    <Button
                      size="small"
                      variant="contained"
                      onClick={() => applyCandidateToTrack(cand)}
                      className={classes.primaryBtn}
                      style={{ padding: '4px 12px', fontSize: 12 }}
                    >
                      Pilih
                    </Button>
                  </div>
                </div>
              )
            })
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

export default AlbumDownloadDialog
