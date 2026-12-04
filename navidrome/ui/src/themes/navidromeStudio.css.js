const stylesheet = `
.react-jinke-music-player-main .music-player-panel {
  background-color: #121212 !important;
  border-top: 1px solid #2A2A2A !important;
  color: #FFFFFF !important;
  box-shadow: none !important;
}

.react-jinke-music-player-main .music-player-panel .panel-content .img-content {
  border-radius: 8px !important;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5) !important;
}

.react-jinke-music-player-main .music-player-panel .panel-content .progress-bar-content .audio-title,
.react-jinke-music-player-main .music-player-panel .panel-content .progress-bar-content .audio-title a {
  font-family: "Instrument Sans", sans-serif !important;
  font-weight: 600 !important;
  color: #FFFFFF !important;
}

.react-jinke-music-player-main .music-player-panel .panel-content .progress-bar-content .current-time,
.react-jinke-music-player-main .music-player-panel .panel-content .progress-bar-content .duration {
  font-family: "Spline Sans Mono", monospace !important;
  font-variant-numeric: tabular-nums !important;
  font-size: 12px !important;
  color: #A3A3A3 !important;
}

.react-jinke-music-player-main .rc-slider-rail,
.sound-operation .rc-slider-rail {
  background-color: #242424 !important;
  height: 6px !important;
  border-radius: 9999px !important;
}

.react-jinke-music-player-main .rc-slider-track,
.sound-operation .rc-slider-track {
  background-color: #FF6600 !important;
  height: 6px !important;
  border-radius: 9999px !important;
}

.react-jinke-music-player-main .rc-slider-handle,
.sound-operation .rc-slider-handle {
  background-color: #FF6600 !important;
  border: 2px solid #FF6600 !important;
  width: 12px !important;
  height: 12px !important;
  margin-top: -3px !important;
}

.react-jinke-music-player-main .rc-slider-handle:hover,
.react-jinke-music-player-main .rc-slider-handle:active,
.sound-operation .rc-slider-handle:hover,
.sound-operation .rc-slider-handle:active {
  box-shadow: 0 0 0 4px rgba(255, 102, 0, 0.25) !important;
}

.react-jinke-music-player-main .music-player-panel .panel-content .player-content .play-btn {
  background-color: #FF6600 !important;
  color: #0A0A0A !important;
  border-radius: 9999px !important;
  width: 40px !important;
  height: 40px !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  box-shadow: 0 6px 18px rgba(255, 102, 0, 0.28) !important;
  transition: transform 120ms ease-out, background-color 120ms ease-out !important;
}

.react-jinke-music-player-main .music-player-panel .panel-content .player-content .play-btn:hover {
  background-color: #FF8C56 !important;
  transform: scale(1.05);
}

.react-jinke-music-player-main .music-player-panel .panel-content .player-content .play-btn svg {
  color: #0A0A0A !important;
}

.react-jinke-music-player-main svg {
  color: #A3A3A3;
  transition: color 120ms ease-out;
}

.react-jinke-music-player-main svg:active,
.react-jinke-music-player-main svg:hover {
  color: #FF6600 !important;
}

.react-jinke-music-player-main .music-player-panel .panel-content .player-content .loop-btn.active svg,
.react-jinke-music-player-main .music-player-panel .panel-content .player-content .shuffle-btn.active svg {
  color: #FF6600 !important;
}

.react-jinke-music-player-main .audio-lists-panel {
  background-color: #121212 !important;
  border: 1px solid #2A2A2A !important;
  border-radius: 12px !important;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.75) !important;
}

.react-jinke-music-player-main .audio-lists-panel-header {
  border-bottom: 1px solid #2A2A2A !important;
}

.react-jinke-music-player-main .audio-lists-panel-content .audio-item {
  background-color: transparent !important;
  border-bottom: 1px solid rgba(42, 42, 42, 0.45) !important;
}

.react-jinke-music-player-main .audio-lists-panel-content .audio-item:hover {
  background-color: #1A1A1A !important;
}

.react-jinke-music-player-main .audio-item.playing,
.react-jinke-music-player-main .audio-item.playing svg,
.react-jinke-music-player-main .audio-item.playing .player-singer,
.audio-lists-panel-content .audio-item.playing,
.audio-lists-panel-content .audio-item.playing svg {
  color: #FF6600 !important;
}

.audio-lists-panel-content .audio-item:active .group:not([class=".player-delete"]) svg,
.audio-lists-panel-content .audio-item:hover .group:not([class=".player-delete"]) svg {
  color: #FF6600 !important;
}

.react-jinke-music-player-main ::-webkit-scrollbar-thumb {
  background-color: #2A2A2A;
  border-radius: 9999px;
}

.react-jinke-music-player-main .music-player-controller {
  background-color: #FF6600 !important;
  color: #0A0A0A !important;
  border: 1px solid #FF8C56 !important;
  box-shadow: 0 8px 24px rgba(255, 102, 0, 0.3) !important;
}

.react-jinke-music-player-main .music-player-controller svg {
  color: #0A0A0A !important;
}
`

export default stylesheet
