import React, { useEffect, useState, useCallback } from 'react'
import { Link, useHistory } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { useDataProvider, usePermissions, Title as RaTitle } from 'react-admin'
import { makeStyles, Button, useMediaQuery } from '@material-ui/core'
import PlayArrowIcon from '@material-ui/icons/PlayArrow'
import MusicNoteIcon from '@material-ui/icons/MusicNote'
import LibraryMusicIcon from '@material-ui/icons/LibraryMusic'
import subsonic from '../subsonic'
import { playTracks } from '../actions'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const useStyles = makeStyles((theme) => ({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: 40,
    paddingBottom: 32,
    [theme.breakpoints.down('xs')]: {
      gap: 24,
      paddingBottom: 16,
    },
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
    [theme.breakpoints.down('xs')]: {
      gap: 12,
    },
  },
  sectionHeader: {
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  greeting: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 32,
    fontWeight: 700,
    lineHeight: '40px',
    letterSpacing: '-0.6px',
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    [theme.breakpoints.down('xs')]: {
      fontSize: 24,
      lineHeight: '32px',
    },
  },
  sectionTitle: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 24,
    fontWeight: 700,
    lineHeight: '32px',
    letterSpacing: '-0.4px',
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    [theme.breakpoints.down('xs')]: {
      fontSize: 20,
      lineHeight: '28px',
    },
  },
  showAll: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    color: STUDIO_TOKENS.primary,
    textDecoration: 'none',
    whiteSpace: 'nowrap',
    flexShrink: 0,
    '&:hover': {
      textDecoration: 'underline',
    },
  },
  quickGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
    gap: 16,
    [theme.breakpoints.down('md')]: {
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    },
    [theme.breakpoints.down('xs')]: {
      gridTemplateColumns: '1fr',
    },
  },
  quickCard: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    overflow: 'hidden',
    paddingRight: 16,
    textDecoration: 'none',
    transition: 'background-color 200ms cubic-bezier(0.2, 0, 0, 1)',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
    },
    '&:hover $quickPlayBtn': {
      opacity: 1,
      transform: 'scale(1)',
    },
  },
  quickCover: {
    width: 64,
    height: 64,
    objectFit: 'cover',
    flexShrink: 0,
    backgroundColor: STUDIO_TOKENS.surface,
  },
  quickMeta: {
    minWidth: 0,
    flex: 1,
  },
  cardTitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    fontWeight: 600,
    lineHeight: '20px',
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  cardSubtitle: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 400,
    lineHeight: '16px',
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  quickPlayBtn: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    border: 'none',
    backgroundColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    opacity: 0,
    transform: 'scale(0.9)',
    flexShrink: 0,
    boxShadow: '0 8px 24px rgba(255, 102, 0, 0.3)',
    transition:
      'opacity 200ms cubic-bezier(0.2, 0, 0, 1), transform 200ms cubic-bezier(0.2, 0, 0, 1), background-color 120ms ease-out',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.primaryHover,
    },
    '@media (hover: none)': {
      opacity: 1,
      transform: 'scale(1)',
    },
    [theme.breakpoints.down('sm')]: {
      opacity: 1,
      transform: 'scale(1)',
      width: 36,
      height: 36,
    },
  },
  mediaGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    gap: 16,
    [theme.breakpoints.down('sm')]: {
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      gap: 12,
    },
    [theme.breakpoints.down('xs')]: {
      display: 'flex',
      flexWrap: 'nowrap',
      overflowX: 'auto',
      gap: 10,
      marginLeft: -14,
      marginRight: -14,
      paddingLeft: 14,
      paddingRight: 14,
      paddingBottom: 4,
      scrollSnapType: 'x mandatory',
      scrollPaddingLeft: 14,
      WebkitOverflowScrolling: 'touch',
      scrollbarWidth: 'none',
      '&::-webkit-scrollbar': {
        display: 'none',
      },
      '& > $mediaCard': {
        flex: '0 0 calc((100% - 20px) / 3)',
        maxWidth: 'calc((100% - 20px) / 3)',
        boxSizing: 'border-box',
        scrollSnapAlign: 'start',
      },
    },
  },
  artistGrid: {
    [theme.breakpoints.down('xs')]: {
      gap: 8,
      '& > $mediaCard': {
        flex: '0 0 calc((100% - 24px) / 4)',
        maxWidth: 'calc((100% - 24px) / 4)',
      },
    },
  },
  mediaCard: {
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    padding: 16,
    textDecoration: 'none',
    display: 'flex',
    flexDirection: 'column',
    cursor: 'pointer',
    transition: 'background-color 200ms cubic-bezier(0.2, 0, 0, 1)',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
    },
    '&:hover $floatingPlayBtn': {
      opacity: 1,
      transform: 'translateY(0)',
    },
    [theme.breakpoints.down('xs')]: {
      padding: 8,
      borderRadius: 10,
    },
  },
  artistCard: {
    alignItems: 'center',
    textAlign: 'center',
    [theme.breakpoints.down('xs')]: {
      backgroundColor: 'transparent',
      padding: '4px 2px',
    },
  },
  coverWrap: {
    position: 'relative',
    marginBottom: 12,
    width: '100%',
    aspectRatio: '1',
    overflow: 'hidden',
    borderRadius: 8,
    backgroundColor: STUDIO_TOKENS.surface,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    [theme.breakpoints.down('xs')]: {
      marginBottom: 8,
    },
  },
  artistCoverWrap: {
    borderRadius: 9999,
  },
  coverImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
  },
  fallbackIcon: {
    fontSize: 44,
    color: STUDIO_TOKENS.outlineVariant,
  },
  artistMobileSub: {
    [theme.breakpoints.down('xs')]: {
      display: 'none',
    },
  },
  cardTitleCompact: {
    [theme.breakpoints.down('xs')]: {
      fontSize: 12,
      lineHeight: '16px',
    },
  },
  cardSubCompact: {
    [theme.breakpoints.down('xs')]: {
      fontSize: 11,
      lineHeight: '14px',
    },
  },
  floatingPlayBtn: {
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
      'opacity 200ms cubic-bezier(0.2, 0, 0, 1), transform 200ms cubic-bezier(0.2, 0, 0, 1), background-color 120ms ease-out',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.primaryHover,
      transform: 'translateY(0) scale(1.05)',
    },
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
    [theme.breakpoints.down('xs')]: {
      bottom: 5,
      right: 5,
      width: 28,
      height: 28,
      '& svg': {
        fontSize: 16,
      },
    },
  },
  artistFloatingPlayBtn: {
    [theme.breakpoints.down('xs')]: {
      bottom: 2,
      right: 2,
      width: 24,
      height: 24,
      '& svg': {
        fontSize: 14,
      },
    },
  },
  emptyCard: {
    borderRadius: 12,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    padding: 32,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 14,
  },
  emptyTitle: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 20,
    fontWeight: 700,
    color: STUDIO_TOKENS.onSurface,
    margin: 0,
  },
  emptyBody: {
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 14,
    color: STUDIO_TOKENS.onSurfaceVariant,
    margin: 0,
    lineHeight: '22px',
  },
  monoPath: {
    fontFamily: '"Spline Sans Mono", monospace',
    fontSize: 12,
    color: STUDIO_TOKENS.primary,
    backgroundColor: STUDIO_TOKENS.primaryMuted,
    padding: '2px 8px',
    borderRadius: 4,
  },
}))

const getGreeting = () => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

const mapSongsPayload = (items) => {
  const data = {}
  const ids = []
  items.forEach((item) => {
    const normalized = item.mediaFileId
      ? { ...item, id: item.mediaFileId }
      : item
    data[normalized.id] = normalized
    ids.push(normalized.id)
  })
  return { data, ids }
}

const Home = () => {
  const classes = useStyles()
  const isMobileXs = useMediaQuery((theme) => theme.breakpoints.down('xs'))
  const dataProvider = useDataProvider()
  const dispatch = useDispatch()
  const history = useHistory()
  const { permissions } = usePermissions()

  const [recentlyPlayed, setRecentlyPlayed] = useState([])
  const [mostPlayed, setMostPlayed] = useState([])
  const [newlyAdded, setNewlyAdded] = useState([])
  const [topArtists, setTopArtists] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let active = true
    const loadHomeData = async () => {
      try {
        const [recentRes, mostRes, newRes, artistRes, playlistRes] =
          await Promise.all([
            dataProvider.getList('album', {
              pagination: { page: 1, perPage: 12 },
              sort: { field: 'play_date', order: 'DESC' },
              filter: { recently_played: true },
            }),
            dataProvider.getList('album', {
              pagination: { page: 1, perPage: 12 },
              sort: { field: 'play_count', order: 'DESC' },
              filter: {},
            }),
            dataProvider.getList('album', {
              pagination: { page: 1, perPage: 12 },
              sort: { field: 'recently_added', order: 'DESC' },
              filter: {},
            }),
            dataProvider.getList('artist', {
              pagination: { page: 1, perPage: 12 },
              sort: { field: 'playCount', order: 'DESC' },
              filter: {},
            }),
            dataProvider.getList('playlist', {
              pagination: { page: 1, perPage: 4 },
              sort: { field: 'updatedAt', order: 'DESC' },
              filter: {},
            }),
          ])
        if (!active) return
        setRecentlyPlayed(recentRes.data || [])
        setMostPlayed(mostRes.data || [])
        setNewlyAdded(newRes.data || [])
        setTopArtists(artistRes.data || [])
        setPlaylists(playlistRes.data || [])
      } catch (e) {
        // Ignore transient errors on initial load
      } finally {
        if (active) setLoaded(true)
      }
    }
    loadHomeData()
    return () => {
      active = false
    }
  }, [dataProvider])

  const handlePlayAlbum = useCallback(
    async (e, albumId) => {
      e.preventDefault()
      e.stopPropagation()
      const res = await dataProvider.getList('song', {
        pagination: { page: 1, perPage: -1 },
        sort: { field: 'album', order: 'ASC' },
        filter: { album_id: albumId },
      })
      if (res.data?.length) {
        const { data, ids } = mapSongsPayload(res.data)
        dispatch(playTracks(data, ids))
      }
    },
    [dataProvider, dispatch],
  )

  const handlePlayPlaylist = useCallback(
    async (e, playlistId) => {
      e.preventDefault()
      e.stopPropagation()
      const res = await dataProvider.getList('playlistTrack', {
        pagination: { page: 1, perPage: -1 },
        sort: { field: 'id', order: 'ASC' },
        filter: { playlist_id: playlistId },
      })
      if (res.data?.length) {
        const { data, ids } = mapSongsPayload(res.data)
        dispatch(playTracks(data, ids))
      }
    },
    [dataProvider, dispatch],
  )

  const handlePlayArtist = useCallback(
    async (e, artistId) => {
      e.preventDefault()
      e.stopPropagation()
      const res = await dataProvider.getList('song', {
        pagination: { page: 1, perPage: 50 },
        sort: { field: 'playCount', order: 'DESC' },
        filter: { artist_id: artistId },
      })
      if (res.data?.length) {
        const { data, ids } = mapSongsPayload(res.data)
        dispatch(playTracks(data, ids))
      }
    },
    [dataProvider, dispatch],
  )

  const quickItems = [
    ...newlyAdded.slice(0, 4).map((a) => ({
      key: `al-${a.id}`,
      to: `/album/${a.id}/show`,
      title: a.name,
      subtitle: a.albumArtist || 'Album',
      cover: subsonic.getCoverArtUrl(a, 160),
      onPlay: (e) => handlePlayAlbum(e, a.id),
    })),
    ...playlists.slice(0, 2).map((p) => ({
      key: `pl-${p.id}`,
      to: `/playlist/${p.id}/show`,
      title: p.name,
      subtitle: `Playlist • ${p.songCount || 0} songs`,
      cover: subsonic.getCoverArtUrl(p, 160),
      onPlay: (e) => handlePlayPlaylist(e, p.id),
    })),
  ].slice(0, 6)

  const isLibraryEmpty =
    loaded &&
    newlyAdded.length === 0 &&
    recentlyPlayed.length === 0 &&
    mostPlayed.length === 0

  const renderAlbumGrid = (albums) => {
    const visibleAlbums = isMobileXs ? albums : albums.slice(0, 4)
    return (
      <div className={classes.mediaGrid}>
        {visibleAlbums.map((album) => {
          const coverUrl = subsonic.getCoverArtUrl(album, 300)
          return (
            <Link
              key={album.id}
              to={`/album/${album.id}/show`}
              className={classes.mediaCard}
            >
              <div className={classes.coverWrap}>
                {coverUrl ? (
                  <img
                    src={coverUrl}
                    alt={album.name}
                    className={classes.coverImg}
                    loading="lazy"
                  />
                ) : (
                  <MusicNoteIcon className={classes.fallbackIcon} />
                )}
                <button
                  type="button"
                  aria-label={`Play ${album.name}`}
                  className={classes.floatingPlayBtn}
                  onClick={(e) => handlePlayAlbum(e, album.id)}
                >
                  <PlayArrowIcon />
                </button>
              </div>
              <h3 className={`${classes.cardTitle} ${classes.cardTitleCompact}`}>
                {album.name}
              </h3>
              <p
                className={`${classes.cardSubtitle} ${classes.cardSubCompact}`}
              >
                {album.albumArtist}
                {album.minYear ? ` • ${album.minYear}` : ''}
              </p>
            </Link>
          )
        })}
      </div>
    )
  }

  return (
    <div className={classes.root}>
      <RaTitle title="Sevencols Music — Home" />

      <section className={classes.section}>
        <h1 className={classes.greeting}>{getGreeting()}</h1>

        {isLibraryEmpty ? (
          <div className={classes.emptyCard}>
            <LibraryMusicIcon style={{ fontSize: 36, color: '#FF6600' }} />
            <h2 className={classes.emptyTitle}>Your music library is empty</h2>
            <p className={classes.emptyBody}>
              Add audio files (MP3, FLAC, M4A, OGG) into{' '}
              <span className={classes.monoPath}>
                D:/laragon/www/music/library
              </span>{' '}
              or configure additional library folders in Settings, then trigger a
              library scan.
            </p>
            {permissions === 'admin' && (
              <Button
                variant="contained"
                color="primary"
                onClick={() => history.push('/library')}
              >
                Manage Libraries
              </Button>
            )}
          </div>
        ) : (
          quickItems.length > 0 && (
            <div className={classes.quickGrid}>
              {quickItems.map((item) => (
                <Link
                  key={item.key}
                  to={item.to}
                  className={classes.quickCard}
                >
                  <img
                    src={item.cover}
                    alt={item.title}
                    className={classes.quickCover}
                    loading="lazy"
                  />
                  <div className={classes.quickMeta}>
                    <h2 className={classes.cardTitle}>{item.title}</h2>
                    <p className={classes.cardSubtitle}>{item.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Play ${item.title}`}
                    className={classes.quickPlayBtn}
                    onClick={item.onPlay}
                  >
                    <PlayArrowIcon />
                  </button>
                </Link>
              ))}
            </div>
          )
        )}
      </section>

      {recentlyPlayed.length > 0 && (
        <section className={classes.section}>
          <div className={classes.sectionHeader}>
            <h2 className={classes.sectionTitle}>Recently Played</h2>
            <Link to="/album/recentlyPlayed" className={classes.showAll}>
              Show all
            </Link>
          </div>
          {renderAlbumGrid(recentlyPlayed)}
        </section>
      )}

      {mostPlayed.length > 0 && (
        <section className={classes.section}>
          <div className={classes.sectionHeader}>
            <h2 className={classes.sectionTitle}>Made For You</h2>
            <Link to="/album/mostPlayed" className={classes.showAll}>
              Show all
            </Link>
          </div>
          {renderAlbumGrid(mostPlayed)}
        </section>
      )}

      {newlyAdded.length > 0 && (
        <section className={classes.section}>
          <div className={classes.sectionHeader}>
            <h2 className={classes.sectionTitle}>Newly Added Albums</h2>
            <Link to="/album/recentlyAdded" className={classes.showAll}>
              Show all
            </Link>
          </div>
          {renderAlbumGrid(newlyAdded)}
        </section>
      )}

      {topArtists.length > 0 && (
        <section className={classes.section}>
          <div className={classes.sectionHeader}>
            <h2 className={classes.sectionTitle}>Top Artists</h2>
            <Link to="/artist" className={classes.showAll}>
              Show all
            </Link>
          </div>
          <div className={`${classes.mediaGrid} ${classes.artistGrid}`}>
            {(isMobileXs ? topArtists : topArtists.slice(0, 4)).map((artist) => {
              const coverUrl = subsonic.getCoverArtUrl(artist, 300)
              return (
                <Link
                  key={artist.id}
                  to={`/artist/${artist.id}/show`}
                  className={`${classes.mediaCard} ${classes.artistCard}`}
                >
                  <div
                    className={`${classes.coverWrap} ${classes.artistCoverWrap}`}
                  >
                    <img
                      src={coverUrl}
                      alt={artist.name}
                      className={classes.coverImg}
                      loading="lazy"
                    />
                    <button
                      type="button"
                      aria-label={`Play ${artist.name}`}
                      className={`${classes.floatingPlayBtn} ${classes.artistFloatingPlayBtn}`}
                      onClick={(e) => handlePlayArtist(e, artist.id)}
                    >
                      <PlayArrowIcon />
                    </button>
                  </div>
                  <h3
                    className={`${classes.cardTitle} ${classes.cardTitleCompact}`}
                    style={{ width: '100%' }}
                  >
                    {artist.name}
                  </h3>
                  <p
                    className={`${classes.cardSubtitle} ${classes.artistMobileSub}`}
                  >
                    Artist
                  </p>
                </Link>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}

export default Home
