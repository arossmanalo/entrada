---
name: Entrada
description: Event check-in, raffle and activities, set as a midnight hardware gallery after the Apple style reference
colors:
  ground: "#000000"
  band: "#0e0e0e"
  paper-0: "#1d1d1f"
  paper-1: "#272729"
  paper-2: "#333336"
  line: "#333336"
  line-strong: "#6e6e73"
  ink-1: "#f5f5f7"
  ink-2: "#c7c7cc"
  ink-3: "#86868b"
  accent: "#0071e3"
  accent-hover: "#0077ed"
  on-accent: "#ffffff"
  link: "#2997ff"
  danger: "#ff6961"
  warn: "#ffd500"
  ok: "#30d158"
  stage: "#000000"
  stage-panel: "#1d1d1f"
typography:
  display:
    fontFamily: "Inter Variable, Segoe UI, sans-serif"
    fontSize: "clamp(2.25rem, 5vw, 3.5rem)"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.015em"
  headline:
    fontFamily: "Inter Variable, Segoe UI, sans-serif"
    fontSize: "clamp(1.75rem, 3vw, 2.5rem)"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Inter Variable, Segoe UI, sans-serif"
    fontSize: "1.3125rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Inter Variable, Segoe UI, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.47
    letterSpacing: "-0.022em"
  label:
    fontFamily: "Inter Variable, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.43
  event-name:
    fontFamily: "the event's chosen font"
    fontWeight: 600
rounded:
  sm: "10px"
  md: "28px"
  pill: "999px"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "24px"
  s6: "32px"
  s7: "48px"
  s8: "64px"
components:
  button:
    backgroundColor: "{colors.paper-0}"
    textColor: "{colors.ink-1}"
    rounded: "{rounded.pill}"
    height: "44px"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.pill}"
    height: "44px"
  input:
    backgroundColor: "{colors.paper-0}"
    textColor: "{colors.ink-1}"
    rounded: "{rounded.pill}"
    height: "44px"
  panel:
    backgroundColor: "{colors.paper-0}"
    textColor: "{colors.ink-1}"
    rounded: "{rounded.md}"
    padding: "24px"
  strip:
    backgroundColor: "{colors.band}"
    width: "76px"
  dialog:
    backgroundColor: "{colors.paper-0}"
    rounded: "{rounded.md}"
    shadow: "0 0 0 1px #333336, 0 18px 48px rgb(0 0 0 / 0.6)"
---

# Design System: Entrada

## Overview

**Creative North Star: "Midnight hardware gallery"**, taken from the Apple style reference the client supplied. Every screen is a black room with charcoal panels set into it at 28px corners, near-white type, and one colour doing one job. The product is the exhibit; the room stays out of its way.

There are two rooms, built from the same parts:
- **The host's admin:** black ground, charcoal panels, Apple Blue (#0071e3) for the main button and the selected choice, Electric Link (#2997ff) for links.
- **The event's room** (main screen, raffle, entrance sign, guest phones): the same black stage and charcoal panels, with the **event's main colour** taking Apple Blue's place as the one accent.

**Key characteristics:**
- Black, charcoal, near-white. No gradients, no glow, no lighting effects.
- One accent per room, used for the thing that matters now.
- Inter everywhere, weight 600 for headings, tracked slightly tight. The event's own font appears only on the event's name.
- 28px corners on panels, tiles and dialogs; pills for every button and input.
- Flat. Panels separate from the black by their charcoal tone; floating things get a 1px keyline and one shadow.

## Colors

### Admin
- **Obsidian** (ground, #000): the page.
- **Graphite** (band, #0e0e0e): the strip down the left.
- **Carbon** (paper-0, #1d1d1f): panels, buttons, inputs, dialogs, event rows.
- **Wells** (paper-1, paper-2): hover fills, tags, loading shapes.
- **Steel and Slate** (line, line-strong): row rules and control outlines.
- **Ink** (ink-1 Porcelain, ink-2, ink-3 Ash): text, secondary text, hints.
- **Apple Blue** (accent): the main button of a view and the selected option. Never a section or card fill.
- **Electric Link** (link): links and the focus ring.
- **Status:** danger, warn (Optical Yellow) and ok, always with a word or icon.

### Event room
`onStage()` fixes the stage at black with #1d1d1f panels whatever the event saved, then lifts the event's main colour toward white until it reads at 4.5:1 on black. `deriveTheme` builds the `--ev-*` properties from that. Stage text is neutral Porcelain; only text on the event's colour takes a tint. The theme editor therefore offers only the main colour, the accent (confetti and highlights) and the font.

### Named Rules
**The One Accent Rule.** Each room has one colour besides black, charcoal and white. In the admin it is Apple Blue; in the event's room it is the event's main colour: the newest arrival, the leading poll bar, the winner, the right quiz answer, buttons on guest phones.

**The Two Rooms Rule.** Apple Blue never reaches a guest or the main screen, and event colours never reach the admin.

## Typography

**Inter Variable** (self-hosted through @fontsource-variable/inter, optical sizes on) for everything. Headings 600 at -0.015em; body 17px (1.0625rem) at 1.47 and -0.022em. Labels and table headers are sentence case at 0.875rem 600. Counts use tabular figures.

**The event's font** (one of the curated Google Fonts, Bodoni Moda among them) is set only on the event's name: the main screen poster, the top of guest pages, the entrance sign and the theme preview. Every count, question, name and caption is Inter, so nothing a guest must read is set in a display face.

### Hierarchy (main screen)
- **Exhibit:** the newest arrival up to 13% of the screen's height; a welcome and the winner up to 22%; a prize before its draw up to 26%; questions up to 6.5rem.
- **Poster:** the event name up to 9rem on arrivals and 4.5rem beside an activity; the count up to 12rem and 7rem.
- **Supporting:** earlier arrivals, poll options, team names, 1.4 to 4.5rem.
- **Caption:** 1 to 2rem: date and venue, "guests have arrived", "2 min ago", vote counts, addresses.

## Layout

**Main screen.** A poster beside a stage. The poster is a charcoal panel with 28px corners, inset from the screen's edge, holding the logo, the event name in the event's font, the date and venue, the count, and the check-in code on white. It takes 42% of the width on arrivals and 29% beside an activity; full-width scenes fold it into a band. The black stage beside it holds the one thing happening now. Each new guest gets the whole screen: "Welcome" and their first name in the event's colour on black, for about 3.6 seconds.

**Raffle.** The same poster and stage. Before a draw the poster takes the whole screen with the prize; once there is a winner the poster narrows and the winner's name fills the stage in the event's colour. During the reveal the poster steps away.

**Guest pages and the entrance sign.** Black stage. Guest pages are a single 30rem column under the event name, with charcoal panels, pill inputs and pill buttons in the event's colour. The sign puts the event name, the headline and numbered steps at left and the code on white at right.

**Admin.** A 76px graphite strip down the left (a top row under 720px), beside the page. Inside an event: the head, then a sticky section bar of pill zones and tabs. The Overview leads with the main screen as a black tile with a keyline, guests and raffle beside it. The Main screen desk shows a live copy of the room's screen beside the "On screen now" tile. Spacing is the 4px scale (4 to 64). Breakpoints: 640, 720, 960, 1200px.

## Elevation & Depth

Flat. Charcoal on black does the separating; a black tile on black takes a 1px #282828 keyline. Only things that float (dialogs, menus, dropdowns, the date picker, toasts) take the float shadow, a Steel keyline plus one soft drop, under a 66% black scrim for dialogs.

## Shapes

28px on panels, tiles, dialogs, event rows and the poster; 10px on checkboxes, strip items, notices and text areas; pills on every button, tag and single-line input.

## Components

### Buttons
Pills, at least 44px tall (52px on guest phones). **Primary:** Apple Blue with white text, one per view. **Secondary:** carbon with a Steel keyline. **Danger:** red text, red outline. **Quiet:** no fill until hover. **Focus:** a 3px Electric Link ring at 60%. On event screens the primary is the event's main colour with its computed readable text.

### Panels
Carbon, 28px corners, 24px padding, no border, no shadow.

### Inputs
Carbon pills, 44px tall (52px on guest phones), 1px Slate outline; focus adds the blue ring. Dropdowns and the date picker are our own floating panels.

### Navigation
- **Strip:** graphite, full height, with a white "E" tile, Events and Jump to, and sign out at the foot.
- **Jump to:** Ctrl+K (Cmd+K) floating search over every page and event.
- **Section bar:** zones as pills with a white highlight that slides to the current one; the zone's pages as tabs beneath.

### Theme presets
Forest ledger, Night gala, Fiesta, Campus blue, Seaside, Arcade, and **Rosalie at 50**: the gold (#a8812e), pale gold (#f1dfa8) and Bodoni Moda of the invitation site rosalie-at-50.vercel.app.

### Motion details
Each one explains a change; reduced motion shows the end state at once.
- **Rolling counts** over 600ms; **kinetic type** on the event name, questions, the newest arrival and the winner, whole line within 900ms.
- **Sliding highlight** in button groups over 240ms.
- **Hold to act** for undoing a check-in, 800ms, with a confirm dialog for keyboard users.
- **Loading** shapes in the layout of what's coming; **toasts** slide up and leave after 3 seconds.
- **Poll bars** fill over 600ms.

## Do's and Don'ts

### Do:
- **Do** keep each room to one accent and use it for what matters now.
- **Do** separate surfaces by tone: charcoal on black.
- **Do** keep targets at least 44px, 52px on guest phones.
- **Do** keep transitions at 150 to 250ms ease-out, except the number and bar motions above.

### Don't:
- **Don't** fill a section or card with Apple Blue or the event's colour; the poster is charcoal.
- **Don't** use gradients, glows, glass blur or lighting on the stage.
- **Don't** put a shadow on a resting panel, or frame a panel inside another.
- **Don't** set anything but the event's name in the event's font.
- **Don't** use weights above 600 or uppercase tracked labels.
