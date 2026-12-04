import React from 'react'
import { useSelector } from 'react-redux'
import { Notification as RANotification } from 'react-admin'
import { makeStyles } from '@material-ui/core/styles'
import clsx from 'clsx'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const useStyles = makeStyles(
  {
    studioContent: {
      backgroundColor: 'rgba(255, 102, 0, 0.16) !important',
      backgroundImage:
        'linear-gradient(135deg, rgba(255, 102, 0, 0.2), rgba(18, 18, 18, 0.85))',
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
      color: `${STUDIO_TOKENS.onSurface} !important`,
      border: '1px solid rgba(255, 102, 0, 0.35)',
      borderRadius: 9999,
      padding: '8px 20px',
      fontFamily: '"Instrument Sans", sans-serif',
      fontSize: 13,
      fontWeight: 500,
      boxShadow:
        '0 12px 32px rgba(255, 102, 0, 0.18), 0 10px 30px rgba(0, 0, 0, 0.65)',
      maxWidth: 520,
    },
    errorContent: {
      backgroundColor: 'rgba(239, 68, 68, 0.18) !important',
      backgroundImage:
        'linear-gradient(135deg, rgba(239, 68, 68, 0.22), rgba(18, 18, 18, 0.88))',
      color: '#FECACA !important',
      border: '1px solid rgba(239, 68, 68, 0.45)',
      boxShadow:
        '0 12px 32px rgba(239, 68, 68, 0.18), 0 10px 30px rgba(0, 0, 0, 0.65)',
    },
    warningContent: {
      backgroundColor: 'rgba(245, 158, 11, 0.18) !important',
      backgroundImage:
        'linear-gradient(135deg, rgba(245, 158, 11, 0.22), rgba(18, 18, 18, 0.88))',
      color: '#FDE68A !important',
      border: '1px solid rgba(245, 158, 11, 0.45)',
      boxShadow:
        '0 12px 32px rgba(245, 158, 11, 0.18), 0 10px 30px rgba(0, 0, 0, 0.65)',
    },
    undo: {
      color: STUDIO_TOKENS.primary,
      fontWeight: 600,
    },
  },
  { name: 'NDNotification' },
)

const Notification = (props) => {
  const classes = useStyles()
  const notifType = useSelector(
    (state) => state.admin?.notifications?.[0]?.type,
  )

  return (
    <RANotification
      {...props}
      style={{ top: 78, zIndex: 1400 }}
      className={clsx(classes.studioContent, {
        [classes.errorContent]: notifType === 'error',
        [classes.warningContent]: notifType === 'warning',
      })}
      classes={{ undo: classes.undo }}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
    />
  )
}

export default Notification
