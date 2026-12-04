# Navidrome Studio Default UI Rules

All frontend changes in this repository must follow **Navidrome Studio** as the default UI and design system (`D:/laragon/www/music/docs/navidrome_design_system.md` and `D:/laragon/www/music/GEMINI.md`):

- Keep `NavidromeStudioTheme` (`ui/src/themes/navidromeStudio.js`) as the default theme across `ui/src/config.js`, `ui/src/themes/useCurrentTheme.js`, and `ui/src/reducers/themeReducer.js`.
- Use the `#0A0A0A` / `#121212` / `#1A1A1A` / `#242424` dark surface hierarchy, `1px solid #2A2A2A` borders, and `#FF6600` primary accent (`#0A0A0A` on-primary).
- Use `Plus Jakarta Sans` for headings, `Instrument Sans` for body/labels, and `Spline Sans Mono` (`tabular-nums`) for timestamps and codec/format badges.
- Keep the Studio shell (`Menu.jsx`, `AppBar.jsx`, `NowPlayingQueuePanel.jsx`, `Layout.jsx`), `Login.jsx`, `Home.jsx`, and `SearchResults.jsx` consistent with Navidrome Studio for all new features and pages.
- Rebuild `ui/build` (`npm run build`) after any UI changes so `http://music.test/` serves the updated UI.
