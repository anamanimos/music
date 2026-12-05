import React, { useState, useEffect } from 'react'
import { useNotify, usePermissions } from 'react-admin'
import {
  makeStyles,
  IconButton,
  Popover,
  Tooltip,
  Switch,
  CircularProgress,
} from '@material-ui/core'
import RecordVoiceOverOutlinedIcon from '@material-ui/icons/RecordVoiceOverOutlined'
import VolumeOffOutlinedIcon from '@material-ui/icons/VolumeOffOutlined'
import FileCopyOutlinedIcon from '@material-ui/icons/FileCopyOutlined'
import PlayArrowIcon from '@material-ui/icons/PlayArrow'
import VolumeUpOutlinedIcon from '@material-ui/icons/VolumeUpOutlined'
import ScheduleIcon from '@material-ui/icons/Schedule'
import ScheduleDialog from './ScheduleDialog'
import {
  isAnnouncerAudioUnlocked,
  unlockAnnouncerAudio,
} from '../audioplayer/useOrderAnnouncer'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const ANNOUNCER_ENABLED_KEY = 'nd_announcer_enabled'
const ANNOUNCER_VOICE_KEY = 'nd_announcer_voice'

const VOICES = [
  { id: 'id-ID-GadisNeural', label: 'Gadis (Female)' },
  { id: 'id-ID-ArdiNeural', label: 'Ardi (Male)' },
]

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
  speakingBtn: {
    color: STUDIO_TOKENS.primary,
  },
  popoverPaper: {
    width: 400,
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
  title: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 15,
    fontWeight: 700,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
  },
  body: {
    padding: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  label: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: '0 0 6px',
    display: 'block',
  },
  voiceRow: {
    display: 'flex',
    gap: 8,
  },
  voiceChip: {
    flex: 1,
    borderRadius: 9999,
    padding: '6px 12px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surface,
    color: STUDIO_TOKENS.onSurfaceVariant,
    transition: 'all 120ms ease-out',
  },
  voiceChipActive: {
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    borderColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.primary,
  },
  webhookBox: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    borderRadius: 8,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '6px 10px',
  },
  webhookCode: {
    flex: 1,
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    color: STUDIO_TOKENS.primary,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  testForm: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    borderRadius: 8,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '9px 12px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    color: STUDIO_TOKENS.onSurface,
    outline: 'none',
    '&:focus': {
      borderColor: STUDIO_TOKENS.primary,
    },
  },
  testBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 9999,
    border: 'none',
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    padding: '8px 16px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.primaryHover,
    },
    '&:disabled': {
      backgroundColor: STUDIO_TOKENS.primaryMuted,
      color: STUDIO_TOKENS.primary,
      cursor: 'default',
    },
  },
  historyList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    maxHeight: 150,
    overflowY: 'auto',
  },
  historyItem: {
    padding: '7px 10px',
    borderRadius: 8,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    fontSize: 12,
    color: STUDIO_TOKENS.onSurface,
    lineHeight: '17px',
  },
  unlockBanner: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: '10px 12px',
    borderRadius: 8,
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    border: `1px solid ${STUDIO_TOKENS.primary}`,
    fontSize: 12,
    color: STUDIO_TOKENS.onSurface,
  },
  unlockBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    borderRadius: 9999,
    border: 'none',
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    padding: '6px 12px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    flexShrink: 0,
  },
  unlockedBadge: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    color: '#22C55E',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
  },
  unlockDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 7,
    height: 7,
    borderRadius: 9999,
    backgroundColor: '#F59E0B',
    border: `1px solid ${STUDIO_TOKENS.surface}`,
    pointerEvents: 'none',
  },
})

const AnnouncerMenu = () => {
  const classes = useStyles()
  const notify = useNotify()
  const { permissions } = usePermissions()

  const [anchorEl, setAnchorEl] = useState(null)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [enabled, setEnabled] = useState(
    () => localStorage.getItem(ANNOUNCER_ENABLED_KEY) !== 'false',
  )
  const [voice, setVoice] = useState(
    () => localStorage.getItem(ANNOUNCER_VOICE_KEY) || 'id-ID-GadisNeural',
  )
  const [speaking, setSpeaking] = useState(false)
  const [audioUnlocked, setAudioUnlocked] = useState(() =>
    isAnnouncerAudioUnlocked(),
  )
  const [sending, setSending] = useState(false)
  const [testText, setTestText] = useState(
    'Order Baru oleh Bapak Suryo, Kemeja Arema 50 pisis',
  )
  const [history, setHistory] = useState([])

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/announce-api/notify`
      : 'http://music.test/announce-api/notify'

  useEffect(() => {
    const onSpeaking = (e) => setSpeaking(Boolean(e.detail?.speaking))
    const onAudioState = (e) => setAudioUnlocked(Boolean(e.detail?.unlocked))
    const onReceived = (e) => {
      if (!e.detail) return
      setHistory((prev) => [e.detail, ...prev].slice(0, 5))
    }
    window.addEventListener('nd-announcer-speaking', onSpeaking)
    window.addEventListener('nd-announcer-audio-state', onAudioState)
    window.addEventListener('nd-announcement-received', onReceived)
    return () => {
      window.removeEventListener('nd-announcer-speaking', onSpeaking)
      window.removeEventListener('nd-announcer-audio-state', onAudioState)
      window.removeEventListener('nd-announcement-received', onReceived)
    }
  }, [])

  const handleToggleEnabled = (e) => {
    const next = e.target.checked
    setEnabled(next)
    localStorage.setItem(ANNOUNCER_ENABLED_KEY, String(next))
  }

  const handleSelectVoice = (v) => {
    setVoice(v)
    localStorage.setItem(ANNOUNCER_VOICE_KEY, v)
  }

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl)
      notify('Webhook URL copied', 'info')
    } catch {
      notify(webhookUrl, 'info')
    }
  }

  const handleTest = async (e) => {
    e.preventDefault()
    unlockAnnouncerAudio()
    const trimmed = testText.trim()
    if (!trimmed || sending) return
    setSending(true)
    try {
      const resp = await fetch('/announce-api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed, voice, force: true }),
      })
      const ct = resp.headers.get('content-type') || ''
      if (!ct.includes('application/json')) {
        throw new Error(
          'Endpoint /announce-api/ belum aktif di Apache. Silakan Reload Apache di Laragon.',
        )
      }
      const data = await resp.json()
      if (!resp.ok) throw new Error(data.error || 'Failed to announce')
      window.dispatchEvent(new Event('nd-announcer-refresh'))
    } catch (err) {
      notify(err?.message || 'Announcer error', 'error')
    } finally {
      setSending(false)
    }
  }

  const open = Boolean(anchorEl)

  return (
    <>
      <div className={classes.wrapper}>
        {speaking && (
          <CircularProgress size={36} thickness={2.2} className={classes.ring} />
        )}
        <Tooltip
          title={
            enabled
              ? 'Order Voice Announcer (Active)'
              : 'Order Voice Announcer (Muted)'
          }
        >
          <IconButton
            size="small"
            className={`${classes.button} ${speaking ? classes.speakingBtn : ''}`}
            aria-label="Order Voice Announcer"
            onClick={(e) => setAnchorEl(e.currentTarget)}
          >
            {enabled ? (
              <RecordVoiceOverOutlinedIcon fontSize="small" />
            ) : (
              <VolumeOffOutlinedIcon fontSize="small" />
            )}
          </IconButton>
        </Tooltip>
        {enabled && !audioUnlocked && <span className={classes.unlockDot} />}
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
          <h3 className={classes.title}>Order Voice Announcer</h3>
          <Switch
            size="small"
            color="primary"
            checked={enabled}
            onChange={handleToggleEnabled}
            inputProps={{ 'aria-label': 'Toggle Order Announcer' }}
          />
        </div>

        <div className={classes.body}>
          {enabled && !audioUnlocked ? (
            <div className={classes.unlockBanner}>
              <span>Audio iPhone/browser belum aktif di tab ini.</span>
              <button
                type="button"
                className={classes.unlockBtn}
                onClick={() => unlockAnnouncerAudio({ playChime: true })}
              >
                <VolumeUpOutlinedIcon style={{ fontSize: 15 }} />
                <span>Aktifkan</span>
              </button>
            </div>
          ) : (
            enabled && (
              <div className={classes.unlockedBadge}>
                <span>● Suara notifikasi aktif &amp; siap otomatis</span>
              </div>
            )
          )}

          <div>
            <span className={classes.label}>Webhook Endpoint (POST / GET)</span>
            <div className={classes.webhookBox}>
              <span className={classes.webhookCode}>{webhookUrl}</span>
              <IconButton
                size="small"
                onClick={handleCopyWebhook}
                aria-label="Copy webhook URL"
              >
                <FileCopyOutlinedIcon style={{ fontSize: 15 }} />
              </IconButton>
            </div>
          </div>

          <div>
            <span className={classes.label}>Edge TTS Voice (Test)</span>
            <div className={classes.voiceRow}>
              {VOICES.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`${classes.voiceChip} ${
                    voice === v.id ? classes.voiceChipActive : ''
                  }`}
                  onClick={() => handleSelectVoice(v.id)}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleTest} className={classes.testForm}>
            <span className={classes.label}>Test Order Announcement</span>
            <input
              type="text"
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              className={classes.input}
              placeholder="Order Baru oleh..."
            />
            <button
              type="submit"
              className={classes.testBtn}
              disabled={sending || !testText.trim()}
            >
              <PlayArrowIcon style={{ fontSize: 16 }} />
              <span>{sending ? 'Synthesizing...' : 'Test Ducking & Voice'}</span>
            </button>
          </form>

          {permissions === 'admin' && (
            <button
              type="button"
              className={classes.testBtn}
              style={{
                backgroundColor: STUDIO_TOKENS.surface,
                color: STUDIO_TOKENS.onSurface,
                border: `1px solid ${STUDIO_TOKENS.outline}`,
              }}
              onClick={() => {
                setAnchorEl(null)
                setScheduleOpen(true)
              }}
            >
              <ScheduleIcon
                style={{ fontSize: 16, color: STUDIO_TOKENS.primary }}
              />
              <span>Kelola Jadwal Pengumuman Berkala</span>
            </button>
          )}

          {history.length > 0 && (
            <div>
              <span className={classes.label}>Recent Announcements</span>
              <div className={classes.historyList}>
                {history.map((item) => (
                  <div key={item.id} className={classes.historyItem}>
                    {item.text}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Popover>

      <ScheduleDialog
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
      />
    </>
  )
}

export default AnnouncerMenu
