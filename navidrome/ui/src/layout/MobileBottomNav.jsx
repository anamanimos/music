import React, { useState, useEffect, useCallback } from 'react'
import { useSelector } from 'react-redux'
import { useHistory, useLocation, Link } from 'react-router-dom'
import { useDataProvider, useNotify, useRefresh } from 'react-admin'
import {
  makeStyles,
  Drawer,
  Dialog,
  IconButton,
  Switch,
  CircularProgress,
} from '@material-ui/core'
import HomeIcon from '@material-ui/icons/Home'
import SearchIcon from '@material-ui/icons/Search'
import LibraryMusicIcon from '@material-ui/icons/LibraryMusic'
import AddBoxOutlinedIcon from '@material-ui/icons/AddBoxOutlined'
import AddIcon from '@material-ui/icons/Add'
import CloseIcon from '@material-ui/icons/Close'
import MusicNoteIcon from '@material-ui/icons/MusicNote'
import AlbumIcon from '@material-ui/icons/Album'
import PeopleIcon from '@material-ui/icons/People'
import QueueMusicIcon from '@material-ui/icons/QueueMusic'
import FavoriteIcon from '@material-ui/icons/Favorite'
import RadioIcon from '@material-ui/icons/Radio'
import ChevronRightIcon from '@material-ui/icons/ChevronRight'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const useStyles = makeStyles((theme) => ({
  nav: {
    display: 'none',
    [theme.breakpoints.down('xs')]: {
      position: 'fixed',
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 105,
      height: 'calc(60px + env(safe-area-inset-bottom, 0px))',
      paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      boxSizing: 'border-box',
      backgroundColor: 'rgba(12, 12, 14, 0.94)',
      backdropFilter: 'blur(20px) saturate(140%)',
      WebkitBackdropFilter: 'blur(20px) saturate(140%)',
      borderTop: `1px solid ${STUDIO_TOKENS.outline}`,
      display: 'grid',
      gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
      alignItems: 'center',
    },
  },
  navBtn: {
    appearance: 'none',
    background: 'transparent',
    border: 'none',
    padding: '6px 4px',
    margin: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    color: STUDIO_TOKENS.onSurfaceVariant,
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 11,
    fontWeight: 600,
    lineHeight: '14px',
    cursor: 'pointer',
    WebkitTapHighlightColor: 'transparent',
    transition: 'color 120ms ease-out',
    minWidth: 0,
    '&:active': {
      transform: 'scale(0.96)',
    },
  },
  navBtnActive: {
    color: STUDIO_TOKENS.primary,
  },
  navLabel: {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: '100%',
  },
  libraryPaper: {
    background:
      'linear-gradient(180deg, rgba(22, 22, 26, 0.98) 0%, rgba(12, 12, 14, 0.99) 100%)',
    backdropFilter: 'blur(24px)',
    WebkitBackdropFilter: 'blur(24px)',
    borderTop: `1px solid ${STUDIO_TOKENS.outline}`,
    borderRadius: '18px 18px 0 0',
    color: STUDIO_TOKENS.onSurface,
    maxHeight: '78vh',
    paddingBottom: 'calc(72px + env(safe-area-inset-bottom, 0px))',
  },
  sheetHandleWrap: {
    display: 'flex',
    justifyContent: 'center',
    paddingTop: 10,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 9999,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  sheetHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '12px 18px 10px',
    borderBottom: `1px solid rgba(255, 255, 255, 0.06)`,
  },
  sheetTitle: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 18,
    fontWeight: 700,
    margin: 0,
    color: STUDIO_TOKENS.onSurface,
  },
  sheetBody: {
    padding: '14px 16px 12px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 18,
  },
  quickGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: 10,
  },
  quickCard: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '12px 14px',
    borderRadius: 12,
    textDecoration: 'none',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    color: STUDIO_TOKENS.onSurface,
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    transition: 'background-color 120ms ease-out',
    '&:active': {
      backgroundColor: 'rgba(255, 102, 0, 0.14)',
    },
  },
  quickIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    color: STUDIO_TOKENS.primary,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  playlistsSectionHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  playlistsLabel: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  inlineCreateBtn: {
    appearance: 'none',
    background: 'rgba(255, 102, 0, 0.14)',
    border: '1px solid rgba(255, 102, 0, 0.35)',
    borderRadius: 9999,
    color: STUDIO_TOKENS.primary,
    padding: '4px 10px',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },
  playlistList: {
    display: 'flex',
    flexDirection: 'column',
    borderRadius: 12,
    border: '1px solid rgba(255, 255, 255, 0.07)',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    overflow: 'hidden',
  },
  playlistRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: '11px 14px',
    textDecoration: 'none',
    color: STUDIO_TOKENS.onSurface,
    borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
    '&:last-child': {
      borderBottom: 'none',
    },
    '&:active': {
      backgroundColor: 'rgba(255, 255, 255, 0.06)',
    },
  },
  playlistRowInfo: {
    minWidth: 0,
    flex: 1,
  },
  playlistName: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  playlistMeta: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: '2px 0 0',
  },
  emptyPlaylists: {
    padding: '14px',
    fontSize: 13,
    color: STUDIO_TOKENS.onSurfaceVariant,
    textAlign: 'center',
  },
  dialogPaper: {
    borderRadius: 16,
    background:
      'linear-gradient(165deg, rgba(30, 30, 34, 0.96) 0%, rgba(16, 16, 18, 0.98) 100%)',
    backdropFilter: 'blur(20px)',
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    color: STUDIO_TOKENS.onSurface,
    width: '92vw',
    maxWidth: 420,
    margin: 16,
    padding: 20,
    boxShadow: '0 24px 60px rgba(0, 0, 0, 0.85)',
  },
  dialogHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  dialogTitle: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 18,
    fontWeight: 700,
    margin: 0,
    color: STUDIO_TOKENS.onSurface,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  fieldLabel: {
    display: 'block',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurfaceVariant,
    marginBottom: 6,
  },
  textInput: {
    width: '100%',
    boxSizing: 'border-box',
    borderRadius: 10,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '10px 14px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 16,
    color: STUDIO_TOKENS.onSurface,
    outline: 'none',
    '&:focus': {
      borderColor: STUDIO_TOKENS.primary,
    },
  },
  switchRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '8px 12px',
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    border: `1px solid ${STUDIO_TOKENS.outline}`,
  },
  switchLabel: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurface,
  },
  dialogActions: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  cancelBtn: {
    borderRadius: 9999,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: 'transparent',
    color: STUDIO_TOKENS.onSurfaceVariant,
    padding: '9px 18px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
  },
  submitBtn: {
    borderRadius: 9999,
    border: 'none',
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    padding: '10px 20px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    '&:disabled': {
      opacity: 0.6,
      cursor: 'default',
    },
  },
}))

const LIBRARY_LINKS = [
  { to: '/song', label: 'Songs', icon: MusicNoteIcon },
  { to: '/album/all', label: 'Albums', icon: AlbumIcon },
  { to: '/artist', label: 'Artists', icon: PeopleIcon },
  { to: '/playlist', label: 'Playlists', icon: QueueMusicIcon },
  { to: '/album/starred', label: 'Favorites', icon: FavoriteIcon },
  { to: '/radio', label: 'Radio', icon: RadioIcon },
]

const MobileBottomNav = () => {
  const classes = useStyles()
  const history = useHistory()
  const location = useLocation()
  const dataProvider = useDataProvider()
  const notify = useNotify()
  const refresh = useRefresh()

  const playlistData = useSelector(
    (state) => state.admin?.resources?.playlist?.data,
  )
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [fetchedPlaylists, setFetchedPlaylists] = useState([])
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [comment, setComment] = useState('')
  const [isPublic, setIsPublic] = useState(true)
  const [saving, setSaving] = useState(false)

  const path = location.pathname
  const isHomeActive = path === '/' || path.startsWith('/home')
  const isSearchActive = path.startsWith('/search') || path.startsWith('/ysearch')
  const isLibraryRoute =
    path.startsWith('/song') ||
    path.startsWith('/album') ||
    path.startsWith('/artist') ||
    path.startsWith('/playlist') ||
    path.startsWith('/radio')

  const storePlaylists = Object.values(playlistData || {})
  const playlists = storePlaylists.length > 0 ? storePlaylists : fetchedPlaylists

  useEffect(() => {
    if (!libraryOpen || storePlaylists.length > 0) return
    let active = true
    dataProvider
      .getList('playlist', {
        pagination: { page: 1, perPage: 30 },
        sort: { field: 'name', order: 'ASC' },
        filter: {},
      })
      .then((res) => {
        if (active && Array.isArray(res?.data)) {
          setFetchedPlaylists(res.data)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [libraryOpen, storePlaylists.length, dataProvider])

  const go = useCallback(
    (to) => {
      setLibraryOpen(false)
      history.push(to)
    },
    [history],
  )

  const handleOpenCreate = useCallback(() => {
    setLibraryOpen(false)
    setName('')
    setComment('')
    setIsPublic(true)
    setCreateOpen(true)
  }, [])

  const handleCreateSubmit = async (e) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || saving) return
    setSaving(true)
    try {
      const res = await dataProvider.create('playlist', {
        data: {
          name: trimmed,
          comment: comment.trim(),
          public: isPublic,
        },
      })
      notify('Playlist created', 'info')
      setCreateOpen(false)
      setFetchedPlaylists([])
      refresh()
      if (res?.data?.id) {
        history.push(`/playlist/${res.data.id}/show`)
      } else {
        history.push('/playlist')
      }
    } catch (err) {
      notify(err?.message || 'Failed to create playlist', 'warning')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <nav className={classes.nav} aria-label="Mobile Navigation">
        <button
          type="button"
          className={`${classes.navBtn} ${
            isHomeActive && !libraryOpen ? classes.navBtnActive : ''
          }`}
          onClick={() => go('/home')}
        >
          <HomeIcon style={{ fontSize: 22 }} />
          <span className={classes.navLabel}>Home</span>
        </button>

        <button
          type="button"
          className={`${classes.navBtn} ${
            isSearchActive && !libraryOpen ? classes.navBtnActive : ''
          }`}
          onClick={() => go('/search')}
        >
          <SearchIcon style={{ fontSize: 22 }} />
          <span className={classes.navLabel}>Search</span>
        </button>

        <button
          type="button"
          className={`${classes.navBtn} ${
            libraryOpen || isLibraryRoute ? classes.navBtnActive : ''
          }`}
          onClick={() => setLibraryOpen((prev) => !prev)}
        >
          <LibraryMusicIcon style={{ fontSize: 22 }} />
          <span className={classes.navLabel}>Your Library</span>
        </button>

        <button
          type="button"
          className={`${classes.navBtn} ${
            createOpen ? classes.navBtnActive : ''
          }`}
          onClick={handleOpenCreate}
        >
          <AddBoxOutlinedIcon style={{ fontSize: 22 }} />
          <span className={classes.navLabel}>Create</span>
        </button>
      </nav>

      <Drawer
        anchor="bottom"
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        PaperProps={{ className: classes.libraryPaper }}
      >
        <div className={classes.sheetHandleWrap}>
          <span className={classes.sheetHandle} />
        </div>
        <div className={classes.sheetHeader}>
          <h2 className={classes.sheetTitle}>Your Library</h2>
          <IconButton
            size="small"
            aria-label="Close library"
            onClick={() => setLibraryOpen(false)}
            style={{ color: STUDIO_TOKENS.onSurfaceVariant }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </div>

        <div className={classes.sheetBody}>
          <div className={classes.quickGrid}>
            {LIBRARY_LINKS.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={classes.quickCard}
                  onClick={() => setLibraryOpen(false)}
                >
                  <span className={classes.quickIconWrap}>
                    <Icon style={{ fontSize: 18 }} />
                  </span>
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </div>

          <div>
            <div className={classes.playlistsSectionHeader}>
              <span className={classes.playlistsLabel}>Your Playlists</span>
              <button
                type="button"
                className={classes.inlineCreateBtn}
                onClick={handleOpenCreate}
              >
                <AddIcon style={{ fontSize: 14 }} />
                <span>New Playlist</span>
              </button>
            </div>

            <div className={classes.playlistList}>
              {playlists.length === 0 ? (
                <div className={classes.emptyPlaylists}>
                  No playlists yet. Tap &ldquo;New Playlist&rdquo; to create one.
                </div>
              ) : (
                playlists.slice(0, 12).map((pls) => (
                  <Link
                    key={pls.id}
                    to={`/playlist/${pls.id}/show`}
                    className={classes.playlistRow}
                    onClick={() => setLibraryOpen(false)}
                  >
                    <div className={classes.playlistRowInfo}>
                      <p className={classes.playlistName}>{pls.name}</p>
                      <p className={classes.playlistMeta}>
                        {pls.songCount || 0} songs
                      </p>
                    </div>
                    <ChevronRightIcon
                      style={{
                        fontSize: 18,
                        color: STUDIO_TOKENS.onSurfaceVariant,
                      }}
                    />
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      </Drawer>

      <Dialog
        open={createOpen}
        onClose={() => !saving && setCreateOpen(false)}
        PaperProps={{ className: classes.dialogPaper }}
      >
        <div className={classes.dialogHeader}>
          <h2 className={classes.dialogTitle}>Create Playlist</h2>
          <IconButton
            size="small"
            aria-label="Close create playlist modal"
            disabled={saving}
            onClick={() => setCreateOpen(false)}
            style={{ color: STUDIO_TOKENS.onSurfaceVariant }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </div>

        <form onSubmit={handleCreateSubmit} className={classes.form}>
          <div>
            <label htmlFor="mobile-playlist-name" className={classes.fieldLabel}>
              Playlist Name
            </label>
            <input
              id="mobile-playlist-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kerja Produktif"
              required
              autoFocus
              className={classes.textInput}
            />
          </div>

          <div>
            <label
              htmlFor="mobile-playlist-comment"
              className={classes.fieldLabel}
            >
              Description (Optional)
            </label>
            <textarea
              id="mobile-playlist-comment"
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Notes or mood for this playlist..."
              className={classes.textInput}
              style={{ resize: 'vertical' }}
            />
          </div>

          <div className={classes.switchRow}>
            <span className={classes.switchLabel}>Public Playlist</span>
            <Switch
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              color="primary"
            />
          </div>

          <div className={classes.dialogActions}>
            <button
              type="button"
              className={classes.cancelBtn}
              disabled={saving}
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={classes.submitBtn}
              disabled={saving || !name.trim()}
            >
              {saving && (
                <CircularProgress size={14} style={{ color: '#0A0A0A' }} />
              )}
              <span>{saving ? 'Creating...' : 'Create'}</span>
            </button>
          </div>
        </form>
      </Dialog>
    </>
  )
}

export default MobileBottomNav
