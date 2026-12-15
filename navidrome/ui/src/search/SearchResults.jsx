import React, { useEffect, useState, useCallback, useRef } from 'react'
import { Link, useHistory, useLocation } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  useDataProvider,
  useNotify,
  Title as RaTitle,
} from 'react-admin'
import {
  makeStyles,
  Button,
  CircularProgress,
  Dialog,
  IconButton,
  useMediaQuery,
} from '@material-ui/core'
import PlayArrowIcon from '@material-ui/icons/PlayArrow'
import SearchIcon from '@material-ui/icons/Search'
import OndemandVideoIcon from '@material-ui/icons/OndemandVideo'
import PlaylistAddIcon from '@material-ui/icons/PlaylistAdd'
import EditOutlinedIcon from '@material-ui/icons/EditOutlined'
import CheckCircleIcon from '@material-ui/icons/CheckCircle'
import AccessTimeIcon from '@material-ui/icons/AccessTime'
import MoreVertIcon from '@material-ui/icons/MoreVert'
import CloseIcon from '@material-ui/icons/Close'
import RefreshIcon from '@material-ui/icons/Refresh'
import CloudDownloadOutlinedIcon from '@material-ui/icons/CloudDownloadOutlined'
import { Tooltip } from '@material-ui/core'
import { RiPlayList2Fill, RiPlayListAddFill } from 'react-icons/ri'
import SaveLibraryDialog, { ytm3Request } from '../ysearch/SaveLibraryDialog'
import AlbumDownloadDialog from '../ysearch/AlbumDownloadDialog'
import { findLocalSongMatch } from '../ysearch/localMatch'
import subsonic from '../subsonic'
import {
  addTracks,
  openAddToPlaylist,
  playNext,
  playTracks,
  setTrack,
} from '../actions'
import { SongContextMenu } from '../common'
import { formatDuration } from '../utils'
import { isRemoteModeSelector } from '../connect/connectReducer'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const useStyles = makeStyles((theme) => ({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: 24,
    paddingBottom: 32,
    [theme.breakpoints.down('xs')]: {
      gap: 14,
      paddingBottom: 152,
    },
  },
  rootWithPlayer: {
    [theme.breakpoints.down('xs')]: {
      paddingBottom: 220,
    },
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
  pageHeading: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 32,
    fontWeight: 700,
    lineHeight: '40px',
    letterSpacing: '-0.6px',
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    [theme.breakpoints.down('xs')]: {
      fontSize: 22,
      lineHeight: '28px',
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
    [theme.breakpoints.down('xs')]: {
      display: 'none',
    },
  },
  countBadge: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 12,
    fontWeight: 500,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    color: STUDIO_TOKENS.onSurfaceVariant,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '3px 10px',
    borderRadius: 9999,
  },
  subtitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: 0,
    [theme.breakpoints.down('xs')]: {
      display: 'none',
    },
  },
  searchForm: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    maxWidth: 720,
    [theme.breakpoints.down('xs')]: {
      position: 'fixed',
      left: 0,
      right: 0,
      bottom: 'calc(60px + env(safe-area-inset-bottom, 0px))',
      zIndex: 74,
      maxWidth: 'none',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: '10px 12px',
      backgroundColor: 'rgba(18, 18, 18, 0.96)',
      backdropFilter: 'blur(14px)',
      borderTop: `1px solid ${STUDIO_TOKENS.outline}`,
      boxShadow: '0 -8px 24px rgba(0, 0, 0, 0.45)',
    },
  },
  searchFormWithPlayer: {
    [theme.breakpoints.down('xs')]: {
      bottom: 'calc(128px + env(safe-area-inset-bottom, 0px))',
      padding: '10px 12px',
    },
  },
  inputWrap: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  inputIcon: {
    position: 'absolute',
    left: 16,
    color: STUDIO_TOKENS.onSurfaceVariant,
    pointerEvents: 'none',
    fontSize: 20,
    [theme.breakpoints.down('xs')]: {
      left: 14,
      fontSize: 18,
    },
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
    [theme.breakpoints.down('xs')]: {
      padding: '10px 14px 10px 38px',
      fontSize: 16,
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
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
    flexShrink: 0,
    boxShadow: '0 8px 24px rgba(255, 102, 0, 0.25)',
    transition: 'background-color 120ms ease-out, transform 120ms ease-out',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.primaryHover,
    },
    '&:active': {
      transform: 'scale(0.97)',
    },
    [theme.breakpoints.down('xs')]: {
      padding: '10px 16px',
      fontSize: 13,
      boxShadow: 'none',
    },
  },
  splitRow: {
    display: 'grid',
    gridTemplateColumns: '5fr 7fr',
    gap: 24,
    [theme.breakpoints.down('sm')]: {
      gridTemplateColumns: '1fr',
    },
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  sectionHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  heading: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 22,
    fontWeight: 700,
    lineHeight: '30px',
    letterSpacing: '-0.3px',
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
  },
  topResultCard: {
    position: 'relative',
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    padding: 24,
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
    textDecoration: 'none',
    transition: 'background-color 200ms cubic-bezier(0.2, 0, 0, 1)',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
    },
    '&:hover $floatingPlay': {
      opacity: 1,
      transform: 'translateY(0)',
    },
  },
  topAvatar: {
    width: 96,
    height: 96,
    borderRadius: 9999,
    objectFit: 'cover',
    boxShadow: '0 10px 28px rgba(0,0,0,0.5)',
  },
  topTitle: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 28,
    fontWeight: 700,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    [theme.breakpoints.down('xs')]: {
      fontSize: 22,
    },
  },
  badgeRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  typePill: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurface,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    borderRadius: 9999,
    padding: '2px 10px',
  },
  floatingPlay: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 48,
    height: 48,
    borderRadius: 9999,
    border: 'none',
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    opacity: 0,
    transform: 'translateY(8px)',
    boxShadow: '0 8px 24px rgba(255, 102, 0, 0.3)',
    transition:
      'opacity 200ms cubic-bezier(0.2, 0, 0, 1), transform 200ms cubic-bezier(0.2, 0, 0, 1)',
    '@media (hover: none)': {
      opacity: 1,
      transform: 'translateY(0)',
    },
    [theme.breakpoints.down('sm')]: {
      opacity: 1,
      transform: 'translateY(0)',
      bottom: 16,
      right: 16,
      width: 42,
      height: 42,
    },
  },
  songList: {
    display: 'flex',
    flexDirection: 'column',
  },
  songRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '8px 12px',
    borderRadius: 8,
    borderBottom: '1px solid rgba(42, 42, 42, 0.4)',
    cursor: 'pointer',
    transition: 'background-color 120ms ease-out',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
    },
  },
  songThumb: {
    width: 40,
    height: 40,
    borderRadius: 4,
    objectFit: 'cover',
    flexShrink: 0,
  },
  songInfo: {
    flex: 1,
    minWidth: 0,
  },
  songTitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  songTitlePlaying: {
    color: STUDIO_TOKENS.primary,
  },
  songArtist: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  duration: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 12,
    fontVariantNumeric: 'tabular-nums',
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    gap: 16,
    [theme.breakpoints.down('sm')]: {
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      gap: 12,
    },
  },
  card: {
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    padding: 16,
    textDecoration: 'none',
    display: 'flex',
    flexDirection: 'column',
    transition: 'background-color 200ms cubic-bezier(0.2, 0, 0, 1)',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
    },
    '&:hover $cardPlay': {
      opacity: 1,
      transform: 'translateY(0)',
    },
    [theme.breakpoints.down('xs')]: {
      padding: 12,
    },
  },
  coverBox: {
    position: 'relative',
    marginBottom: 12,
    aspectRatio: '1',
    width: '100%',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: STUDIO_TOKENS.surface,
  },
  coverImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
  },
  cardPlay: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 44,
    height: 44,
    borderRadius: 9999,
    border: 'none',
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    opacity: 0,
    transform: 'translateY(8px)',
    boxShadow: '0 8px 24px rgba(255, 102, 0, 0.3)',
    transition:
      'opacity 200ms cubic-bezier(0.2, 0, 0, 1), transform 200ms cubic-bezier(0.2, 0, 0, 1)',
    '@media (hover: none)': {
      opacity: 1,
      transform: 'translateY(0)',
    },
    [theme.breakpoints.down('sm')]: {
      opacity: 1,
      transform: 'translateY(0)',
      width: 36,
      height: 36,
    },
  },
  tableWrap: {
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    overflow: 'hidden',
    [theme.breakpoints.down('xs')]: {
      borderRadius: 0,
      backgroundColor: 'transparent',
      border: 'none',
      overflow: 'visible',
      marginLeft: -14,
      marginRight: -14,
    },
  },
  tableHeader: {
    display: 'grid',
    gridTemplateColumns: '48px minmax(0, 1fr) 90px 140px 330px',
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
      gridTemplateColumns: 'minmax(0, 1fr) 120px 280px',
    },
    [theme.breakpoints.down('xs')]: {
      display: 'none',
    },
  },
  row: {
    display: 'grid',
    gridTemplateColumns: '48px minmax(0, 1fr) 90px 140px 330px',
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
      gridTemplateColumns: 'minmax(0, 1fr) 120px 280px',
    },
    [theme.breakpoints.down('xs')]: {
      gridTemplateColumns: 'minmax(0, 1fr)',
      padding: '10px 14px',
      gap: 0,
      borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
      cursor: 'pointer',
      WebkitTapHighlightColor: 'transparent',
      '&:hover': {
        backgroundColor: 'transparent',
      },
      '&:active': {
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
      },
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
    [theme.breakpoints.down('xs')]: {
      alignItems: 'center',
      gap: 12,
    },
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 6,
    objectFit: 'cover',
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    flexShrink: 0,
    [theme.breakpoints.down('xs')]: {
      width: 56,
      height: 56,
      borderRadius: 8,
    },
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
    [theme.breakpoints.down('xs')]: {
      whiteSpace: 'normal',
      overflow: 'visible',
      textOverflow: 'unset',
      wordBreak: 'break-word',
      fontSize: 14,
      lineHeight: '19px',
    },
  },
  trackArtist: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: '2px 0 0',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    [theme.breakpoints.down('xs')]: {
      display: 'none',
    },
  },
  mobileMetaRow: {
    display: 'none',
    [theme.breakpoints.down('xs')]: {
      display: 'flex',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 4,
      fontFamily: '"Instrument Sans", sans-serif',
      fontSize: 12,
      lineHeight: '16px',
      color: STUDIO_TOKENS.onSurfaceVariant,
    },
  },
  mobileChannelName: {
    color: STUDIO_TOKENS.onSurfaceVariant,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    maxWidth: '58vw',
  },
  mobileDot: {
    color: 'rgba(163, 163, 163, 0.5)',
  },
  mobileInlineLocal: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 3,
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    fontWeight: 600,
    color: STUDIO_TOKENS.success,
  },
  mobileInlineQueued: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 3,
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    fontWeight: 600,
    color: STUDIO_TOKENS.primary,
  },
  mobileMoreIcon: {
    display: 'none',
    [theme.breakpoints.down('xs')]: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: STUDIO_TOKENS.onSurfaceVariant,
      flexShrink: 0,
      width: 28,
      height: 28,
    },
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
      display: 'none',
    },
  },
  actionDialogPaper: {
    borderRadius: 16,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    color: STUDIO_TOKENS.onSurface,
    width: '92vw',
    maxWidth: 400,
    margin: 16,
    padding: 20,
    boxShadow: '0 24px 60px rgba(0, 0, 0, 0.85)',
  },
  modalHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 16,
  },
  modalThumb: {
    width: 60,
    height: 60,
    borderRadius: 8,
    objectFit: 'cover',
    flexShrink: 0,
    backgroundColor: STUDIO_TOKENS.surface,
  },
  modalMeta: {
    minWidth: 0,
    flex: 1,
  },
  modalTitle: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 16,
    fontWeight: 700,
    lineHeight: '22px',
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    wordBreak: 'break-word',
  },
  modalArtist: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: '4px 0 6px',
  },
  modalActions: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  modalPrimaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    borderRadius: 9999,
    border: 'none',
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    padding: '12px 18px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    '&:disabled': {
      backgroundColor: STUDIO_TOKENS.primaryMuted,
      color: STUDIO_TOKENS.primary,
      cursor: 'default',
    },
  },
  modalSecondaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    borderRadius: 9999,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surface,
    color: STUDIO_TOKENS.onSurface,
    padding: '11px 18px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  modalCloseBtn: {
    width: '100%',
    borderRadius: 9999,
    border: 'none',
    backgroundColor: 'transparent',
    color: STUDIO_TOKENS.onSurfaceVariant,
    padding: '8px 14px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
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
  localActionIconBtn: {
    border: '1px solid rgba(255, 255, 255, 0.12)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    color: STUDIO_TOKENS.onSurface,
    width: 32,
    height: 32,
    '&:hover': {
      color: STUDIO_TOKENS.primary,
      borderColor: 'rgba(255, 102, 0, 0.55)',
      backgroundColor: 'rgba(255, 102, 0, 0.12)',
    },
  },
  armedActionIconBtn: {
    border: `1px solid ${STUDIO_TOKENS.primary}`,
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    color: STUDIO_TOKENS.primary,
    width: 32,
    height: 32,
    '&:hover': {
      backgroundColor: 'rgba(255, 102, 0, 0.28)',
    },
  },
  armedPillBtn: {
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    border: `1px solid ${STUDIO_TOKENS.primary}`,
    color: STUDIO_TOKENS.primary,
    '&:hover': {
      backgroundColor: 'rgba(255, 102, 0, 0.25)',
    },
  },
  pendingMarkBadge: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 10,
    fontWeight: 600,
    color: STUDIO_TOKENS.primary,
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    border: '1px solid rgba(255, 102, 0, 0.45)',
    borderRadius: 9999,
    padding: '2px 7px',
    whiteSpace: 'nowrap',
  },
  modalSectionLabel: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: STUDIO_TOKENS.onSurfaceVariant,
    marginTop: 6,
    marginBottom: 2,
  },
  playlistPickerList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    maxHeight: 220,
    overflowY: 'auto',
    marginBottom: 12,
  },
  playlistPickerItem: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    textAlign: 'left',
    padding: '10px 12px',
    borderRadius: 10,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surface,
    color: STUDIO_TOKENS.onSurface,
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    '&:hover': {
      borderColor: STUDIO_TOKENS.primary,
      backgroundColor: 'rgba(255, 102, 0, 0.1)',
    },
  },
  playlistCreateRow: {
    display: 'flex',
    gap: 8,
    alignItems: 'center',
    marginBottom: 10,
  },
  playlistInput: {
    flex: 1,
    minWidth: 0,
    borderRadius: 9999,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surface,
    color: STUDIO_TOKENS.onSurface,
    padding: '9px 14px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    outline: 'none',
    '&:focus': {
      borderColor: STUDIO_TOKENS.primary,
    },
  },
  modalQueueRow: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 8,
    width: '100%',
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

const SearchResults = () => {
  const classes = useStyles()
  const history = useHistory()
  const location = useLocation()
  const dataProvider = useDataProvider()
  const dispatch = useDispatch()
  const notify = useNotify()
  const currentTrackId = useSelector(
    (state) => state.player?.current?.trackId,
  )
  const queueLength = useSelector((state) => state.player?.queue?.length || 0)
  const isRemoteMode = useSelector((state) =>
    isRemoteModeSelector(state.connect),
  )
  const hasBottomPlayer = queueLength > 0 || isRemoteMode
  const isMobileXs = useMediaQuery((theme) => theme.breakpoints.down('xs'))

  const urlQuery = new URLSearchParams(location.search).get('q') || ''
  const [inputValue, setInputValue] = useState(urlQuery)

  // Local library state
  const [songs, setSongs] = useState([])
  const [albums, setAlbums] = useState([])
  const [artists, setArtists] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [localSongs, setLocalSongs] = useState([])

  // YouTube search & queue state
  const [ytItems, setYtItems] = useState([])
  const [ytAlbums, setYtAlbums] = useState([])
  const [ytAlbumsLoading, setYtAlbumsLoading] = useState(false)
  const [selectedYtAlbum, setSelectedYtAlbum] = useState(null)
  const [nextPage, setNextPage] = useState(null)
  const [ytLoading, setYtLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [ytError, setYtError] = useState('')
  const [queueState, setQueueState] = useState({ jobs: [], active_count: 0 })
  const [saveTarget, setSaveTarget] = useState(null)
  const [mobileActionItem, setMobileActionItem] = useState(null)
  const [searchTrigger, setSearchTrigger] = useState(0)
  const [localRefreshTick, setLocalRefreshTick] = useState(0)
  const [pendingActions, setPendingActions] = useState(() => {
    try {
      const raw = sessionStorage.getItem('nd_search_pending_actions')
      return raw ? JSON.parse(raw) : {}
    } catch {
      return {}
    }
  })
  const [pendingPlaylistPickerItem, setPendingPlaylistPickerItem] =
    useState(null)
  const [writablePlaylists, setWritablePlaylists] = useState([])
  const [newPlaylistName, setNewPlaylistName] = useState('')
  const pendingActionsRef = useRef(pendingActions)
  pendingActionsRef.current = pendingActions
  const executingPendingRef = useRef(new Set())
  const doneIdsRef = useRef(new Set())
  const immediateYtRef = useRef(false)

  useEffect(() => {
    try {
      sessionStorage.setItem(
        'nd_search_pending_actions',
        JSON.stringify(pendingActions),
      )
    } catch {
      // Ignore storage errors
    }
  }, [pendingActions])

  const resolveLocalSong = useCallback(
    (ytItem, queueJob) => {
      const pool = songs.length > 0 ? [...songs, ...localSongs] : localSongs
      const direct = findLocalSongMatch(ytItem, pool)
      if (direct) return direct
      if (queueJob && (queueJob.title || queueJob.artist)) {
        return findLocalSongMatch(
          {
            title: queueJob.title || ytItem?.title,
            channelTitle: queueJob.artist || ytItem?.channelTitle,
          },
          pool,
        )
      }
      return null
    },
    [songs, localSongs],
  )

  const loadLocalSongs = useCallback(async () => {
    try {
      const res = await dataProvider.getList('song', {
        pagination: { page: 1, perPage: 1000 },
        sort: { field: 'updatedAt', order: 'DESC' },
        filter: {},
      })
      setLocalSongs(res.data || [])
    } catch {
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
        const refreshAll = () => {
          loadLocalSongs()
          setLocalRefreshTick((n) => n + 1)
        }
        setTimeout(refreshAll, 1200)
        setTimeout(refreshAll, 3500)
        setTimeout(refreshAll, 7000)
      }
    }
    window.addEventListener('ysearch-queue-updated', onQueueUpdated)
    return () =>
      window.removeEventListener('ysearch-queue-updated', onQueueUpdated)
  }, [loadLocalSongs])

  // Local library query search
  useEffect(() => {
    let active = true
    const runLocalSearch = async () => {
      const trimmed = urlQuery.trim()
      if (!trimmed) {
        setSongs([])
        setAlbums([])
        setArtists([])
        setPlaylists([])
        return
      }
      try {
        const [sRes, alRes, arRes, plRes] = await Promise.all([
          dataProvider.getList('song', {
            pagination: { page: 1, perPage: 8 },
            sort: { field: 'playCount', order: 'DESC' },
            filter: { title: trimmed },
          }),
          dataProvider.getList('album', {
            pagination: { page: 1, perPage: 8 },
            sort: { field: 'play_count', order: 'DESC' },
            filter: { name: trimmed },
          }),
          dataProvider.getList('artist', {
            pagination: { page: 1, perPage: 8 },
            sort: { field: 'playCount', order: 'DESC' },
            filter: { name: trimmed },
          }),
          dataProvider.getList('playlist', {
            pagination: { page: 1, perPage: 8 },
            sort: { field: 'name', order: 'ASC' },
            filter: { q: trimmed },
          }),
        ])
        if (!active) return
        setSongs(sRes.data || [])
        setAlbums(alRes.data || [])
        setArtists(arRes.data || [])
        setPlaylists(plRes.data || [])
      } catch {
        // Ignore search error
      }
    }
    runLocalSearch()
    return () => {
      active = false
    }
  }, [urlQuery, dataProvider, localRefreshTick])

  // YouTube search synced to ?q= with debounce while typing in AppBar
  useEffect(() => {
    setInputValue(urlQuery)
    const trimmed = urlQuery.trim()
    if (!trimmed) {
      setYtItems([])
      setYtAlbums([])
      setNextPage(null)
      setYtError('')
      setYtLoading(false)
      setYtAlbumsLoading(false)
      return undefined
    }

    const controller = new AbortController()
    const delayMs = immediateYtRef.current ? 0 : 380
    immediateYtRef.current = false

    const timer = setTimeout(async () => {
      setYtLoading(true)
      setYtAlbumsLoading(true)
      setYtError('')
      try {
        const albumSearchPromise = fetch(
          `/ytm3-api/album/search?q=${encodeURIComponent(trimmed)}&limit=12`,
          { signal: controller.signal },
        )
          .then(async (r) => {
            const ct = r.headers.get('content-type') || ''
            if (!r.ok || !ct.includes('application/json')) return { albums: [] }
            return r.json()
          })
          .then((d) => {
            if (!controller.signal.aborted) {
              setYtAlbums(d.albums || [])
            }
          })
          .catch(() => {
            if (!controller.signal.aborted) setYtAlbums([])
          })
          .finally(() => {
            if (!controller.signal.aborted) setYtAlbumsLoading(false)
          })

        const resp = await fetch(
          `/ysearch-api/search?q=${encodeURIComponent(trimmed)}&type=video&limit=20`,
          { signal: controller.signal },
        )
        const contentType = resp.headers.get('content-type') || ''
        if (!contentType.includes('application/json')) {
          throw new Error(
            'Endpoint /ysearch-api/ belum aktif di Apache. Silakan Reload Apache lalu coba lagi.',
          )
        }
        const data = await resp.json()
        if (!resp.ok) {
          throw new Error(data.error || 'Failed to search YouTube')
        }
        setYtItems((data.items || []).filter((i) => i.type === 'video'))
        setNextPage(data.nextPage || null)
        await albumSearchPromise
      } catch (err) {
        if (err?.name === 'AbortError') return
        setYtError(err?.message || 'Unable to reach ysearch service')
        setYtItems([])
        setNextPage(null)
      } finally {
        if (!controller.signal.aborted) {
          setYtLoading(false)
        }
      }
    }, delayMs)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [urlQuery, searchTrigger])

  const handleSubmit = (e) => {
    e.preventDefault()
    const trimmed = inputValue.trim()
    immediateYtRef.current = true
    if (trimmed === urlQuery.trim() && trimmed) {
      setSearchTrigger((n) => n + 1)
      return
    }
    history.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search')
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
      setYtItems((prev) => [...prev, ...nextVideos])
      setNextPage(data.nextPage || null)
    } catch (err) {
      setYtError(err?.message || 'Failed to load more results')
    } finally {
      setLoadingMore(false)
    }
  }

  const handleQuickQueue = useCallback(
    async (item, silent = false) => {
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
        if (!silent) {
          notify(
            res.already_queued
              ? `"${item.title}" is already in queue`
              : `Added "${item.title}" to download queue`,
            'info',
          )
        }
        window.dispatchEvent(new Event('ysearch-queue-refresh'))
        return true
      } catch (err) {
        notify(err?.message || 'Failed to add to queue', 'warning')
        return false
      }
    },
    [notify],
  )

  const handlePlayNow = useCallback(
    (song) => {
      if (!song?.id) return
      dispatch(setTrack(song))
    },
    [dispatch],
  )

  const handlePlayNextLocal = useCallback(
    (song) => {
      if (!song?.id) return
      dispatch(playNext({ [song.id]: song }, [song.id]))
      notify(`Playing next: ${song.title}`, { type: 'info' })
    },
    [dispatch, notify],
  )

  const handlePlayLaterLocal = useCallback(
    (song) => {
      if (!song?.id) return
      dispatch(addTracks({ [song.id]: song }, [song.id]))
      notify(`Added to queue: ${song.title}`, { type: 'info' })
    },
    [dispatch, notify],
  )

  const handleAddSongToPlaylist = useCallback(
    (song) => {
      if (!song?.id) return
      dispatch(openAddToPlaylist({ selectedIds: [song.id] }))
    },
    [dispatch],
  )

  const getPendingActionLabel = (actionType) => {
    if (actionType === 'play') return 'Play on Save'
    if (actionType === 'playNext') return 'Next on Save'
    if (actionType === 'playLater') return 'Later on Save'
    return ''
  }

  const armPendingPlayAction = useCallback(
    async (item, actionType, queueJob, isInLocal) => {
      const existing = pendingActionsRef.current[item.id]
      const togglingOff = existing?.playAction === actionType
      setPendingActions((prev) => {
        const cur = prev[item.id] || { item }
        const nextPlay = cur.playAction === actionType ? null : actionType
        if (!nextPlay && !cur.playlistTarget) {
          const copy = { ...prev }
          delete copy[item.id]
          return copy
        }
        return {
          ...prev,
          [item.id]: {
            ...cur,
            item,
            playAction: nextPlay,
          },
        }
      })

      if (togglingOff) {
        notify(`Cancelled "${getPendingActionLabel(actionType)}" for ${item.title}`, {
          type: 'info',
        })
        return
      }

      const jobActive =
        queueJob &&
        ['queued', 'retrying', 'enriching', 'downloading', 'tagging'].includes(
          queueJob.status,
        )
      if (!jobActive && !isInLocal) {
        const ok = await handleQuickQueue(item, true)
        if (!ok) return
      }

      const labelMap = {
        play: 'Will Play automatically after saved locally',
        playNext: 'Marked to Play Next after saved locally',
        playLater: 'Marked to Play Later after saved locally',
      }
      notify(`${labelMap[actionType]}: "${item.title}"`, { type: 'info' })
    },
    [handleQuickQueue, notify],
  )

  const openPendingPlaylistModal = useCallback(
    (item) => {
      setPendingPlaylistPickerItem(item)
      setNewPlaylistName('')
      dataProvider
        .getList('playlist', {
          pagination: { page: 1, perPage: 100 },
          sort: { field: 'name', order: 'ASC' },
          filter: { smart: false },
        })
        .then((res) => {
          setWritablePlaylists(res.data || [])
        })
        .catch(() => {})
    },
    [dataProvider],
  )

  const confirmPendingPlaylist = useCallback(
    async (playlistTarget) => {
      const item = pendingPlaylistPickerItem
      if (!item) return
      setPendingPlaylistPickerItem(null)
      setNewPlaylistName('')

      setPendingActions((prev) => ({
        ...prev,
        [item.id]: {
          ...(prev[item.id] || { item }),
          item,
          playlistTarget,
        },
      }))

      const existingJob = (queueState.jobs || []).find(
        (j) => j.video_id === item.id,
      )
      const jobActive =
        existingJob &&
        ['queued', 'retrying', 'enriching', 'downloading', 'tagging'].includes(
          existingJob.status,
        )
      if (!jobActive && existingJob?.status !== 'done') {
        await handleQuickQueue(item, true)
      }

      const targetName = playlistTarget.createName || playlistTarget.name
      notify(
        `Marked "${item.title}" → add to playlist "${targetName}" after saved`,
        { type: 'info' },
      )
    },
    [pendingPlaylistPickerItem, queueState.jobs, handleQuickQueue, notify],
  )

  // Poll queue + library while any unsaved item has a pending post-save action
  const pendingCount = Object.keys(pendingActions).length
  useEffect(() => {
    if (pendingCount === 0) return undefined
    const timer = setInterval(() => {
      ytm3Request('queue')
        .then((data) => setQueueState(data))
        .catch(() => {})
      loadLocalSongs()
      setLocalRefreshTick((n) => n + 1)
    }, 2000)
    return () => clearInterval(timer)
  }, [pendingCount, loadLocalSongs])

  // Execute armed Play / Play Next / Play Later / Add to Playlist once saved & indexed locally
  useEffect(() => {
    const entries = Object.entries(pendingActionsRef.current)
    if (entries.length === 0) return

    const jobsMap = new Map()
    ;(queueState.jobs || []).forEach((j) => {
      if (j.video_id) jobsMap.set(j.video_id, j)
    })

    entries.forEach(async ([videoId, entry]) => {
      if (executingPendingRef.current.has(videoId)) return
      const job = jobsMap.get(videoId)
      const matched = resolveLocalSong(entry.item, job)
      if (!matched?.id) return

      executingPendingRef.current.add(videoId)
      setPendingActions((prev) => {
        if (!prev[videoId]) return prev
        const copy = { ...prev }
        delete copy[videoId]
        return copy
      })

      if (entry.playAction === 'play') {
        dispatch(setTrack(matched))
        notify(`Playing saved track: ${matched.title}`, { type: 'info' })
      } else if (entry.playAction === 'playNext') {
        dispatch(playNext({ [matched.id]: matched }, [matched.id]))
        notify(`Playing next: ${matched.title}`, { type: 'info' })
      } else if (entry.playAction === 'playLater') {
        dispatch(addTracks({ [matched.id]: matched }, [matched.id]))
        notify(`Added to queue: ${matched.title}`, { type: 'info' })
      }

      if (entry.playlistTarget) {
        try {
          let targetPlaylistId = entry.playlistTarget.id
          let targetPlaylistName = entry.playlistTarget.name
          if (!targetPlaylistId && entry.playlistTarget.createName) {
            const created = await dataProvider.create('playlist', {
              data: { name: entry.playlistTarget.createName },
            })
            targetPlaylistId = created?.data?.id
            targetPlaylistName =
              created?.data?.name || entry.playlistTarget.createName
          }
          if (targetPlaylistId) {
            await dataProvider.create('playlistTrack', {
              data: { ids: [matched.id] },
              filter: { playlist_id: targetPlaylistId },
            })
            notify(
              `Added "${matched.title}" to playlist "${targetPlaylistName}"`,
              { type: 'info' },
            )
          }
        } catch {
          notify(`Failed to add "${matched.title}" to playlist`, {
            type: 'warning',
          })
        }
      }

      executingPendingRef.current.delete(videoId)
    })
  }, [
    localSongs,
    songs,
    queueState.jobs,
    pendingActions,
    resolveLocalSong,
    dispatch,
    dataProvider,
    notify,
  ])

  const playAlbum = useCallback(
    async (e, albumId) => {
      e.preventDefault()
      e.stopPropagation()
      const res = await dataProvider.getList('song', {
        pagination: { page: 1, perPage: -1 },
        sort: { field: 'album', order: 'ASC' },
        filter: { album_id: albumId },
      })
      if (res.data?.length) {
        const data = Object.fromEntries(res.data.map((s) => [s.id, s]))
        dispatch(
          playTracks(
            data,
            res.data.map((s) => s.id),
          ),
        )
      }
    },
    [dataProvider, dispatch],
  )

  const jobsByVideoId = new Map()
  ;(queueState.jobs || []).forEach((j) => {
    if (j.video_id) jobsByVideoId.set(j.video_id, j)
  })

  const topArtist = artists[0]
  const topAlbum = !topArtist ? albums[0] : null
  const hasLocalAny =
    songs.length > 0 ||
    albums.length > 0 ||
    artists.length > 0 ||
    playlists.length > 0
  const showYouTubeSection = Boolean(urlQuery.trim())

  return (
    <div
      className={`${classes.root} ${
        hasBottomPlayer ? classes.rootWithPlayer : ''
      }`}
    >
      <RaTitle title={urlQuery ? `Search: ${urlQuery}` : 'Search'} />

      <div className={classes.header}>
        <div className={classes.titleRow}>
          <h1 className={classes.pageHeading}>
            {isMobileXs ? 'Search' : 'Search & YouTube'}
          </h1>
          <span className={classes.badge}>/search</span>
          {ytItems.length > 0 && (
            <span className={classes.countBadge}>{ytItems.length} videos</span>
          )}
        </div>
        <p className={classes.subtitle}>
          Search your local music library and YouTube tracks, check local
          availability, and queue downloads with Cover Art &amp; ID3 tags.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className={`${classes.searchForm} ${
          hasBottomPlayer ? classes.searchFormWithPlayer : ''
        }`}
      >
        <div className={classes.inputWrap}>
          <SearchIcon className={classes.inputIcon} />
          <input
            type="search"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={
              isMobileXs
                ? 'Search YouTube or music...'
                : 'Search songs, albums, artists, or YouTube...'
            }
            aria-label="Search library and YouTube"
            className={classes.input}
          />
        </div>
        <button type="submit" className={classes.searchBtn}>
          Search
        </button>
      </form>

      {!urlQuery.trim() ? (
        <div className={classes.stateCard}>
          <OndemandVideoIcon
            style={{ fontSize: 40, color: STUDIO_TOKENS.primary }}
          />
          <span style={{ color: STUDIO_TOKENS.onSurface, fontWeight: 600 }}>
            Discover &amp; Queue Music from Library &amp; YouTube
          </span>
          <span>
            Search any artist, song, or album {isMobileXs ? 'below' : 'above'} to
            play from your library or add tracks from YouTube to the download
            queue.
          </span>
        </div>
      ) : (
        <>
          {hasLocalAny &&
            (topArtist || topAlbum || songs.length > 0) && (
              <section className={classes.splitRow}>
                {(topArtist || topAlbum) && (
                  <div className={classes.section}>
                    <h2 className={classes.heading}>Top Result</h2>
                    {topArtist ? (
                      <Link
                        to={`/artist/${topArtist.id}/show`}
                        className={classes.topResultCard}
                      >
                        <img
                          src={subsonic.getCoverArtUrl(topArtist, 200)}
                          alt={topArtist.name}
                          className={classes.topAvatar}
                        />
                        <div>
                          <h3 className={classes.topTitle}>{topArtist.name}</h3>
                          <div className={classes.badgeRow}>
                            <span className={classes.typePill}>Artist</span>
                            <span className={classes.songArtist}>
                              {topArtist.albumCount || 0} albums •{' '}
                              {topArtist.songCount || 0} songs
                            </span>
                          </div>
                        </div>
                      </Link>
                    ) : (
                      <Link
                        to={`/album/${topAlbum.id}/show`}
                        className={classes.topResultCard}
                      >
                        <img
                          src={subsonic.getCoverArtUrl(topAlbum, 200)}
                          alt={topAlbum.name}
                          className={classes.topAvatar}
                          style={{ borderRadius: 12 }}
                        />
                        <div>
                          <h3 className={classes.topTitle}>{topAlbum.name}</h3>
                          <div className={classes.badgeRow}>
                            <span className={classes.typePill}>Album</span>
                            <span className={classes.songArtist}>
                              {topAlbum.albumArtist}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Play ${topAlbum.name}`}
                          className={classes.floatingPlay}
                          onClick={(e) => playAlbum(e, topAlbum.id)}
                        >
                          <PlayArrowIcon />
                        </button>
                      </Link>
                    )}
                  </div>
                )}

                {songs.length > 0 && (
                  <div className={classes.section}>
                    <h2 className={classes.heading}>Library Songs</h2>
                    <div className={classes.songList}>
                      {songs.slice(0, 5).map((song) => {
                        const isPlaying = currentTrackId === song.id
                        return (
                          <div
                            key={song.id}
                            className={classes.songRow}
                            onClick={() => dispatch(setTrack(song))}
                          >
                            <img
                              src={subsonic.getCoverArtUrl(song, 100)}
                              alt={song.title}
                              className={classes.songThumb}
                            />
                            <div className={classes.songInfo}>
                              <p
                                className={`${classes.songTitle} ${
                                  isPlaying ? classes.songTitlePlaying : ''
                                }`}
                              >
                                {song.title}
                              </p>
                              <p className={classes.songArtist}>{song.artist}</p>
                            </div>
                            <span className={classes.duration}>
                              {formatDuration(song.duration)}
                            </span>
                            <div onClick={(e) => e.stopPropagation()}>
                              <SongContextMenu record={song} showLove={true} />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </section>
            )}

          {albums.length > 0 && (
            <section className={classes.section}>
              <h2 className={classes.heading}>Albums</h2>
              <div className={classes.grid}>
                {albums.map((album) => (
                  <Link
                    key={album.id}
                    to={`/album/${album.id}/show`}
                    className={classes.card}
                  >
                    <div className={classes.coverBox}>
                      <img
                        src={subsonic.getCoverArtUrl(album, 300)}
                        alt={album.name}
                        className={classes.coverImg}
                      />
                      <button
                        type="button"
                        aria-label={`Play ${album.name}`}
                        className={classes.cardPlay}
                        onClick={(e) => playAlbum(e, album.id)}
                      >
                        <PlayArrowIcon />
                      </button>
                    </div>
                    <h3 className={classes.songTitle}>{album.name}</h3>
                    <p className={classes.songArtist}>
                      {album.albumArtist}
                      {album.minYear ? ` • ${album.minYear}` : ''}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {artists.length > 0 && (
              <section className={classes.section}>
                <h2 className={classes.heading}>Artists</h2>
                <div className={classes.grid}>
                  {artists.map((artist) => (
                    <Link
                      key={artist.id}
                      to={`/artist/${artist.id}/show`}
                      className={classes.card}
                      style={{ alignItems: 'center', textAlign: 'center' }}
                    >
                      <div
                        className={classes.coverBox}
                        style={{ borderRadius: 9999 }}
                      >
                        <img
                          src={subsonic.getCoverArtUrl(artist, 300)}
                          alt={artist.name}
                          className={classes.coverImg}
                        />
                      </div>
                      <h3 className={classes.songTitle} style={{ width: '100%' }}>
                        {artist.name}
                      </h3>
                      <p className={classes.songArtist}>Artist</p>
                    </Link>
                  ))}
                </div>
              </section>
            )}

          {playlists.length > 0 && (
              <section className={classes.section}>
                <h2 className={classes.heading}>Playlists</h2>
                <div className={classes.grid}>
                  {playlists.map((pls) => (
                    <Link
                      key={pls.id}
                      to={`/playlist/${pls.id}/show`}
                      className={classes.card}
                    >
                      <div className={classes.coverBox}>
                        <img
                          src={subsonic.getCoverArtUrl(pls, 300)}
                          alt={pls.name}
                          className={classes.coverImg}
                        />
                      </div>
                      <h3 className={classes.songTitle}>{pls.name}</h3>
                      <p className={classes.songArtist}>
                        {pls.songCount || 0} songs
                      </p>
                    </Link>
                  ))}
                </div>
              </section>
            )}

          {showYouTubeSection && (ytAlbumsLoading || ytAlbums.length > 0) && (
            <section className={classes.section}>
              <div className={classes.sectionHeader}>
                <h2 className={classes.heading}>YouTube Albums</h2>
                {ytAlbums.length > 0 && (
                  <span className={classes.countBadge}>
                    {ytAlbums.length} albums • klik untuk lihat lagu &amp; sumber
                  </span>
                )}
              </div>
              {ytAlbumsLoading && ytAlbums.length === 0 ? (
                <div className={classes.stateCard}>
                  <CircularProgress
                    style={{ color: STUDIO_TOKENS.primary }}
                    size={26}
                  />
                  <span>Mencari album...</span>
                </div>
              ) : (
                <div className={classes.grid}>
                  {ytAlbums.map((alb) => (
                    <div
                      key={alb.browse_id}
                      role="button"
                      tabIndex={0}
                      className={classes.card}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedYtAlbum(alb)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setSelectedYtAlbum(alb)
                        }
                      }}
                    >
                      <div className={classes.coverBox}>
                        <img
                          src={alb.cover_url}
                          alt={alb.title}
                          className={classes.coverImg}
                        />
                        <button
                          type="button"
                          aria-label={`Lihat album ${alb.title}`}
                          className={classes.cardPlay}
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedYtAlbum(alb)
                          }}
                        >
                          <CloudDownloadOutlinedIcon fontSize="small" />
                        </button>
                      </div>
                      <h3 className={classes.songTitle}>{alb.title}</h3>
                      <p className={classes.songArtist}>
                        {alb.artist}
                        {alb.year ? ` • ${alb.year}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {showYouTubeSection && (
            <section className={classes.section}>
              <div
                className={`${classes.sectionHeader} ${
                  !hasLocalAny ? classes.hideXs : ''
                }`}
              >
                <h2 className={classes.heading}>YouTube Search</h2>
                {ytItems.length > 0 && (
                  <span className={classes.countBadge}>
                    {ytItems.length} videos
                  </span>
                )}
              </div>

              {ytLoading ? (
                <div className={classes.stateCard}>
                  <CircularProgress
                    style={{ color: STUDIO_TOKENS.primary }}
                    size={32}
                  />
                  <span>Searching YouTube...</span>
                </div>
              ) : ytError ? (
                <div className={classes.stateCard}>
                  <p className={classes.errorText}>{ytError}</p>
                </div>
              ) : ytItems.length === 0 ? (
                <div className={classes.stateCard}>
                  <span>
                    No YouTube videos found for &ldquo;{urlQuery}&rdquo;.
                  </span>
                </div>
              ) : (
                <>
                  <div
                    className={classes.tableWrap}
                    role="table"
                    aria-label="YouTube results"
                  >
                    <div className={classes.tableHeader} role="row">
                      <span
                        className={classes.hideSm}
                        style={{ textAlign: 'center' }}
                      >
                        #
                      </span>
                      <span>Title</span>
                      <span
                        className={classes.hideSm}
                        style={{ textAlign: 'right' }}
                      >
                        <AccessTimeIcon
                          style={{ fontSize: 16, verticalAlign: 'middle' }}
                        />
                      </span>
                      <span className={classes.hideXs}>Status</span>
                      <span className={classes.hideXs} style={{ textAlign: 'right' }}>
                        Action
                      </span>
                    </div>

                    {ytItems.map((item, idx) => {
                      const queueJob = jobsByVideoId.get(item.id)
                      const localMatch = resolveLocalSong(item, queueJob)
                      const pending = pendingActions[item.id]
                      const isJobActive =
                        queueJob &&
                        [
                          'queued',
                          'retrying',
                          'enriching',
                          'downloading',
                          'tagging',
                        ].includes(queueJob.status)
                      const isInLocal =
                        Boolean(localMatch) || queueJob?.status === 'done'
                      const statusLabel = isInLocal
                        ? 'In Local'
                        : isJobActive
                          ? queueJob.status === 'queued'
                            ? 'Queued'
                            : queueJob.status === 'retrying'
                              ? 'Retrying...'
                              : 'Processing'
                          : 'Not in Local'

                      return (
                        <div
                          key={item.id}
                          className={classes.row}
                          role="row"
                          onClick={
                            isMobileXs
                              ? () => setMobileActionItem(item)
                              : undefined
                          }
                        >
                          <span
                            className={`${classes.indexCell} ${classes.hideSm}`}
                          >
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
                              <div className={classes.mobileMetaRow}>
                                <span className={classes.mobileChannelName}>
                                  {item.channelTitle || 'YouTube'}
                                </span>
                                {(item.isLive || item.lengthText) && (
                                  <>
                                    <span className={classes.mobileDot}>•</span>
                                    <span className={classes.durationCell}>
                                      {item.isLive ? (
                                        <span className={classes.liveTag}>
                                          LIVE
                                        </span>
                                      ) : (
                                        item.lengthText
                                      )}
                                    </span>
                                  </>
                                )}
                                {isInLocal && (
                                  <>
                                    <span className={classes.mobileDot}>•</span>
                                    <span className={classes.mobileInlineLocal}>
                                      <CheckCircleIcon
                                        style={{ fontSize: 12 }}
                                      />
                                      <span>In Local</span>
                                    </span>
                                  </>
                                )}
                                {!isInLocal && isJobActive && (
                                  <>
                                    <span className={classes.mobileDot}>•</span>
                                    <span
                                      className={classes.mobileInlineQueued}
                                    >
                                      {statusLabel}
                                    </span>
                                  </>
                                )}
                                {!localMatch && pending?.playAction && (
                                  <span className={classes.pendingMarkBadge}>
                                    {getPendingActionLabel(pending.playAction)}
                                  </span>
                                )}
                                {!localMatch && pending?.playlistTarget && (
                                  <span className={classes.pendingMarkBadge}>
                                    +{' '}
                                    {pending.playlistTarget.createName ||
                                      pending.playlistTarget.name}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className={classes.mobileMoreIcon}>
                              <MoreVertIcon style={{ fontSize: 20 }} />
                            </span>
                          </div>

                          <div
                            className={`${classes.durationCell} ${classes.hideSm}`}
                          >
                            {item.isLive ? (
                              <span className={classes.liveTag}>LIVE</span>
                            ) : (
                              item.lengthText || '—'
                            )}
                          </div>

                          <div
                            className={classes.hideXs}
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'flex-start',
                              gap: 4,
                            }}
                          >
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
                              ) : (
                                <span>{statusLabel}</span>
                              )}
                            </span>
                            {!localMatch && pending?.playAction && (
                              <span className={classes.pendingMarkBadge}>
                                {getPendingActionLabel(pending.playAction)}
                              </span>
                            )}
                            {!localMatch && pending?.playlistTarget && (
                              <span className={classes.pendingMarkBadge}>
                                +{' '}
                                {pending.playlistTarget.createName ||
                                  pending.playlistTarget.name}
                              </span>
                            )}
                          </div>

                          <div className={classes.actionsCell}>
                            {localMatch ? (
                              <>
                                <Tooltip title="Play now">
                                  <button
                                    type="button"
                                    className={`${classes.primaryActionBtn} ${classes.playLocalBtn}`}
                                    onClick={() => handlePlayNow(localMatch)}
                                  >
                                    <PlayArrowIcon style={{ fontSize: 16 }} />
                                    <span>Play</span>
                                  </button>
                                </Tooltip>
                                <Tooltip title="Play Next">
                                  <IconButton
                                    size="small"
                                    aria-label="Play Next"
                                    className={classes.localActionIconBtn}
                                    onClick={() =>
                                      handlePlayNextLocal(localMatch)
                                    }
                                  >
                                    <RiPlayList2Fill size={16} />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Play Later (Add to Queue)">
                                  <IconButton
                                    size="small"
                                    aria-label="Play Later"
                                    className={classes.localActionIconBtn}
                                    onClick={() =>
                                      handlePlayLaterLocal(localMatch)
                                    }
                                  >
                                    <RiPlayListAddFill size={16} />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Add to Playlist">
                                  <IconButton
                                    size="small"
                                    aria-label="Add to Playlist"
                                    className={classes.localActionIconBtn}
                                    onClick={() =>
                                      handleAddSongToPlaylist(localMatch)
                                    }
                                  >
                                    <PlaylistAddIcon style={{ fontSize: 17 }} />
                                  </IconButton>
                                </Tooltip>
                              </>
                            ) : (
                              <>
                                {isInLocal ? (
                                  <Tooltip title="Refresh local library index">
                                    <button
                                      type="button"
                                      className={`${classes.primaryActionBtn} ${classes.playLocalBtn}`}
                                      onClick={() => {
                                        loadLocalSongs()
                                        setLocalRefreshTick((n) => n + 1)
                                      }}
                                    >
                                      <RefreshIcon style={{ fontSize: 15 }} />
                                      <span>Sync</span>
                                    </button>
                                  </Tooltip>
                                ) : (
                                  <Tooltip title="Save to local library">
                                    <button
                                      type="button"
                                      className={classes.primaryActionBtn}
                                      disabled={isJobActive}
                                      onClick={() => handleQuickQueue(item)}
                                    >
                                      <CloudDownloadOutlinedIcon
                                        style={{ fontSize: 15 }}
                                      />
                                      <span>
                                        {isJobActive
                                          ? queueJob.status === 'queued'
                                            ? 'Queued'
                                            : queueJob.status === 'retrying'
                                              ? 'Retrying'
                                              : 'Saving'
                                          : 'Save'}
                                      </span>
                                    </button>
                                  </Tooltip>
                                )}
                                <Tooltip
                                  title={
                                    pending?.playAction === 'play'
                                      ? 'Marked: Play when saved (click to cancel)'
                                      : 'Mark: Play after saved'
                                  }
                                >
                                  <IconButton
                                    size="small"
                                    aria-label="Play after saved"
                                    className={
                                      pending?.playAction === 'play'
                                        ? classes.armedActionIconBtn
                                        : classes.localActionIconBtn
                                    }
                                    onClick={() =>
                                      armPendingPlayAction(
                                        item,
                                        'play',
                                        queueJob,
                                        isInLocal,
                                      )
                                    }
                                  >
                                    <PlayArrowIcon style={{ fontSize: 17 }} />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip
                                  title={
                                    pending?.playAction === 'playNext'
                                      ? 'Marked: Play Next when saved (click to cancel)'
                                      : 'Mark: Play Next after saved'
                                  }
                                >
                                  <IconButton
                                    size="small"
                                    aria-label="Play Next after saved"
                                    className={
                                      pending?.playAction === 'playNext'
                                        ? classes.armedActionIconBtn
                                        : classes.localActionIconBtn
                                    }
                                    onClick={() =>
                                      armPendingPlayAction(
                                        item,
                                        'playNext',
                                        queueJob,
                                        isInLocal,
                                      )
                                    }
                                  >
                                    <RiPlayList2Fill size={16} />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip
                                  title={
                                    pending?.playAction === 'playLater'
                                      ? 'Marked: Play Later when saved (click to cancel)'
                                      : 'Mark: Play Later after saved'
                                  }
                                >
                                  <IconButton
                                    size="small"
                                    aria-label="Play Later after saved"
                                    className={
                                      pending?.playAction === 'playLater'
                                        ? classes.armedActionIconBtn
                                        : classes.localActionIconBtn
                                    }
                                    onClick={() =>
                                      armPendingPlayAction(
                                        item,
                                        'playLater',
                                        queueJob,
                                        isInLocal,
                                      )
                                    }
                                  >
                                    <RiPlayListAddFill size={16} />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip
                                  title={
                                    pending?.playlistTarget
                                      ? `Marked: Add to "${pending.playlistTarget.createName || pending.playlistTarget.name}" after saved`
                                      : 'Mark: Add to Playlist after saved'
                                  }
                                >
                                  <IconButton
                                    size="small"
                                    aria-label="Add to Playlist after saved"
                                    className={
                                      pending?.playlistTarget
                                        ? classes.armedActionIconBtn
                                        : classes.localActionIconBtn
                                    }
                                    onClick={() => openPendingPlaylistModal(item)}
                                  >
                                    <PlaylistAddIcon style={{ fontSize: 17 }} />
                                  </IconButton>
                                </Tooltip>
                              </>
                            )}
                            <Tooltip title="Edit metadata & save">
                              <IconButton
                                size="small"
                                aria-label="Edit metadata and queue"
                                className={classes.editIconBtn}
                                onClick={() => setSaveTarget(item)}
                              >
                                <EditOutlinedIcon style={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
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
            </section>
          )}
        </>
      )}

      <Dialog
        open={Boolean(mobileActionItem)}
        onClose={() => setMobileActionItem(null)}
        PaperProps={{ className: classes.actionDialogPaper }}
      >
        {mobileActionItem &&
          (() => {
            const mJob = jobsByVideoId.get(mobileActionItem.id)
            const mLocalMatch = resolveLocalSong(mobileActionItem, mJob)
            const mPending = pendingActions[mobileActionItem.id]
            const mActive =
              mJob &&
              [
                'queued',
                'retrying',
                'enriching',
                'downloading',
                'tagging',
              ].includes(mJob.status)
            const mInLocal = Boolean(mLocalMatch) || mJob?.status === 'done'
            const mStatusText = mInLocal
              ? 'In Local'
              : mActive
                ? mJob.status === 'queued'
                  ? 'Queued'
                  : mJob.status === 'retrying'
                    ? 'Retrying...'
                    : 'Processing'
                : 'Not in Local'

            return (
              <>
                <div className={classes.modalHeader}>
                  {mobileActionItem.thumbnailUrl && (
                    <img
                      src={mobileActionItem.thumbnailUrl}
                      alt={mobileActionItem.title}
                      className={classes.modalThumb}
                    />
                  )}
                  <div className={classes.modalMeta}>
                    <h3 className={classes.modalTitle}>
                      {mobileActionItem.title}
                    </h3>
                    <p className={classes.modalArtist}>
                      {mobileActionItem.channelTitle || 'YouTube'}
                      {mobileActionItem.lengthText
                        ? ` • ${mobileActionItem.lengthText}`
                        : ''}
                    </p>
                    <span
                      className={`${classes.statusBadge} ${
                        mInLocal
                          ? classes.badgeInLocal
                          : mActive
                            ? classes.badgeQueued
                            : classes.badgeNotLocal
                      }`}
                    >
                      {mStatusText}
                    </span>
                  </div>
                </div>

                <div className={classes.modalActions}>
                  {mLocalMatch ? (
                    <>
                      <button
                        type="button"
                        className={`${classes.modalPrimaryBtn} ${classes.playLocalBtn}`}
                        onClick={() => {
                          handlePlayNow(mLocalMatch)
                          setMobileActionItem(null)
                        }}
                      >
                        <PlayArrowIcon style={{ fontSize: 18 }} />
                        <span>Play Now</span>
                      </button>

                      <div className={classes.modalQueueRow}>
                        <button
                          type="button"
                          className={classes.modalSecondaryBtn}
                          onClick={() => {
                            handlePlayNextLocal(mLocalMatch)
                            setMobileActionItem(null)
                          }}
                        >
                          <RiPlayList2Fill size={17} />
                          <span>Play Next</span>
                        </button>
                        <button
                          type="button"
                          className={classes.modalSecondaryBtn}
                          onClick={() => {
                            handlePlayLaterLocal(mLocalMatch)
                            setMobileActionItem(null)
                          }}
                        >
                          <RiPlayListAddFill size={17} />
                          <span>Play Later</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        className={classes.modalSecondaryBtn}
                        onClick={() => {
                          const targetSong = mLocalMatch
                          setMobileActionItem(null)
                          handleAddSongToPlaylist(targetSong)
                        }}
                      >
                        <PlaylistAddIcon style={{ fontSize: 18 }} />
                        <span>Add to Playlist</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {mInLocal ? (
                        <button
                          type="button"
                          className={`${classes.modalPrimaryBtn} ${classes.playLocalBtn}`}
                          onClick={() => {
                            loadLocalSongs()
                            setLocalRefreshTick((n) => n + 1)
                          }}
                        >
                          <RefreshIcon style={{ fontSize: 18 }} />
                          <span>Refresh Local Song</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={classes.modalPrimaryBtn}
                          disabled={mActive}
                          onClick={() => {
                            const target = mobileActionItem
                            setMobileActionItem(null)
                            handleQuickQueue(target)
                          }}
                        >
                          <CloudDownloadOutlinedIcon style={{ fontSize: 18 }} />
                          <span>
                            {mActive
                              ? mJob.status === 'retrying'
                                ? 'Retrying...'
                                : 'Queued / Saving...'
                              : 'Save to Local'}
                          </span>
                        </button>
                      )}

                      <div className={classes.modalSectionLabel}>
                        Action After Saved Locally
                      </div>

                      <button
                        type="button"
                        className={`${classes.modalSecondaryBtn} ${
                          mPending?.playAction === 'play'
                            ? classes.armedPillBtn
                            : ''
                        }`}
                        onClick={() =>
                          armPendingPlayAction(
                            mobileActionItem,
                            'play',
                            mJob,
                            mInLocal,
                          )
                        }
                      >
                        <PlayArrowIcon style={{ fontSize: 18 }} />
                        <span>
                          {mPending?.playAction === 'play'
                            ? '✓ Marked: Play After Saved'
                            : 'Play After Saved'}
                        </span>
                      </button>

                      <div className={classes.modalQueueRow}>
                        <button
                          type="button"
                          className={`${classes.modalSecondaryBtn} ${
                            mPending?.playAction === 'playNext'
                              ? classes.armedPillBtn
                              : ''
                          }`}
                          onClick={() =>
                            armPendingPlayAction(
                              mobileActionItem,
                              'playNext',
                              mJob,
                              mInLocal,
                            )
                          }
                        >
                          <RiPlayList2Fill size={17} />
                          <span>
                            {mPending?.playAction === 'playNext'
                              ? '✓ Next'
                              : 'Play Next'}
                          </span>
                        </button>
                        <button
                          type="button"
                          className={`${classes.modalSecondaryBtn} ${
                            mPending?.playAction === 'playLater'
                              ? classes.armedPillBtn
                              : ''
                          }`}
                          onClick={() =>
                            armPendingPlayAction(
                              mobileActionItem,
                              'playLater',
                              mJob,
                              mInLocal,
                            )
                          }
                        >
                          <RiPlayListAddFill size={17} />
                          <span>
                            {mPending?.playAction === 'playLater'
                              ? '✓ Later'
                              : 'Play Later'}
                          </span>
                        </button>
                      </div>

                      <button
                        type="button"
                        className={`${classes.modalSecondaryBtn} ${
                          mPending?.playlistTarget ? classes.armedPillBtn : ''
                        }`}
                        onClick={() => {
                          const target = mobileActionItem
                          setMobileActionItem(null)
                          openPendingPlaylistModal(target)
                        }}
                      >
                        <PlaylistAddIcon style={{ fontSize: 18 }} />
                        <span>
                          {mPending?.playlistTarget
                            ? `✓ Playlist: ${
                                mPending.playlistTarget.createName ||
                                mPending.playlistTarget.name
                              }`
                            : 'Add to Playlist After Saved'}
                        </span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    className={classes.modalSecondaryBtn}
                    onClick={() => {
                      const target = mobileActionItem
                      setMobileActionItem(null)
                      setSaveTarget(target)
                    }}
                  >
                    <EditOutlinedIcon style={{ fontSize: 18 }} />
                    <span>Edit Metadata &amp; Save</span>
                  </button>

                  <button
                    type="button"
                    className={classes.modalCloseBtn}
                    onClick={() => setMobileActionItem(null)}
                  >
                    <CloseIcon
                      style={{
                        fontSize: 15,
                        verticalAlign: 'middle',
                        marginRight: 4,
                      }}
                    />
                    Close
                  </button>
                </div>
              </>
            )
          })()}
      </Dialog>

      <Dialog
        open={Boolean(pendingPlaylistPickerItem)}
        onClose={() => setPendingPlaylistPickerItem(null)}
        PaperProps={{ className: classes.actionDialogPaper }}
      >
        {pendingPlaylistPickerItem && (
          <>
            <h3 className={classes.modalTitle} style={{ marginBottom: 4 }}>
              Add to Playlist After Saved
            </h3>
            <p className={classes.modalArtist} style={{ marginBottom: 14 }}>
              {pendingPlaylistPickerItem.title}
            </p>

            <form
              className={classes.playlistCreateRow}
              onSubmit={(e) => {
                e.preventDefault()
                const clean = newPlaylistName.trim()
                if (!clean) return
                confirmPendingPlaylist({ createName: clean })
              }}
            >
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="New playlist name..."
                className={classes.playlistInput}
              />
              <button
                type="submit"
                className={classes.primaryActionBtn}
                disabled={!newPlaylistName.trim()}
              >
                Create
              </button>
            </form>

            <div className={classes.playlistPickerList}>
              {writablePlaylists.length === 0 ? (
                <p className={classes.modalArtist} style={{ textAlign: 'center' }}>
                  No existing playlists found. Create a new one above.
                </p>
              ) : (
                writablePlaylists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    className={classes.playlistPickerItem}
                    onClick={() =>
                      confirmPendingPlaylist({ id: pl.id, name: pl.name })
                    }
                  >
                    <span>{pl.name}</span>
                    <span className={classes.duration}>
                      {pl.songCount || 0} songs
                    </span>
                  </button>
                ))
              )}
            </div>

            {pendingActions[pendingPlaylistPickerItem.id]?.playlistTarget && (
              <button
                type="button"
                className={classes.modalSecondaryBtn}
                style={{ marginBottom: 6 }}
                onClick={() => {
                  const vid = pendingPlaylistPickerItem.id
                  setPendingActions((prev) => {
                    const cur = prev[vid]
                    if (!cur) return prev
                    if (!cur.playAction) {
                      const copy = { ...prev }
                      delete copy[vid]
                      return copy
                    }
                    return {
                      ...prev,
                      [vid]: { ...cur, playlistTarget: null },
                    }
                  })
                  setPendingPlaylistPickerItem(null)
                }}
              >
                Remove Playlist Mark
              </button>
            )}

            <button
              type="button"
              className={classes.modalCloseBtn}
              onClick={() => setPendingPlaylistPickerItem(null)}
            >
              Cancel
            </button>
          </>
        )}
      </Dialog>

      <SaveLibraryDialog
        item={saveTarget}
        onClose={() => setSaveTarget(null)}
      />

      <AlbumDownloadDialog
        album={selectedYtAlbum}
        localSongs={localSongs}
        queueJobs={queueState.jobs || []}
        onClose={() => setSelectedYtAlbum(null)}
      />
    </div>
  )
}

export default SearchResults
