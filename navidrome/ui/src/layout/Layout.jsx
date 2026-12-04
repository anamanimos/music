import React, { useState, useCallback } from 'react'
import { useSelector } from 'react-redux'
import {
  ThemeProvider,
  createMuiTheme,
  makeStyles,
  Drawer,
  useMediaQuery,
} from '@material-ui/core'
import { HotKeys } from 'react-hotkeys'
import Menu from './Menu'
import AppBar from './AppBar'
import Notification from './Notification'
import NowPlayingQueuePanel from './NowPlayingQueuePanel'
import useCurrentTheme from '../themes/useCurrentTheme'
import { useSearchRefocus } from '../common'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const useStyles = makeStyles((theme) => ({
  shell: {
    minHeight: '100vh',
    display: 'flex',
    backgroundColor: STUDIO_TOKENS.background,
    color: STUDIO_TOKENS.onSurface,
  },
  desktopSidebar: {
    display: 'flex',
    [theme.breakpoints.down('sm')]: {
      display: 'none',
    },
  },
  centerColumn: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
  },
  mainContent: {
    flex: 1,
    padding: 24,
    paddingBottom: (props) => (props.hasQueue ? 104 : 32),
    minWidth: 0,
  },
  rightPanelWrap: {
    display: 'flex',
    [theme.breakpoints.down('md')]: {
      display: 'none',
    },
  },
}))

const StudioShell = ({ children }) => {
  const queue = useSelector((state) => state.player?.queue)
  const isMobile = useMediaQuery((theme) => theme.breakpoints.down('sm'))
  const isDesktopQueue = useMediaQuery('(min-width:1280px)')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [showQueuePanel, setShowQueuePanel] = useState(true)
  const classes = useStyles({ hasQueue: (queue?.length || 0) > 0 })
  useSearchRefocus()

  const toggleMobileMenu = useCallback(
    () => setMobileMenuOpen((prev) => !prev),
    [],
  )

  const keyHandlers = {
    TOGGLE_MENU: toggleMobileMenu,
  }

  return (
    <HotKeys handlers={keyHandlers}>
      <div className={classes.shell}>
        <div className={classes.desktopSidebar}>
          <Menu />
        </div>

        {isMobile && (
          <Drawer
            open={mobileMenuOpen}
            onClose={() => setMobileMenuOpen(false)}
            PaperProps={{
              style: {
                backgroundColor: STUDIO_TOKENS.surface,
                borderRight: `1px solid ${STUDIO_TOKENS.outline}`,
              },
            }}
          >
            <Menu onNavigate={() => setMobileMenuOpen(false)} />
          </Drawer>
        )}

        <div className={classes.centerColumn}>
          <AppBar
            onToggleMobileMenu={toggleMobileMenu}
            showQueuePanel={showQueuePanel}
            onToggleQueuePanel={() => setShowQueuePanel((prev) => !prev)}
          />
          <main className={classes.mainContent}>{children}</main>
        </div>

        {showQueuePanel && isDesktopQueue && (
          <div className={classes.rightPanelWrap}>
            <NowPlayingQueuePanel onClose={() => setShowQueuePanel(false)} />
          </div>
        )}
      </div>
      <Notification />
    </HotKeys>
  )
}

const Layout = ({ children }) => {
  const theme = useCurrentTheme()
  return (
    <ThemeProvider theme={createMuiTheme(theme)}>
      <StudioShell>{children}</StudioShell>
    </ThemeProvider>
  )
}

export default Layout
