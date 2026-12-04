---
name: "Navidrome Studio"
description: "A sleek, high-contrast dark-mode music streaming design system with vibrant orange accents for a self-hosted Navidrome server."
---

## Overview

Navidrome Studio is a modern, high-contrast dark-mode design system built for a desktop-first, self-hosted music streaming web application. Inspired by the clarity of contemporary streaming players, it pairs deep near-black surfaces with a single vibrant orange accent (`#FF6600`) so album artwork remains the undisputed visual focal point. The personality is focused, tactile, and audiophile-grade—clean geometric typography, generous spacing, and crisp interactive feedback without visual clutter or decorative gradients.

## Colors

The palette is anchored in deep neutral blacks (`#0A0A0A` to `#1A1A1A`) to eliminate halation and let album covers pop. A single vibrant orange (`#FF6600`) drives primary actions, active navigation states, playback progress, and hover highlights.

- **Background & Surfaces:** `#0A0A0A` forms the main canvas, `#121212` defines structural panels (sidebar, top bar, now-playing dock), and `#1A1A1A` elevates interactive cards and popovers.
- **Primary Accent:** `#FF6600` (`primary`) with `#0A0A0A` (`on-primary`) for high-contrast button labels and play icons.
- **Typography Roles:** `#FFFFFF` (`on-surface`) for primary headings and track titles, `#A3A3A3` (`on-surface-variant`) for artist names, timestamps, and metadata.

```yaml
colors:
  primary: "#FF6600"
  on-primary: "#0A0A0A"
  primary-hover: "#FF8C56"
  primary-muted: "#360F00"
  background: "#0A0A0A"
  on-background: "#FFFFFF"
  surface: "#121212"
  on-surface: "#FFFFFF"
  on-surface-variant: "#A3A3A3"
  surface-container: "#1A1A1A"
  on-surface-container: "#FFFFFF"
  surface-container-high: "#242424"
  outline: "#2A2A2A"
  outline-variant: "#3D3D3D"
  success: "#22C55E"
  on-success: "#0A0A0A"
  error: "#EF4444"
  on-error: "#1C1C1C"
  warning: "#F59E0B"
  on-warning: "#0A0A0A"
```

## Typography

A geometric sans-serif hierarchy led by **Plus Jakarta Sans** for expressive, tight-tracked headings and **Instrument Sans** for crisp, legible track lists, metadata, and controls. **Spline Sans Mono** handles tabular timestamps and bitrate/format indicators.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 48px
    fontWeight: 800
    lineHeight: 56px
    letterSpacing: -1.2px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 32px
    fontWeight: 800
    lineHeight: 38px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.6px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.4px
  headline-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  title-sm:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Designed for a 1440px desktop viewport with a persistent 3-part shell: a fixed 240px left navigation sidebar, a fluid central workspace with a sticky 64px top bar, a collapsible 320px right Now Playing queue panel, and a fixed 88px bottom playback bar. A strict 4px/8px spacing scale governs all internal padding and grid gutters.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on tonal surface stepping (`#0A0A0A` -> `#121212` -> `#1A1A1A` -> `#242424`) paired with subtle `1px` hairline borders (`#2A2A2A`) only where panels meet. Elevated play buttons and active controls use a soft ambient shadow with a subtle orange glow (`0 8px 24px rgba(255, 102, 0, 0.25)`) on hover. Avoid heavy gradients—only a subtle dark-to-black vertical fade is permitted behind hero headers.

## Shapes

Cards and elevated containers use a comfortable `12px` (`md`) corner radius. Inner album thumbnails step down to `8px` (`DEFAULT`). Play buttons, search inputs, category chips, and artist avatars are fully rounded (`9999px` / `full`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel immediate and tactile. Hovering a media card reveals its circular orange play button with a crisp upward slide and opacity fade (`200ms`). Button presses and nav transitions resolve in `120ms`. Nothing loops or animates purely for decoration.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  card-reveal:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  panel-toggle:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Copy is concise, direct, and music-focused. Navigation items and section headings use Title Case (`Good Evening`, `Recently Played`, `Made For You`), while secondary metadata and actions use sentence case (`24 songs • 1 hr 38 min`, `Sign in to your server`). Track durations, play counts, and years always use `tabular-nums`. Empty or offline states offer a single clear recovery action.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
