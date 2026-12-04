import React, { useState } from 'react'
import { useSelector } from 'react-redux'
import { Divider, makeStyles, IconButton } from '@material-ui/core'
import { Link, useLocation } from 'react-router-dom'
import clsx from 'clsx'
import HomeIcon from '@material-ui/icons/Home'
import SearchIcon from '@material-ui/icons/Search'
import OndemandVideoIcon from '@material-ui/icons/OndemandVideo'
import AlbumIcon from '@material-ui/icons/Album'
import PeopleIcon from '@material-ui/icons/People'
import MusicNoteIcon from '@material-ui/icons/MusicNote'
import QueueMusicIcon from '@material-ui/icons/QueueMusic'
import FavoriteIcon from '@material-ui/icons/Favorite'
import RadioIcon from '@material-ui/icons/Radio'
import GraphicEqIcon from '@material-ui/icons/GraphicEq'
import AddIcon from '@material-ui/icons/Add'
import PlaylistsSubMenu from './PlaylistsSubMenu'
import LibrarySelector from '../common/LibrarySelector'
import SevencolsLogo from '../common/SevencolsLogo'
import config from '../config'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const useStyles = makeStyles({
  root: {
    width: 240,
    flexShrink: 0,
    backgroundColor: STUDIO_TOKENS.surface,
    borderRight: `1px solid ${STUDIO_TOKENS.outline}`,
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    position: 'sticky',
    top: 0,
    alignSelf: 'flex-start',
  },
  brandHeader: {
    height: 64,
    padding: '0 24px',
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    borderBottom: '1px solid rgba(42, 42, 42, 0.6)',
    textDecoration: 'none',
    flexShrink: 0,
  },
  brandBadge: {
    width: 32,
    height: 32,
    borderRadius: 9999,
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 14px rgba(255, 102, 0, 0.25)',
  },
  brandTitle: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 17,
    fontWeight: 700,
    lineHeight: '24px',
    letterSpacing: '-0.2px',
    color: STUDIO_TOKENS.onSurface,
    whiteSpace: 'nowrap',
  },
  nav: {
    padding: '16px 8px',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  navItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '10px 16px',
    borderRadius: 8,
    textDecoration: 'none',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurfaceVariant,
    transition: 'color 120ms ease-out, background-color 120ms ease-out',
    '&:hover': {
      color: STUDIO_TOKENS.onSurface,
      backgroundColor: 'rgba(26, 26, 26, 0.6)',
    },
  },
  navItemActive: {
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    color: STUDIO_TOKENS.primary,
    '&:hover': {
      color: STUDIO_TOKENS.primary,
      backgroundColor: STUDIO_TOKENS.surfaceContainer,
    },
  },
  divider: {
    margin: '0 16px',
    backgroundColor: STUDIO_TOKENS.outline,
  },
  playlistsArea: {
    flex: 1,
    overflowY: 'auto',
    padding: '12px 8px 104px 8px',
  },
  playlistsHeader: {
    padding: '4px 16px 8px 16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  playlistsTitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
})

const NAV_ITEMS = [
  { to: '/home', match: ['/', '/home'], label: 'Home', icon: HomeIcon },
  { to: '/search', match: ['/search'], label: 'Search', icon: SearchIcon },
  { to: '/ysearch', match: ['/ysearch'], label: 'YouTube Search', icon: OndemandVideoIcon },
  { to: '/album/all', match: ['/album'], exclude: ['/album/starred'], label: 'Albums', icon: AlbumIcon },
  { to: '/artist', match: ['/artist'], label: 'Artists', icon: PeopleIcon },
  { to: '/song', match: ['/song'], label: 'Songs', icon: MusicNoteIcon },
  { to: '/playlist', match: ['/playlist'], label: 'Playlists', icon: QueueMusicIcon },
  { to: '/album/starred', match: ['/album/starred'], label: 'Favorites', icon: FavoriteIcon },
  { to: '/radio', match: ['/radio'], label: 'Radio', icon: RadioIcon },
]

const Menu = ({ dense = false, onNavigate }) => {
  const classes = useStyles()
  const location = useLocation()
  const queue = useSelector((state) => state.player?.queue)
  const [state, setState] = useState({
    menuAlbumList: true,
    menuPlaylists: true,
    menuSharedPlaylists: true,
  })

  const isActive = (item) => {
    const p = location.pathname
    if (item.exclude?.some((ex) => p.startsWith(ex))) return false
    return item.match.some((m) => (m === '/' ? p === '/' : p.startsWith(m)))
  }

  return (
    <aside className={classes.root} aria-label="Sidebar Navigation">
      <Link to="/home" className={classes.brandHeader} onClick={onNavigate}>
        <div className={classes.brandBadge}>
          <SevencolsLogo size={22} color={STUDIO_TOKENS.onPrimary} />
        </div>
        <span className={classes.brandTitle}>Sevencols Music</span>
      </Link>

      <nav aria-label="Primary" className={classes.nav}>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = isActive(item)
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={clsx(classes.navItem, {
                [classes.navItemActive]: active,
              })}
            >
              <Icon style={{ fontSize: 20 }} />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      <LibrarySelector />
      <Divider className={classes.divider} />

      <div
        className={classes.playlistsArea}
        style={{ paddingBottom: queue?.length > 0 ? 112 : 24 }}
      >
        <div className={classes.playlistsHeader}>
          <span className={classes.playlistsTitle}>Your Playlists</span>
          <IconButton
            component={Link}
            to="/playlist/create"
            size="small"
            aria-label="Create playlist"
            onClick={onNavigate}
          >
            <AddIcon fontSize="small" />
          </IconButton>
        </div>
        {config.devSidebarPlaylists && (
          <PlaylistsSubMenu
            state={state}
            setState={setState}
            sidebarIsOpen={true}
            dense={dense}
          />
        )}
      </div>
    </aside>
  )
}

export default Menu
