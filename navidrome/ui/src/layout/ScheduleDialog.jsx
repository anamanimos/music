import React, { useState, useEffect, useCallback } from 'react'
import { useNotify } from 'react-admin'
import {
  Dialog,
  makeStyles,
  Switch,
  IconButton,
  CircularProgress,
} from '@material-ui/core'
import CloseIcon from '@material-ui/icons/Close'
import AddIcon from '@material-ui/icons/Add'
import PlayArrowIcon from '@material-ui/icons/PlayArrow'
import EditOutlinedIcon from '@material-ui/icons/EditOutlined'
import DeleteOutlineIcon from '@material-ui/icons/DeleteOutline'
import ScheduleIcon from '@material-ui/icons/Schedule'
import ArrowBackIcon from '@material-ui/icons/ArrowBack'
import { unlockAnnouncerAudio } from '../audioplayer/useOrderAnnouncer'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const DAYS = [
  { id: 0, short: 'Sen' },
  { id: 1, short: 'Sel' },
  { id: 2, short: 'Rab' },
  { id: 3, short: 'Kam' },
  { id: 4, short: 'Jum' },
  { id: 5, short: 'Sab' },
  { id: 6, short: 'Min' },
]

const VOICES = [
  { id: 'id-ID-GadisNeural', label: 'Gadis (Wanita)' },
  { id: 'id-ID-ArdiNeural', label: 'Ardi (Pria)' },
]

const EMPTY_FORM = {
  id: null,
  name: '',
  schedule_type: 'interval',
  interval_value: 60,
  interval_unit: 'minutes',
  working_hours_only: true,
  days_of_week: [0, 1, 2, 3, 4, 5],
  time_of_day: '12:00',
  messages: [''],
  rotation_mode: 'random',
  voice: 'id-ID-GadisNeural',
  chime: true,
  enabled: true,
}

const useStyles = makeStyles((theme) => ({
  paper: {
    width: '94vw',
    maxWidth: 680,
    maxHeight: '88vh',
    borderRadius: 16,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    color: STUDIO_TOKENS.onSurface,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    boxShadow: '0 24px 60px rgba(0, 0, 0, 0.85)',
  },
  header: {
    padding: '16px 20px',
    borderBottom: `1px solid ${STUDIO_TOKENS.outline}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexShrink: 0,
  },
  titleWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  titleIcon: {
    color: STUDIO_TOKENS.primary,
    fontSize: 22,
    flexShrink: 0,
  },
  title: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 17,
    fontWeight: 700,
    margin: 0,
    color: STUDIO_TOKENS.onSurface,
  },
  subTime: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    color: STUDIO_TOKENS.onSurfaceVariant,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    borderRadius: 9999,
    padding: '2px 8px',
    whiteSpace: 'nowrap',
  },
  body: {
    padding: 20,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    flex: 1,
    [theme.breakpoints.down('xs')]: {
      padding: 14,
    },
  },
  topBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  hintText: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: 0,
  },
  primaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 9999,
    border: 'none',
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    padding: '9px 18px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.primaryHover,
    },
    '&:disabled': {
      backgroundColor: STUDIO_TOKENS.primaryMuted,
      color: STUDIO_TOKENS.primary,
      cursor: 'default',
    },
  },
  outlineBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 9999,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surface,
    color: STUDIO_TOKENS.onSurface,
    padding: '8px 16px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    '&:hover': {
      borderColor: STUDIO_TOKENS.primary,
    },
  },
  cardList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  card: {
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '14px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  cardTop: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardName: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 15,
    fontWeight: 700,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
  },
  pillRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  pill: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    padding: '3px 9px',
    borderRadius: 9999,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  pillAccent: {
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    borderColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.primary,
  },
  samplePreview: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: 0,
    lineHeight: '18px',
    whiteSpace: 'pre-line',
  },
  cardActions: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderTop: '1px solid rgba(42, 42, 42, 0.5)',
    paddingTop: 8,
  },
  lastRunText: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 11,
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  btnGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  smallActionBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    borderRadius: 9999,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    color: STUDIO_TOKENS.onSurface,
    padding: '5px 12px',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    '&:hover': {
      borderColor: STUDIO_TOKENS.primary,
      color: STUDIO_TOKENS.primary,
    },
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  fieldLabel: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    color: STUDIO_TOKENS.onSurfaceVariant,
    display: 'block',
    marginBottom: 6,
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
    colorScheme: 'dark',
    outline: 'none',
    '&:focus': {
      borderColor: STUDIO_TOKENS.primary,
    },
  },
  variationHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  variationBlock: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    marginBottom: 8,
  },
  textarea: {
    width: '100%',
    boxSizing: 'border-box',
    minHeight: 110,
    resize: 'vertical',
    borderRadius: 8,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: '10px 12px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 13,
    lineHeight: '20px',
    color: STUDIO_TOKENS.onSurface,
    colorScheme: 'dark',
    outline: 'none',
    '&:focus': {
      borderColor: STUDIO_TOKENS.primary,
    },
  },
  chipRow: {
    display: 'flex',
    gap: 8,
    flexWrap: 'wrap',
  },
  chip: {
    borderRadius: 9999,
    padding: '6px 14px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surface,
    color: STUDIO_TOKENS.onSurfaceVariant,
  },
  chipActive: {
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    borderColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.primary,
  },
  inlineRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  toggleRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: '8px 12px',
    borderRadius: 8,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    fontSize: 13,
  },
  emptyBox: {
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surface,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: 28,
    textAlign: 'center',
    color: STUDIO_TOKENS.onSurfaceVariant,
    fontSize: 13,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 8,
  },
  formFooter: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 10,
    paddingTop: 6,
  },
}))

async function scheduleApi(path = '', options = {}) {
  const token = localStorage.getItem('token') || ''
  const headers = {
    ...(options.headers || {}),
    ...(token ? { 'X-ND-Authorization': `Bearer ${token}` } : {}),
  }
  const resp = await fetch(`/announce-api/schedules${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  })
  const data = await resp.json().catch(() => ({}))
  if (!resp.ok) {
    throw new Error(data.error || `HTTP ${resp.status}`)
  }
  return data
}

function formatDaysLabel(days = []) {
  const sorted = [...days].sort((a, b) => a - b)
  if (sorted.join(',') === '0,1,2,3,4,5') return 'Sen–Sab'
  if (sorted.join(',') === '0,1,2,3,4,5,6') return 'Setiap Hari'
  return sorted.map((d) => DAYS.find((x) => x.id === d)?.short || d).join(', ')
}

function formatLastRun(ts) {
  if (!ts) return 'Belum pernah berbunyi'
  const d = new Date(ts * 1000)
  return `Terakhir: ${d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  })}`
}

const ScheduleDialog = ({ open, onClose }) => {
  const classes = useStyles()
  const notify = useNotify()

  const [items, setItems] = useState([])
  const [serverTime, setServerTime] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)

  const loadSchedules = useCallback(async () => {
    setLoading(true)
    try {
      const data = await scheduleApi('')
      setItems(data.items || [])
      setServerTime(data.server_time || '')
    } catch (err) {
      notify(err?.message || 'Gagal memuat jadwal pengumuman', 'warning')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    if (open) {
      setEditing(false)
      loadSchedules()
    }
  }, [open, loadSchedules])

  const openCreate = () => {
    setForm(EMPTY_FORM)
    setEditing(true)
  }

  const openEdit = (item) => {
    const msgs =
      Array.isArray(item.messages) && item.messages.length > 0
        ? item.messages
        : ['']
    setForm({
      id: item.id,
      name: item.name || '',
      schedule_type: item.schedule_type || 'interval',
      interval_value: item.interval_value || 60,
      interval_unit: item.interval_unit || 'minutes',
      working_hours_only: Boolean(item.working_hours_only),
      days_of_week: item.days_of_week || [0, 1, 2, 3, 4, 5],
      time_of_day: item.time_of_day || '12:00',
      messages: msgs,
      rotation_mode: item.rotation_mode || 'random',
      voice: item.voice || 'id-ID-GadisNeural',
      chime: item.chime !== false,
      enabled: Boolean(item.enabled),
    })
    setEditing(true)
  }

  const toggleDay = (dayId) => {
    setForm((prev) => {
      const exists = prev.days_of_week.includes(dayId)
      const next = exists
        ? prev.days_of_week.filter((d) => d !== dayId)
        : [...prev.days_of_week, dayId].sort((a, b) => a - b)
      return {
        ...prev,
        days_of_week: next.length > 0 ? next : [dayId],
      }
    })
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (saving) return
    const messages = (form.messages || [])
      .map((s) => s.trim())
      .filter(Boolean)
    if (!form.name.trim()) {
      notify('Nama jadwal wajib diisi', 'warning')
      return
    }
    if (messages.length === 0) {
      notify('Tulis minimal 1 kalimat pengumuman', 'warning')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        schedule_type: form.schedule_type,
        interval_value: Number(form.interval_value) || 60,
        interval_unit: form.interval_unit,
        working_hours_only: form.working_hours_only,
        days_of_week: form.days_of_week,
        time_of_day: form.time_of_day,
        messages,
        rotation_mode: form.rotation_mode,
        voice: form.voice,
        chime: form.chime,
        enabled: form.enabled,
      }
      if (form.id) {
        await scheduleApi(`/${form.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        notify('Jadwal pengumuman diperbarui', 'info')
      } else {
        await scheduleApi('', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        notify('Jadwal pengumuman ditambahkan', 'info')
      }
      setEditing(false)
      await loadSchedules()
      window.dispatchEvent(new Event('nd-schedules-updated'))
    } catch (err) {
      notify(err?.message || 'Gagal menyimpan jadwal', 'warning')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleEnabled = async (item) => {
    try {
      await scheduleApi(`/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !item.enabled }),
      })
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, enabled: !x.enabled } : x)),
      )
      window.dispatchEvent(new Event('nd-schedules-updated'))
    } catch (err) {
      notify(err?.message || 'Gagal mengubah status jadwal', 'warning')
    }
  }

  const handleRunNow = async (item) => {
    unlockAnnouncerAudio()
    try {
      await scheduleApi(`/${item.id}/run`, { method: 'POST' })
      window.dispatchEvent(new Event('nd-announcer-refresh'))
      notify(`Memutar variasi dari "${item.name}"...`, 'info')
      await loadSchedules()
    } catch (err) {
      notify(err?.message || 'Gagal memutar jadwal', 'warning')
    }
  }

  const handleDelete = async (item) => {
    try {
      await scheduleApi(`/${item.id}`, { method: 'DELETE' })
      setItems((prev) => prev.filter((x) => x.id !== item.id))
      window.dispatchEvent(new Event('nd-schedules-updated'))
      notify(`Jadwal "${item.name}" dihapus`, 'info')
    } catch (err) {
      notify(err?.message || 'Gagal menghapus jadwal', 'warning')
    }
  }

  return (
    <Dialog open={open} onClose={onClose} PaperProps={{ className: classes.paper }}>
      <div className={classes.header}>
        <div className={classes.titleWrap}>
          {editing ? (
            <IconButton
              size="small"
              onClick={() => setEditing(false)}
              aria-label="Kembali"
              style={{ color: STUDIO_TOKENS.onSurfaceVariant }}
            >
              <ArrowBackIcon fontSize="small" />
            </IconButton>
          ) : (
            <ScheduleIcon className={classes.titleIcon} />
          )}
          <h2 className={classes.title}>
            {editing
              ? form.id
                ? 'Edit Jadwal Pengumuman'
                : 'Tambah Jadwal Pengumuman'
              : 'Jadwal Pengumuman Berkala'}
          </h2>
          {serverTime && (
            <span className={classes.subTime}>{serverTime} WIB</span>
          )}
        </div>
        <IconButton
          size="small"
          onClick={onClose}
          aria-label="Tutup"
          style={{ color: STUDIO_TOKENS.onSurfaceVariant }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </div>

      <div className={classes.body}>
        {editing ? (
          <form onSubmit={handleSave} className={classes.form}>
            <div>
              <label className={classes.fieldLabel}>Nama Jadwal</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) =>
                  setForm((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="Contoh: Pengingat Istirahat / Briefing Pagi"
                className={classes.input}
                maxLength={80}
              />
            </div>

            <div>
              <label className={classes.fieldLabel}>Pola Waktu</label>
              <div className={classes.chipRow}>
                <button
                  type="button"
                  className={`${classes.chip} ${
                    form.schedule_type === 'interval' ? classes.chipActive : ''
                  }`}
                  onClick={() =>
                    setForm((p) => ({ ...p, schedule_type: 'interval' }))
                  }
                >
                  Interval Berulang (Menit / Jam)
                </button>
                <button
                  type="button"
                  className={`${classes.chip} ${
                    form.schedule_type === 'weekly' ? classes.chipActive : ''
                  }`}
                  onClick={() =>
                    setForm((p) => ({ ...p, schedule_type: 'weekly' }))
                  }
                >
                  Hari &amp; Jam Tertentu
                </button>
              </div>
            </div>

            {form.schedule_type === 'interval' ? (
              <>
                <div className={classes.inlineRow}>
                  <span style={{ fontSize: 13 }}>Ulangi setiap</span>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={form.interval_value}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, interval_value: e.target.value }))
                    }
                    className={classes.input}
                    style={{ width: 96 }}
                  />
                  <div className={classes.chipRow}>
                    <button
                      type="button"
                      className={`${classes.chip} ${
                        form.interval_unit === 'minutes' ? classes.chipActive : ''
                      }`}
                      onClick={() =>
                        setForm((p) => ({ ...p, interval_unit: 'minutes' }))
                      }
                    >
                      Menit
                    </button>
                    <button
                      type="button"
                      className={`${classes.chip} ${
                        form.interval_unit === 'hours' ? classes.chipActive : ''
                      }`}
                      onClick={() =>
                        setForm((p) => ({ ...p, interval_unit: 'hours' }))
                      }
                    >
                      Jam
                    </button>
                  </div>
                </div>

                <div className={classes.toggleRow}>
                  <span>Hanya berbunyi di jam kerja (Sen–Sab 08:00–16:30)</span>
                  <Switch
                    size="small"
                    color="primary"
                    checked={form.working_hours_only}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        working_hours_only: e.target.checked,
                      }))
                    }
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className={classes.fieldLabel}>Jam Putar (WIB)</label>
                  <input
                    type="time"
                    value={form.time_of_day}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, time_of_day: e.target.value }))
                    }
                    className={classes.input}
                    style={{ maxWidth: 160 }}
                  />
                </div>
                <div>
                  <label className={classes.fieldLabel}>Pilih Hari</label>
                  <div className={classes.chipRow}>
                    {DAYS.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className={`${classes.chip} ${
                          form.days_of_week.includes(d.id)
                            ? classes.chipActive
                            : ''
                        }`}
                        onClick={() => toggleDay(d.id)}
                      >
                        {d.short}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div>
              <div className={classes.variationHeader}>
                <label className={classes.fieldLabel} style={{ marginBottom: 0 }}>
                  Teks Pengumuman (1 kotak = 1 MP3 utuh penuh)
                </label>
                {form.messages.length > 1 && (
                  <button
                    type="button"
                    className={classes.smallActionBtn}
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        messages: [p.messages.filter((m) => m.trim()).join('\n')],
                      }))
                    }
                  >
                    Gabung Jadi 1 MP3
                  </button>
                )}
              </div>

              {form.messages.map((msgText, idx) => (
                <div key={idx} className={classes.variationBlock}>
                  {form.messages.length > 1 && (
                    <div className={classes.variationHeader} style={{ marginBottom: 2 }}>
                      <span className={classes.hintText} style={{ fontSize: 11 }}>
                        Variasi #{idx + 1} (dibacakan penuh menjadi 1 MP3)
                      </span>
                      <IconButton
                        size="small"
                        aria-label={`Hapus Variasi ${idx + 1}`}
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            messages: p.messages.filter((_, i) => i !== idx),
                          }))
                        }
                        style={{ color: STUDIO_TOKENS.onSurfaceVariant, padding: 2 }}
                      >
                        <DeleteOutlineIcon style={{ fontSize: 16 }} />
                      </IconButton>
                    </div>
                  )}
                  <textarea
                    value={msgText}
                    onChange={(e) => {
                      const val = e.target.value
                      setForm((p) => ({
                        ...p,
                        messages: p.messages.map((m, i) => (i === idx ? val : m)),
                      }))
                    }}
                    placeholder={
                      'Teman-teman, yuk kita selalu teliti dan berhati-hati dalam bekerja.\nJangan lupa, selalu cek kembali konsep sebelum mulai dikerjakan.\nSemua baris dalam kotak ini akan digabung menjadi 1 MP3 utuh.'
                    }
                    className={classes.textarea}
                  />
                </div>
              ))}

              <div className={classes.inlineRow} style={{ justifyContent: 'space-between' }}>
                <p className={classes.hintText} style={{ fontSize: 11 }}>
                  Placeholder: {'{jam}'}, {'{hari}'}, {'{tanggal}'}. Semua baris di kotak
                  dibaca penuh menjadi 1 MP3.
                </p>
                <button
                  type="button"
                  className={classes.smallActionBtn}
                  onClick={() =>
                    setForm((p) => ({ ...p, messages: [...p.messages, ''] }))
                  }
                >
                  <AddIcon style={{ fontSize: 14 }} />
                  <span>Tambah Variasi Lain</span>
                </button>
              </div>
            </div>

            <div>
              <label className={classes.fieldLabel}>Urutan Variasi &amp; Suara</label>
              <div className={classes.chipRow} style={{ marginBottom: 8 }}>
                <button
                  type="button"
                  className={`${classes.chip} ${
                    form.rotation_mode === 'random' ? classes.chipActive : ''
                  }`}
                  onClick={() =>
                    setForm((p) => ({ ...p, rotation_mode: 'random' }))
                  }
                >
                  Acak (tanpa ulang beruntun)
                </button>
                <button
                  type="button"
                  className={`${classes.chip} ${
                    form.rotation_mode === 'sequential' ? classes.chipActive : ''
                  }`}
                  onClick={() =>
                    setForm((p) => ({ ...p, rotation_mode: 'sequential' }))
                  }
                >
                  Berurutan
                </button>
              </div>
              <div className={classes.chipRow}>
                {VOICES.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`${classes.chip} ${
                      form.voice === v.id ? classes.chipActive : ''
                    }`}
                    onClick={() => setForm((p) => ({ ...p, voice: v.id }))}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={classes.toggleRow}>
              <span>Bunyikan bell ding-dong sebelum suara</span>
              <Switch
                size="small"
                color="primary"
                checked={form.chime}
                onChange={(e) =>
                  setForm((p) => ({ ...p, chime: e.target.checked }))
                }
              />
            </div>

            <div className={classes.toggleRow}>
              <span>Aktifkan jadwal ini</span>
              <Switch
                size="small"
                color="primary"
                checked={form.enabled}
                onChange={(e) =>
                  setForm((p) => ({ ...p, enabled: e.target.checked }))
                }
              />
            </div>

            <div className={classes.formFooter}>
              <button
                type="button"
                className={classes.outlineBtn}
                onClick={() => setEditing(false)}
              >
                Batal
              </button>
              <button
                type="submit"
                className={classes.primaryBtn}
                disabled={saving}
              >
                {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className={classes.topBar}>
              <p className={classes.hintText}>
                Atur pengumuman suara otomatis bervariasi berdasarkan interval
                menit/jam atau hari &amp; jam tertentu.
              </p>
              <button
                type="button"
                className={classes.primaryBtn}
                onClick={openCreate}
              >
                <AddIcon style={{ fontSize: 18 }} />
                <span>Tambah Jadwal</span>
              </button>
            </div>

            {loading ? (
              <div className={classes.emptyBox}>
                <CircularProgress
                  size={28}
                  style={{ color: STUDIO_TOKENS.primary }}
                />
                <span>Memuat jadwal...</span>
              </div>
            ) : items.length === 0 ? (
              <div className={classes.emptyBox}>
                <ScheduleIcon
                  style={{ fontSize: 34, color: STUDIO_TOKENS.primary }}
                />
                <span>Belum ada jadwal pengumuman otomatis.</span>
                <span>
                  Klik &ldquo;Tambah Jadwal&rdquo; untuk membuat informasi suara
                  berulang atau pengingat harian.
                </span>
              </div>
            ) : (
              <div className={classes.cardList}>
                {items.map((item) => {
                  const cadenceLabel =
                    item.schedule_type === 'interval'
                      ? `Setiap ${item.interval_value} ${
                          item.interval_unit === 'hours' ? 'jam' : 'menit'
                        }${item.working_hours_only ? ' • Jam kerja' : ''}`
                      : `${formatDaysLabel(item.days_of_week)} • ${item.time_of_day}`

                  return (
                    <div key={item.id} className={classes.card}>
                      <div className={classes.cardTop}>
                        <h3 className={classes.cardName}>{item.name}</h3>
                        <Switch
                          size="small"
                          color="primary"
                          checked={Boolean(item.enabled)}
                          onChange={() => handleToggleEnabled(item)}
                          inputProps={{ 'aria-label': `Aktifkan ${item.name}` }}
                        />
                      </div>

                      <div className={classes.pillRow}>
                        <span
                          className={`${classes.pill} ${
                            item.enabled ? classes.pillAccent : ''
                          }`}
                        >
                          {cadenceLabel}
                        </span>
                        <span className={classes.pill}>
                          {(item.messages || []).length} variasi •{' '}
                          {item.rotation_mode === 'sequential'
                            ? 'Urut'
                            : 'Acak'}
                        </span>
                        <span className={classes.pill}>
                          {item.voice === 'id-ID-ArdiNeural' ? 'Ardi' : 'Gadis'}
                        </span>
                      </div>

                      {item.messages?.[0] && (
                        <p className={classes.samplePreview}>
                          {item.messages[0]}
                          {item.messages.length > 1
                            ? `\n(+${item.messages.length - 1} variasi lainnya)`
                            : ''}
                        </p>
                      )}

                      <div className={classes.cardActions}>
                        <span className={classes.lastRunText}>
                          {formatLastRun(item.last_run_at)}
                        </span>
                        <div className={classes.btnGroup}>
                          <button
                            type="button"
                            className={classes.smallActionBtn}
                            onClick={() => handleRunNow(item)}
                          >
                            <PlayArrowIcon style={{ fontSize: 15 }} />
                            <span>Tes</span>
                          </button>
                          <button
                            type="button"
                            className={classes.smallActionBtn}
                            onClick={() => openEdit(item)}
                          >
                            <EditOutlinedIcon style={{ fontSize: 14 }} />
                            <span>Edit</span>
                          </button>
                          <IconButton
                            size="small"
                            aria-label={`Hapus ${item.name}`}
                            onClick={() => handleDelete(item)}
                            style={{ color: STUDIO_TOKENS.onSurfaceVariant }}
                          >
                            <DeleteOutlineIcon style={{ fontSize: 17 }} />
                          </IconButton>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}

export default ScheduleDialog
