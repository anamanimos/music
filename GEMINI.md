# Navidrome Studio Default UI Rules

For any future feature additions, UI changes, bug fixes, or new pages in this workspace (`D:/laragon/www/music`), **Navidrome Studio** MUST remain the default appearance and design system.

Reference specification: `D:/laragon/www/music/docs/navidrome_design_system.md`

## Mandatory Design System Defaults

1. **Default Theme**:
   - `Navidrome Studio` (`NavidromeStudioTheme` in `navidrome/ui/src/themes/navidromeStudio.js`) must remain the default theme in `ui/src/config.js`, `ui/src/themes/useCurrentTheme.js`, `ui/src/reducers/themeReducer.js`, and `runtime/navidrome.toml` (`DefaultTheme = "Navidrome Studio"`).
   - Never revert the default theme back to upstream `Dark` or `Light`.

2. **Color Tokens**:
   - Background canvas: `#0A0A0A`
   - Structural surfaces (sidebar, sticky top bar, now-playing dock/panel): `#121212`
   - Elevated interactive cards / inputs / popovers: `#1A1A1A` (hover `#242424`)
   - Hairline borders / dividers: `1px solid #2A2A2A` (`#3D3D3D` on hover)
   - Primary accent: `#FF6600` (hover `#FF8C56`, muted badge `#360F00`, on-primary `#0A0A0A`)
   - Typography: `#FFFFFF` (primary), `#A3A3A3` (secondary metadata)
   - Status: success `#22C55E`, error `#EF4444`, warning `#F59E0B`

3. **Typography & Shapes**:
   - Headings/Display: `Plus Jakarta Sans`
   - Body/UI/Labels: `Instrument Sans`
   - Durations, track numbers, bitrates, and server host badges: `Spline Sans Mono` with `font-variant-numeric: tabular-nums`
   - Corners: `12px` for cards/containers, `8px` for inner thumbnails/inputs, `9999px` (pill/circle) for play buttons, search inputs, filter chips, and artist avatars.

4. **Shell & Navigation**:
   - Maintain the 3-column desktop workspace in `ui/src/layout/`: fixed `240px` left sidebar (`Menu.jsx`), fluid center column with sticky `64px` top bar (`AppBar.jsx`), collapsible `320px` right Now Playing & Queue panel (`NowPlayingQueuePanel.jsx`), and `#121212` / `#FF6600` bottom player bar (`navidromeStudio.css.js`).
   - `/` must continue routing to `Home` (`ui/src/home/Home.jsx`), top-bar search must route to `/search` (`ui/src/search/SearchResults.jsx`), and YouTube search must remain separated on `/ysearch` (`ui/src/ysearch/YSearch.jsx`).
   - Keep `Login.jsx` styled with the centered `#1A1A1A` Studio card, `#0A0A0A` canvas, `#FF6600` equalizer badge, and `#FF6600` pill action button.

5. **Build & Deployment on `music.test`**:
   - Whenever UI files under `navidrome/ui` are modified, rebuild `navidrome/ui/build` (`npm run build` using Node `D:\laragon\bin\nodejs\node-v20.19.4-win-x64`) so `http://music.test/` immediately reflects the updated Navidrome Studio UI via Apache (`01-music.test.conf`).
   - Preserve `loadRuntimeConfig()` in `ui/src/config.js` and `ui/src/index.jsx` so static UI serving via Apache continues receiving live backend config (`firstTime`, `version`, feature flags) from `/__navidrome_boot`.
