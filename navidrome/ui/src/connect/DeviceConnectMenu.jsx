import React, { useState } from 'react'
import { useSelector } from 'react-redux'
import {
  makeStyles,
  IconButton,
  Popover,
  Tooltip,
  Badge,
} from '@material-ui/core'
import DevicesIcon from '@material-ui/icons/Devices'
import ComputerIcon from '@material-ui/icons/Computer'
import SmartphoneIcon from '@material-ui/icons/Smartphone'
import EditOutlinedIcon from '@material-ui/icons/EditOutlined'
import CheckIcon from '@material-ui/icons/Check'
import CloseIcon from '@material-ui/icons/Close'
import GraphicEqIcon from '@material-ui/icons/GraphicEq'
import connectClient from './connectClient'
import { isRemoteModeSelector } from './connectReducer'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const useStyles = makeStyles((theme) => ({
  button: {
    color: STUDIO_TOKENS.onSurfaceVariant,
    transition: 'color 120ms ease-out',
    '&:hover': {
      color: STUDIO_TOKENS.onSurface,
    },
  },
  buttonRemote: {
    color: STUDIO_TOKENS.success,
  },
  buttonSpeaking: {
    color: STUDIO_TOKENS.primary,
  },
  badgeRoot: {
    '& .MuiBadge-badge': {
      fontFamily: '"Spline Sans Mono", monospace',
      fontSize: 10,
      fontWeight: 700,
      minWidth: 16,
      height: 16,
      padding: '0 4px',
      backgroundColor: STUDIO_TOKENS.success,
      color: STUDIO_TOKENS.onPrimary,
      border: `2px solid ${STUDIO_TOKENS.surface}`,
    },
  },
  popoverPaper: {
    width: 340,
    maxWidth: '92vw',
    marginTop: 8,
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.78)',
    overflow: 'hidden',
  },
  header: {
    padding: '14px 16px',
    borderBottom: `1px solid ${STUDIO_TOKENS.outline}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 9999,
    flexShrink: 0,
  },
  title: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 15,
    fontWeight: 700,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
  },
  statusTag: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  list: {
    padding: 8,
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    maxHeight: 340,
    overflowY: 'auto',
  },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '10px 12px',
    borderRadius: 8,
    cursor: 'pointer',
    border: '1px solid transparent',
    transition: 'background-color 120ms ease-out, border-color 120ms ease-out',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
    },
  },
  itemActive: {
    backgroundColor: 'rgba(255, 102, 0, 0.12)',
    borderColor: 'rgba(255, 102, 0, 0.45)',
  },
  itemOffline: {
    opacity: 0.48,
    cursor: 'default',
  },
  itemMeta: {
    minWidth: 0,
    flex: 1,
  },
  itemName: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurface,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  itemSub: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 11,
    color: STUDIO_TOKENS.onSurfaceVariant,
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  selfPill: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 10,
    padding: '1px 6px',
    borderRadius: 9999,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  activeBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 10,
    fontWeight: 600,
    color: STUDIO_TOKENS.primary,
  },
  renameRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    width: '100%',
  },
  renameInput: {
    flex: 1,
    minWidth: 0,
    borderRadius: 6,
    border: `1px solid ${STUDIO_TOKENS.primary}`,
    backgroundColor: STUDIO_TOKENS.surface,
    color: STUDIO_TOKENS.onSurface,
    padding: '4px 8px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    outline: 'none',
  },
  empty: {
    padding: '20px 16px',
    textAlign: 'center',
    color: STUDIO_TOKENS.onSurfaceVariant,
    fontSize: 12,
  },
  footer: {
    padding: '10px 14px',
    borderTop: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surface,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    fontSize: 11,
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  switchHereBtn: {
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    color: STUDIO_TOKENS.onSurface,
    borderRadius: 9999,
    padding: '4px 10px',
    fontSize: 11,
    fontWeight: 600,
    cursor: 'pointer',
    '&:hover': {
      borderColor: STUDIO_TOKENS.primary,
      color: STUDIO_TOKENS.primary,
    },
  },
}))

const DeviceConnectMenu = ({ size = 'small', anchorOrigin }) => {
  const classes = useStyles()
  const connect = useSelector((state) => state.connect || {})
  const [anchorEl, setAnchorEl] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [draftName, setDraftName] = useState('')

  const devices = connect.devices || []
  const onlineDevices = devices.filter((d) => d.online)
  const activeId = connect.activeDeviceId
  const myId = connect.deviceId
  const isRemote = isRemoteModeSelector(connect)
  const activeDevice = devices.find((d) => d.id === activeId)

  const handleOpen = (e) => {
    e.stopPropagation()
    setAnchorEl(e.currentTarget)
    connectClient.verifyOrReconnect()
    connectClient.refreshStateHttp()
  }

  const handleClose = () => {
    setAnchorEl(null)
    setEditingId(null)
  }

  const startRename = (e, dev) => {
    e.stopPropagation()
    setEditingId(dev.id)
    setDraftName(dev.name || '')
  }

  const submitRename = (e, devId) => {
    e.stopPropagation()
    e.preventDefault()
    if (draftName.trim()) {
      connectClient.renameDevice(devId, draftName.trim())
    }
    setEditingId(null)
  }

  const handlePickDevice = (dev) => {
    if (!dev.online || editingId === dev.id) return
    connectClient.transferPlayback(dev.id)
    setAnchorEl(null)
  }

  const tooltipText = isRemote && activeDevice
    ? `Playing on ${activeDevice.name}`
    : onlineDevices.length > 1
      ? `${onlineDevices.length} devices online`
      : 'Connect to a Device'

  return (
    <>
      <Tooltip title={tooltipText}>
        <IconButton
          size={size}
          aria-label="Connect to a device"
          className={`${classes.button} ${
            isRemote
              ? classes.buttonRemote
              : activeId === myId
                ? classes.buttonSpeaking
                : ''
          }`}
          onClick={handleOpen}
        >
          <Badge
            badgeContent={onlineDevices.length > 1 ? onlineDevices.length : 0}
            className={classes.badgeRoot}
          >
            <DevicesIcon fontSize="small" />
          </Badge>
        </IconButton>
      </Tooltip>

      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={handleClose}
        anchorOrigin={anchorOrigin || { vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        PaperProps={{ className: classes.popoverPaper }}
      >
        <div className={classes.header}>
          <div className={classes.titleWrap}>
            <span
              className={classes.dot}
              style={{
                backgroundColor: connect.connected
                  ? STUDIO_TOKENS.success
                  : STUDIO_TOKENS.error,
              }}
            />
            <h3 className={classes.title}>Connect to a Device</h3>
          </div>
          <span className={classes.statusTag}>
            {connect.connected ? `${onlineDevices.length} online` : 'Offline'}
          </span>
        </div>

        <div className={classes.list}>
          {devices.length === 0 ? (
            <div className={classes.empty}>
              Waiting for device connection...
            </div>
          ) : (
            devices.map((dev) => {
              const isSelf = dev.id === myId
              const isActive = dev.id === activeId
              const isEditing = editingId === dev.id

              return (
                <div
                  key={dev.id}
                  className={`${classes.item} ${
                    isActive ? classes.itemActive : ''
                  } ${!dev.online ? classes.itemOffline : ''}`}
                  onClick={() => handlePickDevice(dev)}
                >
                  {dev.isMobile ? (
                    <SmartphoneIcon
                      fontSize="small"
                      style={{
                        color: isActive
                          ? STUDIO_TOKENS.primary
                          : STUDIO_TOKENS.onSurfaceVariant,
                      }}
                    />
                  ) : (
                    <ComputerIcon
                      fontSize="small"
                      style={{
                        color: isActive
                          ? STUDIO_TOKENS.primary
                          : STUDIO_TOKENS.onSurfaceVariant,
                      }}
                    />
                  )}

                  <div className={classes.itemMeta}>
                    {isEditing ? (
                      <form
                        onSubmit={(e) => submitRename(e, dev.id)}
                        className={classes.renameRow}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          autoFocus
                          className={classes.renameInput}
                        />
                        <IconButton
                          size="small"
                          type="submit"
                          aria-label="Save device name"
                          style={{ color: STUDIO_TOKENS.success, padding: 2 }}
                        >
                          <CheckIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation()
                            setEditingId(null)
                          }}
                          aria-label="Cancel rename"
                          style={{ color: STUDIO_TOKENS.onSurfaceVariant, padding: 2 }}
                        >
                          <CloseIcon fontSize="small" />
                        </IconButton>
                      </form>
                    ) : (
                      <>
                        <div
                          className={classes.itemName}
                          style={isActive ? { color: STUDIO_TOKENS.primary } : undefined}
                        >
                          {dev.name}
                        </div>
                        <div className={classes.itemSub}>
                          <span>@{dev.username}</span>
                          {dev.platform && <span>· {dev.platform}</span>}
                          {dev.clientType && (
                            <span className={classes.selfPill}>
                              {String(dev.clientType).toUpperCase()}
                            </span>
                          )}
                          {isSelf && <span className={classes.selfPill}>This device</span>}
                          {!dev.online && <span>· Offline</span>}
                        </div>
                      </>
                    )}
                  </div>

                  {!isEditing && isActive && (
                    <span className={classes.activeBadge}>
                      <GraphicEqIcon style={{ fontSize: 15 }} />
                      Active
                    </span>
                  )}

                  {!isEditing && (
                    <IconButton
                      size="small"
                      aria-label={`Rename ${dev.name}`}
                      onClick={(e) => startRename(e, dev)}
                      style={{ color: STUDIO_TOKENS.onSurfaceVariant, padding: 4 }}
                    >
                      <EditOutlinedIcon style={{ fontSize: 15 }} />
                    </IconButton>
                  )}
                </div>
              )
            })
          )}
        </div>

        <div className={classes.footer}>
          <span>
            {activeDevice
              ? `Output: ${activeDevice.name}`
              : 'Select a speaker to play or remote-control'}
          </span>
          {isRemote && (
            <button
              type="button"
              className={classes.switchHereBtn}
              onClick={() => {
                connectClient.transferPlayback(myId)
                setAnchorEl(null)
              }}
            >
              Play here
            </button>
          )}
        </div>
      </Popover>
    </>
  )
}

export default DeviceConnectMenu
