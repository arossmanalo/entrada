---
name: Entrada
description: Event check-in, raffle and activities, set as a midnight hardware gallery after the Apple style reference, with a main screen built as a stage backdrop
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

The main screen is the exception, on purpose: it hangs behind a party in front of hundreds of people, so it is a **stage set** rather than an interface. See Layout, Main screen.

There are two rooms:
- **The host's admin:** black ground, charcoal panels, Apple Blue (#0071e3) for the main button and the selected choice, Electric Link (#2997ff) for links.
- **The event's room** (main screen, raffle, entrance sign, guest phones): the entrance sign and phones keep the black stage and charcoal panels, with the **event's main colour** taking Apple Blue's place as the one accent.

**Key characteristics:**
- Black, charcoal, near-white. No gradients, no glow, no lighting effects off the main screen.
- One accent per room, used for the thing that matters now.
- Inter everywhere, weight 600 for headings, tracked slightly tight. The event's own font is for the event's name, and for headlines and names on the main screen.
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
`onStage()` fixes the stage at black with #1d1d1f panels whatever the event saved, then lifts the event's main colour toward white until it reads at 4.5:1 on black. `deriveTheme` builds the `--ev-*` properties from that. Stage text is neutral Porcelain; only text on the event's colour takes a tint.

The main screen uses `onSet()` instead: a near-black card with a trace of the event's main colour (4.5%), tiles with 20%, and lettering lifted until it reads at 5:1. The sequins keep the colours as saved, so a red event has a red wall, not a pink one.

The theme editor offers only the main colour, the accent (confetti and highlights) and the font.

### Named Rules
**The One Accent Rule.** Each room has one colour besides black, charcoal and white. In the admin it is Apple Blue; in the event's room it is the event's main colour: the number in its name, the newest arrival, the leading poll bar, the winner, the right quiz answer, buttons on guest phones.

**The Two Rooms Rule.** Apple Blue never reaches a guest or the main screen, and event colours never reach the admin.

## Typography

**Inter Variable** (self-hosted through @fontsource-variable/inter, optical sizes on) for everything. Headings 600 at -0.015em; body 17px (1.0625rem) at 1.47 and -0.022em. Labels and table headers are sentence case at 0.875rem 600. Counts use tabular figures.

**The event's font** (one of the curated Google Fonts, Bodoni Moda among them) is set on the event's name everywhere, and on the main screen also on what is read at headline size: questions, prizes, guests' names and winners. Answers, counts, addresses and captions are always Inter.

### Hierarchy (main screen)
Sizes are in `--u`, one hundredth of the width of the largest 16:9 picture the screen can hold, so a laptop, a projector and the preview show the same composition.
- **Monument:** the event's name, a welcome, a winner, a countdown. Each fills its box (`FitText`), breaking lines where that makes the letters largest.
- **Headline:** questions and prizes, in a box 12.5u tall.
- **Supporting:** answers, options and team names, 2 to 3.4u.
- **Caption:** 1.7 to 2u: date and venue, latest names, vote counts, addresses.

## Layout

**Main screen.** One set stays up all evening (`StageSet`): a wall of sequins in the event's colours, turning slowly as if in a draught, and in front of it a black evening card with a double frame and a diamond at each corner. Only the card's contents change, so switching activities never blanks the room.
- **Arrivals** is the title card: the event's name as large as the card allows, with a number in it ("50th") set in foil at monument size. The count and latest names sit in one lower corner, the check-in code in the other, the date and venue between them.
- **Everything else** widens the card and moves the event's name to a plate in the frame's top edge. A scene is a headline, the ornament rule, what the room is watching, and a foot saying how to join in.
- **Each new guest** gets the card: "Welcome" and their first name in foil for about 3.6 seconds, while a gust crosses the sequins.

**Raffle.** Plays on the same card: the prize, then the reveal, then the winner's name in foil.

**Guest pages and the entrance sign.** Black stage. Guest pages are a single 30rem column under the event name, with charcoal panels, pill inputs and pill buttons in the event's colour. The sign puts the event name, the headline and numbered steps at left and the code on white at right.

**Admin.** A 76px graphite strip down the left (a top row under 720px), beside the page. Inside an event: the head, then a sticky section bar of pill zones and tabs. The Overview leads with the main screen as a black tile with a keyline, guests and raffle beside it. The Main screen desk shows a live copy of the room's screen beside the "On screen now" tile. Spacing is the 4px scale (4 to 64). Breakpoints: 640, 720, 960, 1200px.

## Elevation & Depth

Flat. Charcoal on black does the separating; a black tile on black takes a 1px #282828 keyline. The main screen's card lies flat on the wall. Only things that float (dialogs, menus, dropdowns, the date picker, toasts) take the float shadow, a Steel keyline plus one soft drop, under a 66% black scrim for dialogs.

## Shapes

28px on panels, tiles, dialogs and event rows; 10px on checkboxes, strip items, notices and text areas; pills on every button, tag and single-line input. The main screen's card and tiles are square, with diamonds for corners, rules and answer letters.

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
- **Rolling counts** over 600ms; **write-in** on main screen headlines, a single wipe.
- **Sliding highlight** in button groups over 240ms.
- **Hold to act** for undoing a check-in, 800ms, with a confirm dialog for keyboard users.
- **Loading** shapes in the layout of what's coming; **toasts** slide up and leave after 3 seconds.
- **Poll bars** fill over 600ms.
- **The sequin wall** is the one ambient motion. It runs at 30 frames a second, paints only what shows around the card, and stands still under reduced motion.

## Do's and Don'ts

### Do:
- **Do** keep each room to one accent and use it for what matters now.
- **Do** separate surfaces by tone: charcoal on black.
- **Do** keep targets at least 44px, 52px on guest phones.
- **Do** keep transitions at 150 to 250ms ease-out, except the number and bar motions above.

### Don't:
- **Don't** fill a section or card with Apple Blue or the event's colour; the main screen's card is black.
- **Don't** use gradients, glows, glass blur or texture anywhere but the main screen, and there only as sequins and foil. Never on small text.
- **Don't** put a shadow on a resting panel, or frame a panel inside another.
- **Don't** set answers, counts, addresses or captions in the event's font.
- **Don't** use weights above 600 or uppercase tracked labels.
