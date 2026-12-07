import stylesheet from './navidromeStudio.css.js'

export const STUDIO_TOKENS = {
  primary: '#FF6600',
  onPrimary: '#0A0A0A',
  primaryHover: '#FF8C56',
  primaryMuted: '#360F00',
  background: '#0A0A0A',
  surface: '#121212',
  surfaceContainer: '#1A1A1A',
  surfaceContainerHigh: '#242424',
  outline: '#2A2A2A',
  outlineVariant: '#3D3D3D',
  onSurface: '#FFFFFF',
  onSurfaceVariant: '#A3A3A3',
  success: '#22C55E',
  error: '#EF4444',
  warning: '#F59E0B',
}

export default {
  themeName: 'Navidrome Studio',
  palette: {
    type: 'dark',
    primary: {
      light: STUDIO_TOKENS.primaryHover,
      main: STUDIO_TOKENS.primary,
      dark: '#CC5200',
      contrastText: STUDIO_TOKENS.onPrimary,
    },
    secondary: {
      main: STUDIO_TOKENS.onSurface,
      contrastText: STUDIO_TOKENS.onPrimary,
    },
    background: {
      default: STUDIO_TOKENS.background,
      paper: STUDIO_TOKENS.surfaceContainer,
    },
    text: {
      primary: STUDIO_TOKENS.onSurface,
      secondary: STUDIO_TOKENS.onSurfaceVariant,
    },
    divider: STUDIO_TOKENS.outline,
    error: {
      main: STUDIO_TOKENS.error,
      contrastText: '#1C1C1C',
    },
    success: {
      main: STUDIO_TOKENS.success,
      contrastText: STUDIO_TOKENS.onPrimary,
    },
    warning: {
      main: STUDIO_TOKENS.warning,
      contrastText: STUDIO_TOKENS.onPrimary,
    },
  },
  typography: {
    fontFamily: '"Instrument Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    h1: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontWeight: 800,
      letterSpacing: '-0.025em',
    },
    h2: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontWeight: 700,
      letterSpacing: '-0.02em',
    },
    h3: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontWeight: 700,
      letterSpacing: '-0.015em',
    },
    h4: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontWeight: 700,
      letterSpacing: '-0.015em',
    },
    h5: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontWeight: 700,
      letterSpacing: '-0.01em',
    },
    h6: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontWeight: 700,
      letterSpacing: '-0.01em',
    },
    button: {
      fontFamily: '"Instrument Sans", sans-serif',
      fontWeight: 600,
      textTransform: 'none',
    },
  },
  shape: {
    borderRadius: 12,
  },
  overrides: {
    MuiCssBaseline: {
      '@global': {
        body: {
          backgroundColor: STUDIO_TOKENS.background,
          color: STUDIO_TOKENS.onSurface,
          fontFamily: '"Instrument Sans", sans-serif',
        },
        '::selection': {
          backgroundColor: STUDIO_TOKENS.primary,
          color: STUDIO_TOKENS.onPrimary,
        },
      },
    },
    MuiPaper: {
      root: {
        backgroundColor: STUDIO_TOKENS.surfaceContainer,
        color: STUDIO_TOKENS.onSurface,
        backgroundImage: 'none',
      },
      outlined: {
        borderColor: STUDIO_TOKENS.outline,
      },
    },
    MuiCard: {
      root: {
        backgroundColor: STUDIO_TOKENS.surfaceContainer,
        border: `1px solid ${STUDIO_TOKENS.outline}`,
        borderRadius: 12,
        boxShadow: 'none',
      },
    },
    MuiAppBar: {
      root: {
        backgroundColor: `${STUDIO_TOKENS.surface} !important`,
        color: `${STUDIO_TOKENS.onSurface} !important`,
        borderBottom: `1px solid ${STUDIO_TOKENS.outline}`,
        boxShadow: 'none !important',
      },
      colorSecondary: {
        backgroundColor: `${STUDIO_TOKENS.surface} !important`,
        color: `${STUDIO_TOKENS.onSurface} !important`,
      },
    },
    MuiDrawer: {
      paper: {
        backgroundColor: STUDIO_TOKENS.surface,
        borderRight: `1px solid ${STUDIO_TOKENS.outline}`,
      },
    },
    MuiDivider: {
      root: {
        backgroundColor: STUDIO_TOKENS.outline,
      },
    },
    MuiButton: {
      root: {
        borderRadius: 9999,
        fontWeight: 600,
        textTransform: 'none',
        transition: 'background-color 120ms ease-out, transform 120ms ease-out',
      },
      containedPrimary: {
        backgroundColor: STUDIO_TOKENS.primary,
        color: STUDIO_TOKENS.onPrimary,
        boxShadow: '0 8px 24px rgba(255, 102, 0, 0.25)',
        '&:hover': {
          backgroundColor: STUDIO_TOKENS.primaryHover,
          boxShadow: '0 8px 24px rgba(255, 102, 0, 0.35)',
        },
      },
      outlined: {
        borderColor: STUDIO_TOKENS.outline,
        color: STUDIO_TOKENS.onSurface,
        backgroundColor: STUDIO_TOKENS.surfaceContainer,
        '&:hover': {
          backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
          borderColor: STUDIO_TOKENS.outlineVariant,
        },
      },
      textPrimary: {
        color: STUDIO_TOKENS.primary,
        '&:hover': {
          backgroundColor: 'rgba(255, 102, 0, 0.1)',
        },
      },
    },
    MuiIconButton: {
      root: {
        color: STUDIO_TOKENS.onSurfaceVariant,
        transition: 'color 120ms ease-out, background-color 120ms ease-out',
        '&:hover': {
          color: STUDIO_TOKENS.onSurface,
          backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
        },
      },
    },
    MuiChip: {
      root: {
        borderRadius: 9999,
        backgroundColor: STUDIO_TOKENS.surfaceContainer,
        border: `1px solid ${STUDIO_TOKENS.outline}`,
        color: STUDIO_TOKENS.onSurface,
        fontWeight: 600,
      },
      colorPrimary: {
        backgroundColor: STUDIO_TOKENS.primary,
        color: STUDIO_TOKENS.onPrimary,
        borderColor: STUDIO_TOKENS.primary,
      },
    },
    MuiOutlinedInput: {
      root: {
        backgroundColor: STUDIO_TOKENS.surface,
        borderRadius: 8,
        colorScheme: 'dark',
        '& $notchedOutline': {
          borderColor: STUDIO_TOKENS.outline,
        },
        '&:hover $notchedOutline': {
          borderColor: STUDIO_TOKENS.outlineVariant,
        },
        '&$focused $notchedOutline': {
          borderColor: STUDIO_TOKENS.primary,
        },
      },
      input: {
        colorScheme: 'dark',
        '&:-webkit-autofill, &:-webkit-autofill:hover, &:-webkit-autofill:focus, &:-webkit-autofill:active': {
          '-webkit-box-shadow': `0 0 0 1000px ${STUDIO_TOKENS.surface} inset !important`,
          boxShadow: `0 0 0 1000px ${STUDIO_TOKENS.surface} inset !important`,
          '-webkit-text-fill-color': `${STUDIO_TOKENS.onSurface} !important`,
          caretColor: STUDIO_TOKENS.onSurface,
          transition: 'background-color 999999s ease-in-out 0s',
        },
      },
    },
    MuiCheckbox: {
      root: {
        color: STUDIO_TOKENS.onSurfaceVariant,
        '&$checked': {
          color: STUDIO_TOKENS.primary,
        },
      },
    },
    MuiTableHead: {
      root: {
        '& .MuiTableCell-head': {
          color: STUDIO_TOKENS.onSurfaceVariant,
          fontWeight: 600,
          fontSize: '0.75rem',
          borderBottom: `1px solid ${STUDIO_TOKENS.outline}`,
          backgroundColor: 'transparent',
        },
      },
    },
    MuiTableRow: {
      root: {
        transition: 'background-color 120ms ease-out',
        '&:hover': {
          backgroundColor: `${STUDIO_TOKENS.surfaceContainerHigh} !important`,
        },
      },
    },
    MuiTableCell: {
      root: {
        borderBottom: '1px solid rgba(42, 42, 42, 0.45)',
        color: STUDIO_TOKENS.onSurface,
      },
    },
    MuiMenu: {
      paper: {
        backgroundColor: STUDIO_TOKENS.surfaceContainer,
        border: `1px solid ${STUDIO_TOKENS.outline}`,
        borderRadius: 12,
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.75)',
      },
    },
    MuiMenuItem: {
      root: {
        borderRadius: 8,
        margin: '2px 6px',
        '&:hover': {
          backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
        },
      },
    },
    MuiSnackbarContent: {
      root: {
        backgroundColor: STUDIO_TOKENS.surfaceContainer,
        color: STUDIO_TOKENS.onSurface,
        border: `1px solid ${STUDIO_TOKENS.outline}`,
        borderRadius: 12,
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.75)',
        fontFamily: '"Instrument Sans", sans-serif',
      },
    },
    RaNotification: {
      error: {
        backgroundColor: '#2B1111',
        color: '#FECACA',
        border: `1px solid ${STUDIO_TOKENS.error}`,
      },
      warning: {
        backgroundColor: '#2B1D0A',
        color: '#FDE68A',
        border: `1px solid ${STUDIO_TOKENS.warning}`,
      },
    },
    RaLayout: {
      root: {
        backgroundColor: STUDIO_TOKENS.background,
      },
      content: {
        backgroundColor: STUDIO_TOKENS.background,
        padding: '24px !important',
      },
    },
    RaSidebar: {
      root: {
        backgroundColor: STUDIO_TOKENS.surface,
        borderRight: `1px solid ${STUDIO_TOKENS.outline}`,
      },
      drawerPaper: {
        backgroundColor: STUDIO_TOKENS.surface,
        borderRight: `1px solid ${STUDIO_TOKENS.outline}`,
      },
    },
    RaMenuItemLink: {
      root: {
        color: STUDIO_TOKENS.onSurfaceVariant,
        borderRadius: 8,
        margin: '2px 8px',
        padding: '8px 14px',
        fontWeight: 600,
        fontSize: '0.875rem',
        transition: 'color 120ms ease-out, background-color 120ms ease-out',
        '&:hover': {
          color: STUDIO_TOKENS.onSurface,
          backgroundColor: 'rgba(26, 26, 26, 0.7)',
        },
      },
      active: {
        color: `${STUDIO_TOKENS.primary} !important`,
        backgroundColor: `${STUDIO_TOKENS.surfaceContainer} !important`,
        '& .MuiListItemIcon-root': {
          color: `${STUDIO_TOKENS.primary} !important`,
        },
      },
    },
    RaListToolbar: {
      toolbar: {
        backgroundColor: 'transparent',
        paddingLeft: 0,
        paddingRight: 0,
      },
    },
    RaBulkActionsToolbar: {
      toolbar: {
        backgroundColor: 'rgba(255, 102, 0, 0.16)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderBottom: '1px solid rgba(255, 102, 0, 0.35)',
        color: '#FFFFFF',
      },
      collapsed: {
        display: 'none',
      },
    },
    RaPaginationActions: {
      currentPageButton: {
        backgroundColor: STUDIO_TOKENS.primary,
        color: STUDIO_TOKENS.onPrimary,
      },
    },
    NDAlbumGridView: {
      root: {
        margin: '8px 0 !important',
        gap: '16px !important',
      },
      albumContainer: {
        backgroundColor: STUDIO_TOKENS.surfaceContainer,
        borderRadius: 12,
        padding: 16,
        border: `1px solid transparent`,
        transition: 'background-color 200ms cubic-bezier(0.2, 0, 0, 1), border-color 200ms cubic-bezier(0.2, 0, 0, 1)',
        '&:hover': {
          backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
          borderColor: STUDIO_TOKENS.outline,
        },
      },
      albumName: {
        fontFamily: '"Instrument Sans", sans-serif',
        fontWeight: 600,
        fontSize: '0.875rem',
        color: STUDIO_TOKENS.onSurface,
      },
      albumSubtitle: {
        color: STUDIO_TOKENS.onSurfaceVariant,
        fontSize: '0.75rem',
      },
      albumPlayButton: {
        backgroundColor: STUDIO_TOKENS.primary,
        color: STUDIO_TOKENS.onPrimary,
        boxShadow: '0 8px 24px rgba(255, 102, 0, 0.3)',
        '&:hover': {
          backgroundColor: STUDIO_TOKENS.primaryHover,
        },
      },
    },
    NDAlbumDetails: {
      root: {
        background: 'linear-gradient(180deg, #242424 0%, #0A0A0A 100%)',
        border: 'none',
        borderRadius: 12,
        marginBottom: 16,
      },
      cover: {
        borderRadius: 12,
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.65)',
      },
    },
    NDDesktopArtistDetails: {
      artistDetail: {
        background: 'linear-gradient(180deg, #242424 0%, #121212 100%)',
        border: `1px solid ${STUDIO_TOKENS.outline}`,
        borderRadius: 12,
      },
      cover: {
        borderRadius: 9999,
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.65)',
      },
    },
    NDMobileArtistDetails: {
      bgContainer: {
        background: 'linear-gradient(180deg, rgba(36, 36, 36, 0.85), #0A0A0A) !important',
      },
    },
    MuiRating: {
      root: {
        color: '#FACC15',
      },
      iconFilled: {
        color: '#FACC15',
        filter: 'drop-shadow(0 0 6px rgba(250, 204, 21, 0.35))',
      },
      iconHover: {
        color: '#FDE047',
      },
      iconEmpty: {
        color: 'rgba(163, 163, 163, 0.38)',
      },
    },
  },
  player: {
    theme: 'dark',
    stylesheet,
  },
}
