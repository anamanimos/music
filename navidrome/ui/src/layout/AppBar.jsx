import React, { useState, useEffect, useCallback } from 'react'
import { useHistory, useLocation, Link } from 'react-router-dom'
import {
  useTranslate,
  usePermissions,
  useLogout,
  useGetIdentity,
  getResources,
} from 'react-admin'
import { useSelector } from 'react-redux'
import {
  makeStyles,
  IconButton,
  Menu,
  MenuItem,
  ListItemIcon,
  Divider,
  Avatar,
} from '@material-ui/core'
import MenuIcon from '@material-ui/icons/Menu'
import ChevronLeftIcon from '@material-ui/icons/ChevronLeft'
import ChevronRightIcon from '@material-ui/icons/ChevronRight'
import SearchIcon from '@material-ui/icons/Search'
import QueueMusicIcon from '@material-ui/icons/QueueMusic'
import ExpandMoreIcon from '@material-ui/icons/ExpandMore'
import ExitToAppIcon from '@material-ui/icons/ExitToApp'
import {
  MdInfo,
  MdPerson,
  MdPhonelink,
  MdSupervisorAccount,
  MdTune,
  MdLibraryMusic,
  MdDevices,
  MdSettings,
} from 'react-icons/md'
import ActivityPanel from './ActivityPanel'
import NowPlayingPanel from './NowPlayingPanel'
import DownloadQueueMenu from '../ysearch/DownloadQueueMenu'
import AnnouncerMenu from './AnnouncerMenu'
import { Dialogs } from '../dialogs/Dialogs'
import { AboutDialog, QuickConnectDialog } from '../dialogs'
import config from '../config'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const useStyles = makeStyles((theme) => ({
  header: {
    height: 64,
    padding: '0 24px',
    backgroundColor: STUDIO_TOKENS.surface,
    borderBottom: `1px solid ${STUDIO_TOKENS.outline}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    position: 'sticky',
    top: 0,
    zIndex: 20,
    flexShrink: 0,
    [theme.breakpoints.down('xs')]: {
      height: 56,
      padding: '0 10px',
      gap: 8,
    },
  },
  leftGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
    maxWidth: 580,
    [theme.breakpoints.down('xs')]: {
      gap: 6,
    },
  },
  menuToggle: {
    display: 'none',
    [theme.breakpoints.down('sm')]: {
      display: 'inline-flex',
    },
  },
  navButtons: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
    [theme.breakpoints.down('xs')]: {
      display: 'none',
    },
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 9999,
    border: 'none',
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    color: STUDIO_TOKENS.onSurfaceVariant,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'background-color 120ms ease-out, color 120ms ease-out',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
      color: STUDIO_TOKENS.onSurface,
    },
  },
  searchWrap: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    [theme.breakpoints.down('xs')]: {
      display: 'none',
    },
  },
  mobileSearchBtn: {
    display: 'none',
    color: STUDIO_TOKENS.onSurfaceVariant,
    [theme.breakpoints.down('xs')]: {
      display: 'inline-flex',
    },
  },
  mobileSearchBtnActive: {
    color: STUDIO_TOKENS.primary,
  },
  searchIcon: {
    position: 'absolute',
    left: 16,
    color: STUDIO_TOKENS.onSurfaceVariant,
    pointerEvents: 'none',
    fontSize: 20,
    [theme.breakpoints.down('xs')]: {
      left: 10,
      fontSize: 18,
    },
  },
  searchInput: {
    width: '100%',
    minWidth: 0,
    borderRadius: 9999,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '9px 16px 9px 44px',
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
    [theme.breakpoints.down('xs')]: {
      padding: '7px 10px 7px 32px',
      fontSize: 13,
    },
  },
  rightGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
    [theme.breakpoints.down('xs')]: {
      gap: 2,
    },
  },
  hideXs: {
    display: 'inline-flex',
    [theme.breakpoints.down('xs')]: {
      display: 'none',
    },
  },
  queueBtn: {
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  queueBtnActive: {
    color: STUDIO_TOKENS.primary,
  },
  userPill: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    borderRadius: 9999,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '4px 12px 4px 6px',
    cursor: 'pointer',
    color: STUDIO_TOKENS.onSurface,
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    transition: 'background-color 120ms ease-out',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
    },
    [theme.breakpoints.down('xs')]: {
      padding: 2,
      gap: 0,
    },
  },
  avatar: {
    width: 28,
    height: 28,
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    fontSize: 13,
    fontWeight: 700,
    [theme.breakpoints.down('xs')]: {
      width: 26,
      height: 26,
      fontSize: 12,
    },
  },
  userChevron: {
    color: STUDIO_TOKENS.onSurfaceVariant,
    [theme.breakpoints.down('xs')]: {
      display: 'none',
    },
  },
  userName: {
    maxWidth: 130,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    [theme.breakpoints.down('xs')]: {
      display: 'none',
    },
  },
}))

const RESOURCE_ICONS = {
  user: MdSupervisorAccount,
  player: MdDevices,
  transcoding: MdTune,
  library: MdLibraryMusic,
  missing: MdSettings,
  plugin: MdSettings,
}

const AppBar = ({ onToggleMobileMenu, showQueuePanel, onToggleQueuePanel }) => {
  const classes = useStyles()
  const history = useHistory()
  const location = useLocation()
  const translate = useTranslate()
  const logout = useLogout()
  const { permissions } = usePermissions()
  const { identity } = useGetIdentity()
  const resources = useSelector(getResources)

  const [anchorEl, setAnchorEl] = useState(null)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [qcOpen, setQcOpen] = useState(false)

  const urlQuery =
    location.pathname === '/search'
      ? new URLSearchParams(location.search).get('q') || ''
      : ''
  const [searchValue, setSearchValue] = useState(urlQuery)

  useEffect(() => {
    if (location.pathname === '/search') {
      setSearchValue(urlQuery)
    } else {
      setSearchValue('')
    }
  }, [location.pathname, urlQuery])

  const handleSearchSubmit = useCallback(
    (e) => {
      e.preventDefault()
      const q = searchValue.trim()
      history.push(q ? `/search?q=${encodeURIComponent(q)}` : '/search')
    },
    [searchValue, history],
  )

  const handleSearchChange = useCallback(
    (e) => {
      const val = e.target.value
      setSearchValue(val)
      if (location.pathname === '/search') {
        history.replace(
          val.trim() ? `/search?q=${encodeURIComponent(val.trim())}` : '/search',
        )
      }
    },
    [location.pathname, history],
  )

  const displayName =
    identity?.fullName || localStorage.getItem('name') || localStorage.getItem('username') || 'User'

  const settingsResources = resources.filter(
    (r) => r.name !== 'user' && r.hasList && r.options?.subMenu === 'settings',
  )

  return (
    <header className={classes.header}>
      <div className={classes.leftGroup}>
        <IconButton
          className={classes.menuToggle}
          onClick={onToggleMobileMenu}
          aria-label="Toggle navigation menu"
          size="small"
        >
          <MenuIcon />
        </IconButton>

        <div className={classes.navButtons}>
          <button
            type="button"
            className={classes.circleBtn}
            aria-label="Go back"
            onClick={() => history.goBack()}
          >
            <ChevronLeftIcon fontSize="small" />
          </button>
          <button
            type="button"
            className={classes.circleBtn}
            aria-label="Go forward"
            onClick={() => history.goForward()}
          >
            <ChevronRightIcon fontSize="small" />
          </button>
        </div>

        <form onSubmit={handleSearchSubmit} className={classes.searchWrap}>
          <SearchIcon className={classes.searchIcon} />
          <input
            type="search"
            value={searchValue}
            onChange={handleSearchChange}
            placeholder="Search songs, albums, artists..."
            aria-label="Search library"
            className={classes.searchInput}
          />
        </form>
      </div>

      <div className={classes.rightGroup}>
        <IconButton
          size="small"
          aria-label="Search"
          className={`${classes.mobileSearchBtn} ${
            location.pathname === '/search' ? classes.mobileSearchBtnActive : ''
          }`}
          onClick={() => history.push('/search')}
        >
          <SearchIcon />
        </IconButton>
        <AnnouncerMenu />
        <DownloadQueueMenu />
        {config.devActivityPanel &&
          permissions === 'admin' &&
          config.enableNowPlaying && <NowPlayingPanel />}
        {config.devActivityPanel && permissions === 'admin' && (
          <span className={classes.hideXs}>
            <ActivityPanel />
          </span>
        )}

        <IconButton
          size="small"
          aria-label="Toggle Queue Panel"
          className={`${classes.queueBtn} ${
            showQueuePanel ? classes.queueBtnActive : ''
          }`}
          onClick={onToggleQueuePanel}
        >
          <QueueMusicIcon />
        </IconButton>

        <button
          type="button"
          className={classes.userPill}
          onClick={(e) => setAnchorEl(e.currentTarget)}
          aria-haspopup="true"
          aria-expanded={Boolean(anchorEl)}
        >
          <Avatar className={classes.avatar} src={identity?.avatar}>
            {displayName.charAt(0).toUpperCase()}
          </Avatar>
          <span className={classes.userName}>{displayName}</span>
          <ExpandMoreIcon fontSize="small" className={classes.userChevron} />
        </button>

        <Menu
          anchorEl={anchorEl}
          open={Boolean(anchorEl)}
          onClose={() => setAnchorEl(null)}
          getContentAnchorEl={null}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <MenuItem
            component={Link}
            to="/personal"
            onClick={() => setAnchorEl(null)}
          >
            <ListItemIcon style={{ minWidth: 34, color: STUDIO_TOKENS.onSurfaceVariant }}>
              <MdPerson size={20} />
            </ListItemIcon>
            {translate('menu.personal.name', { _: 'Personal' })}
          </MenuItem>

          {config.enableQuickConnect && (
            <MenuItem
              onClick={() => {
                setAnchorEl(null)
                setQcOpen(true)
              }}
            >
              <ListItemIcon style={{ minWidth: 34, color: STUDIO_TOKENS.onSurfaceVariant }}>
                <MdPhonelink size={20} />
              </ListItemIcon>
              {translate('menu.quickConnect.name', { _: 'Quick Connect' })}
            </MenuItem>
          )}

          <Divider style={{ margin: '6px 0' }} />

          {(permissions === 'admin' || config.enableUserEditing) && (
            <MenuItem
              component={Link}
              to={
                permissions === 'admin'
                  ? '/user'
                  : `/user/${localStorage.getItem('userId')}`
              }
              onClick={() => setAnchorEl(null)}
            >
              <ListItemIcon style={{ minWidth: 34, color: STUDIO_TOKENS.onSurfaceVariant }}>
                {permissions === 'admin' ? (
                  <MdSupervisorAccount size={20} />
                ) : (
                  <MdPerson size={20} />
                )}
              </ListItemIcon>
              {translate('resources.user.name', {
                smart_count: permissions === 'admin' ? 2 : 1,
                _: 'Users',
              })}
            </MenuItem>
          )}

          {settingsResources.map((r) => {
            const Icon = RESOURCE_ICONS[r.name] || MdSettings
            const label = r.options?.label
              ? translate(r.options.label)
              : translate(`resources.${r.name}.name`, { smart_count: 2 })
            return (
              <MenuItem
                key={r.name}
                component={Link}
                to={`/${r.name}`}
                onClick={() => setAnchorEl(null)}
              >
                <ListItemIcon style={{ minWidth: 34, color: STUDIO_TOKENS.onSurfaceVariant }}>
                  <Icon size={20} />
                </ListItemIcon>
                {label}
              </MenuItem>
            )
          })}

          <Divider style={{ margin: '6px 0' }} />

          <MenuItem
            onClick={() => {
              setAnchorEl(null)
              setAboutOpen(true)
            }}
          >
            <ListItemIcon style={{ minWidth: 34, color: STUDIO_TOKENS.onSurfaceVariant }}>
              <MdInfo size={20} />
            </ListItemIcon>
            {translate('menu.about', { _: 'About' })}
          </MenuItem>

          <MenuItem
            onClick={() => {
              setAnchorEl(null)
              logout()
            }}
            style={{ color: STUDIO_TOKENS.error }}
          >
            <ListItemIcon style={{ minWidth: 34, color: STUDIO_TOKENS.error }}>
              <ExitToAppIcon fontSize="small" />
            </ListItemIcon>
            {translate('ra.auth.logout', { _: 'Log out' })}
          </MenuItem>
        </Menu>
      </div>

      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
      {config.enableQuickConnect && (
        <QuickConnectDialog open={qcOpen} onClose={() => setQcOpen(false)} />
      )}
      <Dialogs />
    </header>
  )
}

export default AppBar
