import React, { useEffect, useState, useCallback } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { useDataProvider, Title as RaTitle } from 'react-admin'
import { makeStyles } from '@material-ui/core'
import PlayArrowIcon from '@material-ui/icons/PlayArrow'
import SearchIcon from '@material-ui/icons/Search'
import subsonic from '../subsonic'
import { playTracks, setTrack } from '../actions'
import { formatDuration } from '../utils'
import { STUDIO_TOKENS } from '../themes/navidromeStudio'

const CATEGORIES = ['All', 'Songs', 'Albums', 'Artists', 'Playlists']

const useStyles = makeStyles((theme) => ({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: 24,
    paddingBottom: 32,
  },
  chips: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  chip: {
    borderRadius: 9999,
    padding: '8px 16px',
    fontFamily: '"Instrument Sans", sans-serif',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    border: `1px solid ${STUDIO_TOKENS.outline}`,
    backgroundColor: STUDIO_TOKENS.surfaceContainer,
    color: STUDIO_TOKENS.onSurface,
    transition: 'background-color 120ms ease-out, color 120ms ease-out',
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.surfaceContainerHigh,
    },
  },
  chipActive: {
    backgroundColor: STUDIO_TOKENS.primary,
    borderColor: STUDIO_TOKENS.primary,
    color: STUDIO_TOKENS.onPrimary,
    '&:hover': {
      backgroundColor: STUDIO_TOKENS.primaryHover,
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
  heading: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontSize: 24,
    fontWeight: 700,
    lineHeight: '32px',
    letterSpacing: '-0.4px',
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
    fontSize: 30,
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
  emptyState: {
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
}))

const SearchResults = () => {
  const classes = useStyles()
  const location = useLocation()
  const dataProvider = useDataProvider()
  const dispatch = useDispatch()
  const currentTrackId = useSelector(
    (state) => state.player?.current?.trackId,
  )

  const query = new URLSearchParams(location.search).get('q') || ''
  const [category, setCategory] = useState('All')
  const [songs, setSongs] = useState([])
  const [albums, setAlbums] = useState([])
  const [artists, setArtists] = useState([])
  const [playlists, setPlaylists] = useState([])

  useEffect(() => {
    let active = true
    const runSearch = async () => {
      const trimmed = query.trim()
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
      } catch (e) {
        // Ignore search error
      }
    }
    runSearch()
    return () => {
      active = false
    }
  }, [query, dataProvider])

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

  const topArtist = artists[0]
  const topAlbum = !topArtist ? albums[0] : null
  const hasAny =
    songs.length > 0 ||
    albums.length > 0 ||
    artists.length > 0 ||
    playlists.length > 0

  return (
    <div className={classes.root}>
      <RaTitle title={query ? `Search: ${query}` : 'Search'} />

      <div className={classes.chips} role="tablist" aria-label="Search categories">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`${classes.chip} ${
              category === cat ? classes.chipActive : ''
            }`}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {!query.trim() ? (
        <div className={classes.emptyState}>
          <SearchIcon style={{ fontSize: 36, color: STUDIO_TOKENS.primary }} />
          <h2 className={classes.heading}>Search your library</h2>
          <p className={classes.songArtist}>
            Type in the search bar above to find songs, albums, artists, and
            playlists.
          </p>
        </div>
      ) : !hasAny ? (
        <div className={classes.emptyState}>
          <h2 className={classes.heading}>No results for "{query}"</h2>
          <p className={classes.songArtist}>
            Try another keyword or check your spelling.
          </p>
        </div>
      ) : (
        <>
          {category === 'All' && (topArtist || topAlbum || songs.length > 0) && (
            <section className={classes.splitRow}>
              {(topArtist || topAlbum) && (
                <div className={classes.section}>
                  <h1 className={classes.heading}>Top Result</h1>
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
                        <h2 className={classes.topTitle}>{topArtist.name}</h2>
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
                        <h2 className={classes.topTitle}>{topAlbum.name}</h2>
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
                  <h2 className={classes.heading}>Songs</h2>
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
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {category === 'Songs' && songs.length > 0 && (
            <section className={classes.section}>
              <h2 className={classes.heading}>Songs</h2>
              <div className={classes.songList}>
                {songs.map((song) => (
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
                          currentTrackId === song.id
                            ? classes.songTitlePlaying
                            : ''
                        }`}
                      >
                        {song.title}
                      </p>
                      <p className={classes.songArtist}>{song.artist}</p>
                    </div>
                    <span className={classes.duration}>
                      {formatDuration(song.duration)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {(category === 'All' || category === 'Albums') && albums.length > 0 && (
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

          {(category === 'All' || category === 'Artists') &&
            artists.length > 0 && (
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

          {(category === 'All' || category === 'Playlists') &&
            playlists.length > 0 && (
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
        </>
      )}
    </div>
  )
}

export default SearchResults
