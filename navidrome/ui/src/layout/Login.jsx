import React, { useState, useCallback, useEffect } from 'react'
import PropTypes from 'prop-types'
import { Field, Form } from 'react-final-form'
import { useDispatch } from 'react-redux'
import { useHistory } from 'react-router-dom'
import Button from '@material-ui/core/Button'
import Card from '@material-ui/core/Card'
import CardActions from '@material-ui/core/CardActions'
import CircularProgress from '@material-ui/core/CircularProgress'
import IconButton from '@material-ui/core/IconButton'
import InputAdornment from '@material-ui/core/InputAdornment'
import Link from '@material-ui/core/Link'
import TextField from '@material-ui/core/TextField'
import GraphicEqIcon from '@material-ui/icons/GraphicEq'
import Visibility from '@material-ui/icons/Visibility'
import VisibilityOff from '@material-ui/icons/VisibilityOff'
import { ThemeProvider, makeStyles } from '@material-ui/core/styles'
import {
  createMuiTheme,
  useCheckAuth,
  useLogin,
  useNotify,
  useTranslate,
  useVersion,
} from 'react-admin'

import Notification from './Notification'
import useCurrentTheme from '../themes/useCurrentTheme'
import SevencolsLogo from '../common/SevencolsLogo'
import config from '../config'
import { clearQueue } from '../actions'
import { INSIGHTS_DOC_URL } from '../consts.js'

const useStyles = makeStyles(
  (theme) => ({
    main: {
      display: 'flex',
      flexDirection: 'column',
      minHeight: '100vh',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      [theme.breakpoints.down('xs')]: {
        padding: 16,
      },
      backgroundColor: '#0A0A0A',
      backgroundImage: config.loginBackgroundURL
        ? `linear-gradient(rgba(10,10,10,0.82), rgba(10,10,10,0.92)), url(${config.loginBackgroundURL})`
        : 'none',
      backgroundRepeat: 'no-repeat',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    },
    card: {
      width: '100%',
      maxWidth: 448,
      borderRadius: 12,
      backgroundColor: '#1A1A1A',
      border: '1px solid #2A2A2A',
      padding: 32,
      [theme.breakpoints.down('xs')]: {
        padding: '24px 20px',
      },
      boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.85)',
      display: 'flex',
      flexDirection: 'column',
      gap: 20,
      boxSizing: 'border-box',
    },
    header: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      textAlign: 'center',
      gap: 12,
    },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: 9999,
      backgroundColor: '#FF6600',
      color: '#0A0A0A',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: '0 8px 24px rgba(255, 102, 0, 0.25)',
    },
    icon: {
      fontSize: 28,
      color: '#0A0A0A',
    },
    systemName: {
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontSize: 24,
      fontWeight: 700,
      lineHeight: '32px',
      letterSpacing: '-0.4px',
      color: '#FFFFFF',
      margin: 0,
    },
    subtitle: {
      fontFamily: '"Instrument Sans", sans-serif',
      fontSize: 14,
      lineHeight: '20px',
      color: '#A3A3A3',
      margin: 0,
    },
    serverBadge: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 8,
      borderRadius: 9999,
      backgroundColor: '#121212',
      border: '1px solid #2A2A2A',
      padding: '4px 12px',
    },
    serverDot: {
      width: 8,
      height: 8,
      borderRadius: 9999,
      backgroundColor: '#22C55E',
    },
    serverHost: {
      fontFamily: '"Spline Sans Mono", monospace',
      fontSize: 12,
      fontWeight: 500,
      color: '#A3A3A3',
    },
    welcome: {
      padding: '8px 12px',
      borderRadius: 8,
      backgroundColor: '#121212',
      border: '1px solid #2A2A2A',
      display: 'flex',
      justifyContent: 'center',
      flexWrap: 'wrap',
      color: '#A3A3A3',
      fontSize: 13,
      textAlign: 'center',
    },
    form: {
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
    },
    input: {
      '& .MuiOutlinedInput-root': {
        backgroundColor: '#121212',
        borderRadius: 8,
        color: '#FFFFFF',
        '& fieldset': {
          borderColor: '#2A2A2A',
        },
        '&:hover fieldset': {
          borderColor: '#3D3D3D',
        },
        '&.Mui-focused fieldset': {
          borderColor: '#FF6600',
        },
      },
      '& .MuiInputLabel-outlined': {
        color: '#A3A3A3',
      },
      '& .MuiInputLabel-outlined.Mui-focused': {
        color: '#FF6600',
      },
    },
    actions: {
      padding: 0,
      marginTop: 4,
    },
    button: {
      borderRadius: 9999,
      backgroundColor: '#FF6600',
      color: '#0A0A0A',
      padding: '12px 24px',
      fontFamily: '"Instrument Sans", sans-serif',
      fontWeight: 600,
      fontSize: 14,
      textTransform: 'none',
      boxShadow: '0 8px 24px rgba(255, 102, 0, 0.25)',
      '&:hover': {
        backgroundColor: '#FF8C56',
      },
      '&.Mui-disabled': {
        backgroundColor: '#360F00',
        color: '#A3A3A3',
      },
    },
    message: {
      marginTop: 4,
      textAlign: 'center',
      wordBreak: 'break-word',
      fontSize: '0.8125rem',
      color: '#A3A3A3',
    },
  }),
  { name: 'NDLogin' },
)

const renderInput = ({
  meta: { touched, error } = {},
  input: { ...inputProps },
  ...props
}) => (
  <TextField
    variant="outlined"
    error={!!(touched && error)}
    inputProps={{
      autoCapitalize: 'none',
      autoCorrect: 'off',
      ...inputProps,
    }}
    helperText={touched && error}
    {...props}
    fullWidth
  />
)

const PasswordInput = ({
  meta: { touched, error } = {},
  input: { ...inputProps },
  ...props
}) => {
  const [showPassword, setShowPassword] = useState(false)

  return (
    <TextField
      variant="outlined"
      error={!!(touched && error)}
      inputProps={{
        autoCapitalize: 'none',
        autoCorrect: 'off',
        ...inputProps,
      }}
      helperText={touched && error}
      {...props}
      type={showPassword ? 'text' : 'password'}
      InputProps={{
        endAdornment: (
          <InputAdornment position="end">
            <IconButton
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((prev) => !prev)}
              onMouseDown={(e) => e.preventDefault()}
              edge="end"
              size="small"
              style={{ color: showPassword ? '#FF6600' : '#A3A3A3' }}
            >
              {showPassword ? (
                <VisibilityOff fontSize="small" />
              ) : (
                <Visibility fontSize="small" />
              )}
            </IconButton>
          </InputAdornment>
        ),
      }}
      fullWidth
    />
  )
}

const FormLogin = ({ loading, handleSubmit, validate }) => {
  const translate = useTranslate()
  const classes = useStyles()
  const hostLabel =
    typeof window !== 'undefined' && window.location?.host
      ? window.location.host
      : 'music.test'

  return (
    <Form
      onSubmit={handleSubmit}
      validate={validate}
      render={({ handleSubmit }) => (
        <form onSubmit={handleSubmit} noValidate>
          <div className={classes.main}>
            <Card className={classes.card}>
              <div className={classes.header}>
                <div className={classes.avatar}>
                  <SevencolsLogo size={30} color="#0A0A0A" />
                </div>
                <div>
                  <h1 className={classes.systemName}>Sign in to Sevencols Music</h1>
                  <p className={classes.subtitle}>
                    Connect to your self-hosted music library
                  </p>
                </div>
                <div className={classes.serverBadge}>
                  <span className={classes.serverDot} />
                  <span className={classes.serverHost}>{hostLabel}</span>
                </div>
              </div>
              {config.welcomeMessage && (
                <div
                  className={classes.welcome}
                  dangerouslySetInnerHTML={{ __html: config.welcomeMessage }}
                />
              )}
              <div className={classes.form}>
                <div className={classes.input}>
                  <Field
                    autoFocus
                    name="username"
                    component={renderInput}
                    label={translate('ra.auth.username')}
                    disabled={loading}
                    spellCheck={false}
                  />
                </div>
                <div className={classes.input}>
                  <Field
                    name="password"
                    component={PasswordInput}
                    label={translate('ra.auth.password')}
                    disabled={loading}
                  />
                </div>
              </div>
              <CardActions className={classes.actions}>
                <Button
                  variant="contained"
                  type="submit"
                  color="primary"
                  disabled={loading}
                  className={classes.button}
                  fullWidth
                >
                  {loading && (
                    <CircularProgress
                      size={20}
                      thickness={2}
                      style={{ color: '#0A0A0A', marginRight: 8 }}
                    />
                  )}
                  {translate('ra.auth.sign_in')}
                </Button>
              </CardActions>
            </Card>
            <Notification />
          </div>
        </form>
      )}
    />
  )
}

const InsightsNotice = ({ url }) => {
  const translate = useTranslate()
  const classes = useStyles()

  const anchorRegex = /\[(.+?)]/g
  const originalMsg = translate('ra.auth.insightsCollectionNote')
  const lines = originalMsg.split('\n')

  const renderedLines = lines.map((line, lineIndex) => {
    const segments = []
    let lastIndex = 0
    let match

    while ((match = anchorRegex.exec(line)) !== null) {
      const bracketText = match[1]
      segments.push(line.slice(lastIndex, match.index))
      segments.push(
        <Link
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          key={`${lineIndex}-${match.index}`}
          style={{ cursor: 'pointer', color: '#FF6600' }}
        >
          {bracketText}
        </Link>,
      )
      lastIndex = match.index + match[0].length
    }

    segments.push(line.slice(lastIndex))

    return (
      <React.Fragment key={lineIndex}>
        {segments}
        {lineIndex < lines.length - 1 && <br />}
      </React.Fragment>
    )
  })

  return <div className={classes.message}>{renderedLines}</div>
}

const FormSignUp = ({ loading, handleSubmit, validate }) => {
  const translate = useTranslate()
  const classes = useStyles()
  const hostLabel =
    typeof window !== 'undefined' && window.location?.host
      ? window.location.host
      : 'music.test'

  return (
    <Form
      onSubmit={handleSubmit}
      validate={validate}
      render={({ handleSubmit }) => (
        <form onSubmit={handleSubmit} noValidate>
          <div className={classes.main}>
            <Card className={classes.card}>
              <div className={classes.header}>
                <div className={classes.avatar}>
                  <SevencolsLogo size={30} color="#0A0A0A" />
                </div>
                <div>
                  <h1 className={classes.systemName}>Sevencols Music</h1>
                  <p className={classes.subtitle}>
                    {translate('ra.auth.welcome1')}
                  </p>
                </div>
                <div className={classes.serverBadge}>
                  <span className={classes.serverDot} />
                  <span className={classes.serverHost}>{hostLabel}</span>
                </div>
              </div>
              <div className={classes.welcome}>
                {translate('ra.auth.welcome2')}
              </div>
              <div className={classes.form}>
                <div className={classes.input}>
                  <Field
                    autoFocus
                    name="username"
                    component={renderInput}
                    label={translate('ra.auth.username')}
                    disabled={loading}
                    spellCheck={false}
                  />
                </div>
                <div className={classes.input}>
                  <Field
                    name="password"
                    component={PasswordInput}
                    label={translate('ra.auth.password')}
                    disabled={loading}
                  />
                </div>
                <div className={classes.input}>
                  <Field
                    name="confirmPassword"
                    component={PasswordInput}
                    label={translate('ra.auth.confirmPassword')}
                    disabled={loading}
                  />
                </div>
              </div>
              <CardActions className={classes.actions}>
                <Button
                  variant="contained"
                  type="submit"
                  color="primary"
                  disabled={loading}
                  className={classes.button}
                  fullWidth
                >
                  {loading && (
                    <CircularProgress
                      size={20}
                      thickness={2}
                      style={{ color: '#0A0A0A', marginRight: 8 }}
                    />
                  )}
                  {translate('ra.auth.buttonCreateAdmin')}
                </Button>
              </CardActions>
              <InsightsNotice url={INSIGHTS_DOC_URL} />
            </Card>
            <Notification />
          </div>
        </form>
      )}
    />
  )
}

const Login = ({ location }) => {
  const [loading, setLoading] = useState(false)
  const translate = useTranslate()
  const notify = useNotify()
  const login = useLogin()
  const dispatch = useDispatch()
  const checkAuth = useCheckAuth()
  const history = useHistory()

  useEffect(() => {
    checkAuth({}, false)
      .then(() => history.replace('/'))
      .catch(() => {})
  }, [checkAuth, history])

  const handleSubmit = useCallback(
    (auth) => {
      setLoading(true)
      dispatch(clearQueue())
      login(auth, location.state ? location.state.nextPathname : '/').catch(
        (error) => {
          setLoading(false)
          notify(
            typeof error === 'string'
              ? error
              : typeof error === 'undefined' || !error.message
                ? 'ra.auth.sign_in_error'
                : error.message,
            'warning',
          )
        },
      )
    },
    [dispatch, login, notify, setLoading, location],
  )

  const validateLogin = useCallback(
    (values) => {
      const errors = {}
      if (!values.username) {
        errors.username = translate('ra.validation.required')
      }
      if (!values.password) {
        errors.password = translate('ra.validation.required')
      }
      return errors
    },
    [translate],
  )

  const validateSignup = useCallback(
    (values) => {
      const errors = validateLogin(values)
      const regex = /^\w+$/g
      if (values.username && !values.username.match(regex)) {
        errors.username = translate('ra.validation.invalidChars')
      }
      if (!values.confirmPassword) {
        errors.confirmPassword = translate('ra.validation.required')
      }
      if (values.confirmPassword !== values.password) {
        errors.confirmPassword = translate('ra.validation.passwordDoesNotMatch')
      }
      return errors
    },
    [translate, validateLogin],
  )

  if (config.firstTime) {
    return (
      <FormSignUp
        handleSubmit={handleSubmit}
        validate={validateSignup}
        loading={loading}
      />
    )
  }
  return (
    <FormLogin
      handleSubmit={handleSubmit}
      validate={validateLogin}
      loading={loading}
    />
  )
}

Login.propTypes = {
  authProvider: PropTypes.func,
  previousRoute: PropTypes.string,
}

const LoginWithTheme = (props) => {
  const theme = useCurrentTheme()
  const version = useVersion()

  return (
    <ThemeProvider theme={createMuiTheme(theme)}>
      <Login key={version} {...props} />
    </ThemeProvider>
  )
}

export default LoginWithTheme
