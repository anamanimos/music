// These defaults are only used in development mode. When bundled in the app,
// the __APP_CONFIG__ object is dynamically filled by the ServeIndex function,
// in the /server/app/serve_index.go
const defaultConfig = {
  version: 'dev',
  firstTime: false,
  baseURL: '',
  variousArtistsId: '63sqASlAfjbGMuLP4JhnZU', // See consts.VariousArtistsID in consts.go
  // Login backgrounds from https://unsplash.com/collections/1065384/music-wallpapers
  loginBackgroundURL: 'https://source.unsplash.com/collection/1065384/1600x900',
  maxSidebarPlaylists: 100,
  enableTranscodingConfig: true,
  enableDownloads: true,
  enableFavourites: true,
  losslessFormats: 'FLAC,WAV,ALAC,DSF',
  welcomeMessage: '',
  gaTrackingId: '',
  devActivityPanel: true,
  enableStarRating: true,
  defaultTheme: 'Navidrome Studio',
  defaultLanguage: '',
  defaultUIVolume: 100,
  uiSearchDebounceMs: 200,
  uiCoverArtSize: 600,
  uiAppendRemixers: true,
  enableUserEditing: true,
  enableArtworkUpload: true,
  enableSharing: true,
  shareURL: '',
  defaultDownloadableShare: true,
  devSidebarPlaylists: true,
  lastFMEnabled: true,
  listenBrainzEnabled: true,
  enableExternalServices: true,
  enableCoverAnimation: true,
  pidAlbum: 'musicbrainz_albumid|albumartistid,album,albumversion', // See consts.DefaultAlbumPID
  pidTrack: 'musicbrainz_trackid|albumid,discnumber,tracknumber,title', // See consts.DefaultTrackPID
  enableNowPlaying: true,
  playbackReportIntervalMs: 60000,
  devShowArtistPage: true,
  devUIShowConfig: true,
  devNewEventStream: false,
  enableReplayGain: true,
  enableQuickConnect: false,
  defaultDownsamplingFormat: 'opus',
  publicBaseUrl: '/share',
  separator: '/',
  enableInspect: true,
  pluginsEnabled: true,
}

let config

try {
  const appConfig = JSON.parse(window.__APP_CONFIG__)
  config = {
    ...defaultConfig,
    ...appConfig,
  }
} catch (e) {
  config = defaultConfig
}

export let shareInfo

try {
  shareInfo = JSON.parse(window.__SHARE_INFO__)
} catch (e) {
  shareInfo = null
}

/**
 * Fetches live server configuration from the Go boot endpoint when static assets
 * are served outside the embedded Go binary (e.g. via Apache reverse proxy).
 */
export async function loadRuntimeConfig() {
  if (typeof window.__APP_CONFIG__ === 'string') {
    return config
  }
  try {
    const resp = await fetch('/__navidrome_boot', { cache: 'no-store' })
    if (!resp.ok) return config
    const html = await resp.text()
    const match = html.match(/window\.__APP_CONFIG__\s*=\s*("(?:\\.|[^"\\])*")/)
    if (match) {
      const parsed = JSON.parse(JSON.parse(match[1]))
      Object.assign(config, parsed)
      if (!config.defaultTheme || config.defaultTheme === 'Dark') {
        config.defaultTheme = 'Navidrome Studio'
      }
    }
  } catch (e) {
    // Keep defaultConfig when offline or running in unit tests
  }
  return config
}

export default config
