---
name: Entrada
description: Event check-in, raffle and activities, set as a midnight hardware gallery after the Apple style reference, with a retro sunburst stage as its main screen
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
  gold-script-number:
    fontFamily: "Archivo Black, sans-serif"
    fontWeight: 400
    lineHeight: 1
  gold-script-name:
    fontFamily: "Gupter, Crimson Pro Variable, serif"
    fontWeight: 400
    lineHeight: 1.02
    letterSpacing: "0.09em"
  gold-script-text:
    fontFamily: "Crimson Pro Variable, Crimson Pro, serif"
    fontWeight: 400
  gold-script-handwriting:
    fontFamily: "Herr Von Muellerhoff, cursive"
    fontWeight: 400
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

The main screen is the exception, on purpose: it hangs behind a party in front of hundreds of people, so it is a **retro black and gold sunburst stage** rather than an interface. See Layout, Main screen. An event can choose a second design for it, **Gold script**; the notes on the main screen are about the sunburst unless they say otherwise. Everything else in the app is shared.

There are two rooms:
- **The host's admin:** black ground, charcoal panels, Apple Blue (#0071e3) for the main button and the selected choice, Electric Link (#2997ff) for links.
- **The event's room** (main screen, raffle, entrance sign, guest phones): the phones keep the black stage and charcoal panels, with the **event's main colour** taking Apple Blue's place as the one accent.

**Key characteristics:**
- Black, charcoal, near-white. No gradients, no glow, no lighting effects off the main screen and the entrance sign.
- One accent per room, used for the thing that matters now.
- Inter everywhere, weight 600 for headings, tracked slightly tight. The event's own font is for the event's name on phones; the main screen and the entrance sign have the design's own lettering.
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

The main screen uses `onSet()` instead. `metalFor()` turns the event's main colour into a metal, and every tint on the stage is that metal lighter or darker: the rays, the number, the near-black room, the tiles. Lettering is lifted until it reads at 5:1. The sun alone keeps its own colour (see The Gold Sun Rule).

The theme editor offers only the main colour, the accent (confetti and highlights) and the font.

### Named Rules
**The One Accent Rule.** Each room has one colour besides black, charcoal and white. In the admin it is Apple Blue; in the event's room it is the event's main colour: the number in its name, the newest arrival, the leading poll bar, the winner, the right quiz answer, buttons on guest phones.

**The Two Rooms Rule.** Apple Blue never reaches a guest or the main screen, and event colours never reach the admin.

## Typography

**Inter Variable** (self-hosted through @fontsource-variable/inter, optical sizes on) for everything. Headings 600 at -0.015em; body 17px (1.0625rem) at 1.47 and -0.022em. Labels and table headers are sentence case at 0.875rem 600. Counts use tabular figures.

**The event's font** (one of the curated Google Fonts, Bodoni Moda among them) is set on the event's name on guests' phones.

**Righteous** (self-hosted through @fontsource/righteous, one weight, 400) is the main screen's lettering whatever the event's font, because the 3D number and the sunburst are drawn to match it. It sets what is read at headline size: the event's name, questions, prizes, guests' names, winners, counts and the raffle draws. Answers, addresses and captions stay in Inter.

**Gold script** has its own four, all self-hosted: **Archivo Black** for the solid numbers, **Gupter** for names and headlines, **Crimson Pro** for everything else, and **Herr Von Muellerhoff** for the gold handwriting.

### Hierarchy (main screen)
Sizes are in `--u`, one hundredth of the width of the largest 16:9 picture the screen can hold, so a laptop, a projector and the preview show the same composition.
- **Monument:** the event's name, a welcome, a winner, a countdown. Each fills its box (`FitText`), breaking lines where that makes the letters largest.
- **Headline:** questions, in a box 12u tall.
- **Supporting:** answers, options and team names, 2 to 3.4u.
- **Caption:** 1.7 to 2u: date and venue, latest names, vote counts, addresses.

## Layout

**Main screen.** One stage stays up all evening (`StageSet`): a retro sunburst, with a warm sun standing on a polished floor, rays of the event's metal turning slowly behind it, and everything mirrored below. Words stand straight on the stage; there is no card, frame or panel around them. The light moves between four views, and each scene picks one:
- **Title** (arrivals): the sun in the middle with the event's number standing in front of it in 3D, black enamel set into polished metal. The event's name, date and place are at the lower left, the count and check-in code at the lower right. An event with no number in its name gets the name itself, large, in the show view.
- **Side** (polls, quiz, trivia questions, bingo): the sun moves to the right and the words keep to a column at the left. The sun shows the seconds left, the question's number or the ball just called, in near-black, and the check-in code sits under it.
- **Show** (raffle, draws, the guest answering a trivia question, teams, timer, photos, a guest's welcome): the lights go down to a sunset, so a line can cross the whole stage and still be read. The photo wall runs to the screen's edges.
- **Triumph** (a winner, a right trivia answer): the sun rises, large, behind the name or behind the draw that found it.

A trivia question strikes the stage with one flash of light, once per question and never repeated, because flicker can trigger seizures. The guest's name holds still through the verdict: right, the sun rises; wrong, the rays go out one after another and the name dims. Both also say so in a word and an icon.

**The Gold Sun Rule.** The sun is always warm gold, whatever the event's colour, so a red event never reads as a Rising Sun flag.

Where the graphics card can't draw it, a flat sunburst in the same colours and places stands in.

**Gold script.** The second design, after the welcome sign for Rosalie's 50th: a plain charcoal wall (`#3d3b39`), solid warm-white lettering standing off it, one word of gold handwriting laid over that, and gold dust, beads and balloons in the air. It uses the same scenes and the same four views; `useStageDesign()` tells a scene which design is up, and `script/ScriptScenes.css` lays the scenes out on the wall.
- **Title:** the event's number with the number in gold words up its side, and the rest of the name, the day and the host's own line (`theme.line`) beside it. No time and no place. The host picks between two (`theme.number`): the number in deep gold at the left, running off the top edge, with its word in a paler gold, so it is an emblem and not the first word of "50 Rosalie's Birthday"; or in white at the right, after the name, where it reads on from it and keeps its ending ("th"), small and level with its top. White at the left is never used.
- **Side:** ruled rows at the left, and `ScriptFigure` at the right: one number or answer letter too large for the screen, with a gold word up its side saying what it counts.
- **Show and triumph:** a solid name (`StageName`) with a gold word crossing its foot: welcome, first, correct, congratulations. Balloons rise only in triumph.
- **Rows are ruled, never boxed.** Gold is for handwriting, choice letters and the leading bar; small text stays white, in italics where it is an aside.
- **Nothing is worked out in 3D while it plays.** The letters, gold words, beads and balloons are pictures rendered ahead of time by `docs/event-designs/source/gold-script/make.mjs`, so a weak laptop shows the same thing. The gold ones are stored without colour and take the event's metal in the browser (`gild.ts`). A letter without a picture, or one still loading, shows as plain lettering in the same place. A new gold word needs its picture made first.
- **Movement:** gold words write themselves, a light passes over them now and then, dust drifts, and beads glide to new places between scenes. A countdown lets the dust settle.

**The draws.** Each of the 17 raffle draws is a solid 3D object standing on that stage, lit from the same side and mirrored in the same floor, in five finishes only: the event's metal polished and brushed, black lacquer, ivory, dark enamel and clear glass. Names on them are in Righteous, black on ivory or metal on black. The draw is its own result screen: its last picture stays up, comes to rest, and the prize appears beneath it. So every draw ends in a picture no other draw has (a golden ticket, a hand of cards, a planet in its rings), with the winner's name as the only name in it, clear of the lower third where the prize goes; `resultHeight` in `room.ts` gives the height. Winners with no draw to show (after a reload, a no-show, reduced motion, no 3D) stand in lettering alone. A longer draw goes on for more rounds, turns or near misses; it never plays in slow motion. New draws are built with the shared room in `src/features/raffle/animations/room`, move only by the time they are given, and must work with one name in the draw. What differs between main screen designs (lettering, emblem, finishes, light, floor) is in `room/looks.ts`; a draw takes it from there and never names a design.

**Everyone is in the draw.** The eleven draws with names on them open with a roll call (`withRollCall` in `draws/index.ts`): every checked-in guest's name on one plate each, all the same size, cleared in up to five quick waves while the ones left grow into the room. It takes at most a third or so of the draw's own seconds, so nothing runs longer. The winner stands at a random place among the others and nothing marks them. A draw that already shows everybody skips it. The other six never show a name but the winner's.

**What the draws sound like.** Every draw writes its own sounds while it is set up (`room.cue`), at the seconds things happen: a peg passing, a pane breaking, a key landing. They are made from waves and noise in `src/features/raffle/audio`, so there are no sound files, and all share one ending: a boom and a chord as the winner is shown. A sound never gives the winner away early. Nothing about sound shows on the main screen: one switch in Raffle prizes, kept with the event, turns it on and off there from any device. A browser lets a page be heard when it is opened by a click in the admin (`openMainScreen`); one opened or reloaded any other way is silent until it is clicked once, and a line beside the switch says so. The admin's live preview never plays.

**Guest pages.** Black stage: a single 30rem column under the event name, with charcoal panels, pill inputs and pill buttons in the event's colour.

**The entrance sign.** It stands on the same set as the main screen, in whichever design the event has, with two views of its own (`sign` and `sign-tall`). On the sunburst the code stands in front of the sun, where the event's number stands on the main screen. On gold script the number keeps its side of the charcoal wall and the code hangs under the name, whichever side the number is on. The code is always on plain white with a quiet margin, and it is the largest thing guests need to reach; "Scan to check in" and three numbered steps come next. Screens up to 3:4 and A4 paper get the upright layout. Paper has the flat sunburst in place of the 3D light, no beads, and nothing moving.

**Admin.** A 76px graphite strip down the left (a top row under 720px), beside the page. Inside an event: the head, then a sticky section bar of pill zones and tabs. The Overview leads with the live main screen in a black tile with a keyline, guests and raffle beside it; a phone leaves the live picture to the Main screen desk. The Main screen desk shows a live copy of the room's screen beside the "On screen now" tile. Spacing is the 4px scale (4 to 64). Breakpoints: 640, 720, 960, 1200px.

## Elevation & Depth

Flat. Charcoal on black does the separating; a black tile on black takes a 1px #282828 keyline. The main screen's depth is all in the picture: the number, the sun and their reflections. Words lie flat on it, with no shadows. Only things that float (dialogs, menus, dropdowns, the date picker, toasts) take the float shadow, a Steel keyline plus one soft drop, under a 66% black scrim for dialogs.

## Shapes

28px on panels, tiles, dialogs and event rows; 10px on strip items, notices, choice cards and text areas; 5px on checkboxes, which 10px would round into radio buttons; pills on every button, filter, tag and single-line input. The main screen's few tiles (quiz answers, photos) are square; its round shapes are the sun and the called bingo numbers.

## Components

### Buttons
Pills, at least 44px tall (52px on guest phones). **Primary:** Apple Blue with white text, one per view. **Secondary:** carbon with a Steel keyline. **Danger:** red text, red outline. **Quiet:** no fill until hover. **Focus:** a 3px Electric Link ring at 60%. On event screens the primary is the event's main colour with its computed readable text.

### Panels
Carbon, 28px corners, 24px padding, no border, no shadow. Everything the host runs (prizes, polls, awards, quizzes, bingo games, teams) is a `panel-list`: one panel per item.

### Inputs
Carbon pills, 44px tall (52px on guest phones), 1px Slate outline; focus adds the blue ring. Dropdowns and the date picker are our own floating panels.

### Choices
A state with consequences (event status, Q&A, the survey) is a row of `ChoiceCards`: name, one line saying what it does, a blue outline and soft blue fill on the chosen one. A plain filter or preset is a pill. Green means live or on the main screen, yellow means closed or a no-show.

### Navigation
- **Strip:** graphite, full height, with the logo tile, Events and Jump to, and sign out at the foot.
- **Jump to:** Ctrl+K (Cmd+K) floating search over every page and event.
- **Section bar:** zones as pills with a white highlight that slides to the current one; the zone's pages as tabs beneath. On a phone both rows scroll sideways to the screen's edges and bring the current page into view.

### Print
The event report prints as dark ink on white by turning the tokens over in its print styles.

### Theme presets
Forest ledger, Night gala, Fiesta, Campus blue, Seaside, Arcade, and **Rosalie at 50**: the gold (#a8812e), pale gold (#f1dfa8) and Bodoni Moda of the invitation site rosalie-at-50.vercel.app.

### Motion details
Each one explains a change; reduced motion shows the end state at once.
- **Rolling counts** over 600ms.
- **Sliding highlight** in button groups over 240ms.
- **Hold to act** for undoing a check-in, 800ms, with a confirm dialog for keyboard users.
- **Loading** shapes in the layout of what's coming; **toasts** slide up and leave after 3 seconds.
- **Poll bars** fill over 600ms.
- **Changing scenes** on the main screen: the old words leave in 380ms, the sun glides to its new place over 1100ms and the new words follow it in. The stage itself never blanks. Scene changes go through `SceneSwitch`.
- **Welcomes** queue (`arrivalQueue.ts`): each guest holds the stage for 4 seconds, in the order they arrived, and the lights stay down until the last one. Only guests who check in while the arrivals are on screen are greeted; changing the screen ends the queue.
- **Countdowns** put the rays out one by one. A new guest or a winner sends one flare out along them.
- **A raffle draw** announces the prize for 2.4 seconds, then plays for the length the host picks when drawing, 8 to 60 seconds (12 unless changed). A draw the host stops leaves the stage like any other scene. Reduced motion shows the name with no draw. Without 3D graphics, names change in place, slower and slower, for the same time.
- **The stage light** is the one ambient motion: rays turning slowly, and a highlight gliding over the number. It paints at 30 frames a second (every frame while gliding) and stands still under reduced motion.

## Do's and Don'ts

### Do:
- **Do** keep each room to one accent and use it for what matters now.
- **Do** separate surfaces by tone: charcoal on black.
- **Do** keep targets at least 44px, 52px on guest phones.
- **Do** keep transitions at 150 to 250ms ease-out, except the number, bar and main screen motions above.

### Don't:
- **Don't** fill a section or card with Apple Blue or the event's colour.
- **Don't** use gradients, glows, glass blur or texture anywhere but the main screen, and there only as light on the stage. Never on lettering.
- **Don't** put a shadow on a resting panel, or frame a panel inside another.
- **Don't** set answers, addresses or captions in the event's font or in Righteous.
- **Don't** use weights above 600 or uppercase tracked labels.
