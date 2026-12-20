---
name: Entrada
description: Event check-in, raffle and activities, with a host app printed like a peso banknote
colors:
  ground: "#f1eee5"
  band: "#e8e2d2"
  paper-0: "#fbf9f3"
  paper-1: "#efeadd"
  paper-2: "#e3ddcc"
  line: "#d6cfbc"
  line-strong: "#a39a83"
  ink-1: "#1b2338"
  ink-2: "#353c51"
  ink-3: "#575c6b"
  accent-hover: "#2c3655"
  accent-soft: "#e2e5ee"
  on-accent: "#f6f3ea"
  zone-setup: "#c9961a"
  zone-setup-deep: "#86620f"
  zone-guests: "#4f8433"
  zone-activities: "#3a68ad"
  zone-results: "#7d4a78"
  zone-setup-soft: "#f6ecd0"
  zone-guests-soft: "#e3eed9"
  zone-activities-soft: "#dfe7f4"
  zone-results-soft: "#efe2ec"
  serial: "#353c51"
  danger: "#a8281f"
  danger-soft: "#f6e1dd"
  warn: "#7a5200"
  warn-soft: "#f6ecd2"
  ok: "#2f6b2a"
  ok-soft: "#e1eedb"
typography:
  display:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 800
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-strong:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: "0.01em"
  label:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: "0.08em"
  serial:
    fontFamily: "Martian Mono, ui-monospace, monospace"
    fontSize: "0.92em"
    fontWeight: 400
    letterSpacing: "0.02em"
    fontFeature: "tnum"
  guest-body:
    fontFamily: "Atkinson Hyperlegible, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: "3px"
  md: "6px"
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
    typography: "{typography.body-strong}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "44px"
  button-hover:
    backgroundColor: "{colors.paper-1}"
  button-primary:
    backgroundColor: "{colors.ink-1}"
    textColor: "{colors.on-accent}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-danger:
    backgroundColor: "{colors.paper-0}"
    textColor: "{colors.danger}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "44px"
  button-danger-hover:
    backgroundColor: "{colors.danger-soft}"
  button-quiet-hover:
    backgroundColor: "{colors.paper-1}"
  input:
    backgroundColor: "{colors.paper-0}"
    textColor: "{colors.ink-1}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
    height: "44px"
  tag:
    backgroundColor: "{colors.paper-2}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  tag-ok:
    backgroundColor: "{colors.ok-soft}"
    textColor: "{colors.ok}"
  tag-warn:
    backgroundColor: "{colors.warn-soft}"
    textColor: "{colors.warn}"
  rail:
    backgroundColor: "{colors.ink-1}"
    width: "15rem"
  rail-tab:
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "44px"
  framed-panel:
    backgroundColor: "{colors.paper-0}"
    textColor: "{colors.ink-1}"
    rounded: "{rounded.sm}"
    padding: "16px 24px"
  on-screen-chip:
    backgroundColor: "{colors.zone-activities}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "3px 8px"
  segmented-on:
    backgroundColor: "{colors.ink-1}"
    textColor: "{colors.on-accent}"
    height: "44px"
  dialog:
    backgroundColor: "{colors.paper-0}"
    textColor: "{colors.ink-1}"
    rounded: "{rounded.md}"
    padding: "24px"
    width: "min(640px, 100vw - 32px)"
---

# Design System: Entrada

## Overview

**Creative North Star: "Peso Banknote"**

The host app is printed like money. Ivory note paper is the ground, intaglio navy is the ink, and the event's work is split into four zones that each carry a denomination colour the way a peso note's value is coded by its colour. Counts and codes are set like a note's serial number: mono figures in ink. A fine engraved rosette (the guilloche) sits behind each page head, drawn as exact SVG geometry, never as an image. The result should read as a product worth paying for, steady and official, not as a grey admin template.

Density is working-desk dense: ruled ledger rows, hairline tables, framed panels with an inner rule like a note's border. Hierarchy comes from weight and case at a handful of sizes, not from boxes or colour. Surfaces are flat; the only shadow belongs to the dialog that truly floats.

The banknote belongs to the host only. Guest phones, the printed or displayed entrance sign and the projected main screen take each event's own colours and font. Guest reading text is always Atkinson Hyperlegible, so every age can read it on an older phone at large text sizes.

**Key Characteristics:**
- Ivory paper ground, navy ink, one denomination colour per zone.
- The current zone in full colour: the filled rail tab, the 6px rule under the page head and the engraved rosette.
- Counts and codes in Martian Mono, tabular, in ink.
- Flat, ruled, framed; 3px corners on nearly everything.
- Event-themed guest surfaces with a low-vision reading face.

## Colors

Warm ivory paper and blue-black intaglio ink, with four saturated denomination colours held back for zone cues. Red is kept for errors and danger alone.

### Primary
- **Intaglio Navy** (ink-1): the ink. Body text, the top bar, the full-height rail, primary buttons, the selected segment and the selected activity. The `--accent` token is an alias of it; `accent-hover` (a lifted navy) is its hover, `accent-soft` (a pale blue-grey wash) marks the live row and the "live" chip, and `on-accent` (warm off-white) is the text on navy.

### Secondary: denomination colours
One per zone of an event, each with a soft wash for selection and tinted fills.
- **Seal Gold** (zone-setup): Set up (Details, Theme). Also the rule under the events-list page head, the default edge on the current rail tab and the focus ring on navy. In the event pages the Set up zone uses the deeper Seal Gold Deep (zone-setup-deep), so the current tab carries white text like every other zone.
- **Note Green** (zone-guests): Guests (Guest list, Seating).
- **Intaglio Blue** (zone-activities): Activities (Main screen, raffle, polls, quiz and the rest). Also the "On screen" chip, the rosette on the events-list band, the text caret and the focus ring on paper.
- **Peso Mauve** (zone-results): Results (Dashboard, Survey, Export). After the 100-peso note; never red, which would read as an error.

### Tertiary
- **Serial Red** (serial): every count and code on paper: event numbers ("No. 0003"), the events total, the check-in tally, the ready-to-run counts.

### Neutral
- **Note Paper** (ground): the page.
- **Deep Band** (band): page heads, a deeper strip of the same paper.
- **Bright Stock** (paper-0): buttons, inputs, framed panels, dialogs and the hover of ledger rows.
- **Worn Stock** (paper-1): button and quiet-button hover.
- **Tag Stock** (paper-2): the neutral tag.
- **Hairline** (line): row rules, section rules and the inner rule of framed panels.
- **Strong Hairline** (line-strong): input and segmented borders, scrollbars.
- **Ink 2 / Ink 3** (ink-2, ink-3): secondary text, then hints, meta and placeholders.

### On the navy
The bar and rail have their own small set, all in `tokens.css`: `rail-text` (tab labels), `rail-text-muted` (group labels, the email), `rail-rule` (hairlines), `rail-wash` (hover), `rail-scrollbar`, and `focus-ring-on-navy` (a gold ring, since the blue one vanishes on navy). `on-colour` (white) is text on a filled zone tab and the "On screen" chip.

### Utility
`row-hover` (ledger row hover), `backdrop` (behind dialogs), `swatch-edge` (theme preset swatches) and `print-white` (QR codes and printed pages, where pure white is functional). No raw colour values belong in the host app's stylesheets; add a token here first.

### Status
- **Danger** (danger, danger-soft), **Warn** (warn, warn-soft), **OK** (ok, ok-soft): notices, tags and the danger button only. Each pairs a dark text colour with its soft fill.

### Event themes (data, not tokens)
Each event stores five values: primary, accent, background, surface and font. `deriveTheme` computes the rest (readable text on each, muted text, borders, hover) as `--ev-*` properties inside an event scope. Six presets seed the choice. Guest pages, the entrance sign and the main screen use only these, never the banknote palette. Accent is only a fill with its own readable text on it, never text on the background.

### Named Rules
**The Current Zone Rule.** The zone you are in is the only one shown in full colour: its filled rail tab, the 6px rule under the page head and the rosette. Other zones appear only as the small 18 by 6px strip beside their rail label.

**The Serial Rule.** A count or code is set as a serial: Martian Mono, tabular figures, in ink on paper. Never set a count in the interface face.

**The Two Inks Rule.** The banknote palette never reaches a guest or the room. Event-facing screens take the event's own colours, and the host app never takes them.

## Typography

**Display Font:** Hanken Grotesk (with Segoe UI, sans-serif), variable 400 to 800, self-hosted
**Body Font:** Hanken Grotesk for the host; Atkinson Hyperlegible (400 and 700, with italics, self-hosted) for guest reading text
**Label/Mono Font:** Martian Mono (400 to 600, self-hosted) for serials, counts and codes

**Character:** A sturdy, slightly engraved grotesk for the ink, a typewriter-like mono for the numbering, and a face built for low vision where guests read. Each event's own font (loaded from Google Fonts) carries only that event's name on guest pages and the entrance sign's headings, and the display text of the main screen (title, count, names, headings). Sentences, steps and web addresses on those screens use Atkinson Hyperlegible, because a condensed all-caps display face makes a typed address error-prone. The host sign-in page is the face of the note: navy with the wordmark, rosette and the four zone strips, beside a framed form.

### Hierarchy
- **Display** (800, 2.5rem, 1.12): page head titles, the activity now on screen, the big tally count (in mono). Drops to 1.75rem under 640px.
- **Headline** (800, 1.75rem, 1.15): event names in the events ledger; page titles on phones.
- **Title** (700, 1.25rem): section headings and empty-state headings.
- **Body** (400, 1rem, 1.5): default text and input text.
- **Body strong** (700, 0.875rem, +0.01em): buttons, field labels and back links. Secondary text and meta use the same 0.875rem at regular weight in ink-3.
- **Label** (700, 0.8125rem, uppercase, tracked): column headers, rail group names, tally panel headings and the "On screen" chip, all tracked 0.08em. Hints and tags use 0.8125rem in mixed case.
- **Serial** (Martian Mono, 0.92em of its context, tabular, +0.02em): figures inside any of the above. The tally count uses Display size.
- **Guest body** (Atkinson Hyperlegible 400/700, 1rem; inputs 1.125rem): every reading line on guest phones. Guest titles scale with the viewport from 1.75rem to 2.5rem in the event's font.

### Named Rules
**The Weight and Case Rule.** Rank with weight and case, not with more sizes. The scale is six steps (0.8125, 0.875, 1, 1.25, 1.75, 2.5rem). A new size needs a reason the six can't serve.

**The No Kicker Rule.** No small label above a heading to announce it. Uppercase tracked text is for column headers, rail group names and panel headings, the things that are headings themselves.

## Layout

The host app is a top navy bar (61px) over the page. The events list and other top pages open with a full-width band head (48px top padding, content aligned to a 72rem column) and then a 72rem column of ledger rows. Inside an event, the layout is a two-column grid from 960px: a 15rem navy rail running the full page height, with the head band and the work area to its right. The rail folds to 4rem (icons only, words fade out) and remembers the choice. Under 960px the rail becomes one horizontally scrolling navy row of tabs under the head.

The work area puts the primary panel first. On the Main screen tab from 1200px, an 18rem sticky tally sits beside the controls. Sections stack with a 24px top padding over a hairline rule; tab bodies space sections at 32px.

Spacing is a 4px base scale (4, 8, 12, 16, 24, 32, 48, 64). Breakpoints: 640px (phone: tighter padding, smaller titles, tables restack), 960px (rail appears), 1200px (side tally). On phones the guest table becomes stacked blocks: the name on its own line, status and actions below. Guest pages are a single 30rem column with safe-area padding at the bottom.

### Named Rules
**The Isolated Danger Rule.** Destructive actions are separated by space, not colour alone: a "Delete" section at the end of its page, under its own hairline, with a plain sentence on what is lost, an outlined danger button and a confirm dialog that asks you to type the event's name.

## Elevation & Depth

Flat. Depth comes from paper tone (ground, a deeper band, brighter stock) and from rules: hairlines between rows, a 1.5px navy rule over the ledger and under table headers, the 6px zone rule under the page head, and the double rule of framed panels. The single shadow belongs to the dialog, the only thing that floats over the page, under a 50% navy scrim.

### Shadow Vocabulary
- **Float** (`box-shadow: 0 12px 32px rgb(27 35 56 / 0.18), 0 2px 6px rgb(27 35 56 / 0.12)`): dialogs only.

### Named Rules
**The Printed Surface Rule.** Nothing on paper casts a shadow. If a surface needs to stand apart, frame it or change its paper tone.

## Shapes

Nearly square corners: 3px (sm) on buttons, inputs, tags, notices, chips, rail tabs and framed panels; 6px (md) on dialogs and guest panels. Borders are 1.5px navy or strong hairline on controls, 1px hairline for rules. Theme chips on event rows are the one circle. The guilloche rosette (six rings and two sets of twelve rotated petal ellipses, 0.45 stroke) is the system's signature shape: it takes its colour from the zone and sits at 35 to 40% opacity, bleeding off the right edge of the head band.

## Components

### Buttons
Inked and plain, like a stamped form.
- **Shape:** nearly square (3px), 1.5px navy border, at least 44px tall.
- **Default:** bright stock with navy text, 0.875rem bold. Hover shifts to worn stock; pressing nudges it down 1px.
- **Primary:** solid navy with off-white text, the one main action per view ("New event", "Show main screen"). Hover lifts to the brighter navy.
- **Danger:** outlined in danger red with red text; hover fills with the soft danger wash. Only ever in an isolated section or a confirm dialog.
- **Quiet:** no border or fill until hover. On the navy bar it uses off-white text and a 10% white hover.
- **Focus:** a 3px intaglio-blue ring at 45% (gold on navy). Disabled is 50% opacity.

### Tags
- **Style:** small (0.8125rem bold), tight padding, 3px corners, tag stock with ink-2 text. OK and warn variants pair status text with its soft fill. Event status uses these.

### Framed panels
The note's border: the "On screen" panel and the tally panels.
- **Corner Style:** 3px.
- **Background:** bright stock.
- **Shadow Strategy:** none.
- **Border:** 1.5px navy outer rule, with a 1px hairline inner rule inset 5px.
- **Internal Padding:** 16px by 24px.

### Inputs / Fields
- **Style:** bright stock, 1.5px strong-hairline border, 3px corners, 44px tall, 1rem text. Hover darkens the border to ink-3.
- **Focus:** border turns navy and the blue focus ring appears.
- **Labels:** 0.875rem bold above the field, hints in 0.8125rem ink-3 below.
- **Dropdowns:** never the browser's own list. The closed control is a field with the choice and a chevron. The open list floats on bright stock with the float shadow and 6px corners; the hovered or keyed row is a paper-2 wash, and the current choice is bold with a serial-red check. Options may carry a quieter second line (an animation's description). The list opens downwards, or upwards when there's no room, and is never clipped by a dialog or a table.
- **Dates:** a month calendar, Sunday first, in the same floating panel. Today is bold with a serial-red underline, the chosen day is inked navy, days of the next and previous months are ink-3. The time is a dropdown of quarter hours beside the date, on a 12-hour clock.
- **Checkboxes and radios:** 20px, drawn in ink: a strong-hairline frame that fills navy with an off-white tick (checkbox) or takes a navy dot (radio).
- **Colour pickers:** the browser's picker behind a framed flat swatch of the colour. Number fields have no spinners; the arrow keys still step them.

### Notices
Error, warn and OK: a 1.5px border in the status colour on its soft fill, 3px corners, 0.875rem medium text. Errors say what failed and offer a "Try again" button.

### Tables and ledger rows
Hairline-ruled. Headers are 0.8125rem uppercase ink-3, tracked 0.08em, over a 1.5px navy rule; cells sit on 1px hairlines with tabular figures. The events list is a ledger: each event is one ruled row with its serial, the name at headline size, date and venue in ink-3, the status tag and a chevron that slides 3px on hover.

### Navigation
- **Top bar:** navy, 61px, brand at left, account and sign-out at right; the email hides under 640px.
- **Rail (960px and up):** navy, the full height of the screen under the top bar, sticky, with the collapse control at its foot. The event's name is in the page head only, not repeated here. Four zones: Set up, Guests, Activities, Results. Each zone heading is uppercase with its zone's 18 by 6px strip and a chevron, and folds its pages open and shut; every zone starts open, so any page is one click away. The pages hang off a branched tree: a trunk drops from the strip and a curved branch reaches each row, in a solid rail-line grey. Tabs are 44px, an icon (Lucide, 18px) plus 1rem medium text in pale blue-grey; hover brightens to white on a faint white wash.
- **Current tab:** filled in its zone colour with bold text, and an off-white line drawn down the trunk and along its branch to it.
- **Folded rail:** icons only, no headings or branches, every page shown.
- **Phones:** the same tabs in one scrolling navy row under the head, filled the same way.

### Page head band
The deeper band of paper with the guilloche rosette at right, a back link, the event name at display size, date, venue and status, and the event's action buttons. The 6px rule along its bottom takes the current zone colour.

### Tally
Counts beside the Main screen controls, in framed panels: "Checked in" as a display-size serial over "of N guests", and "Ready to run" as a list of serial counts. Each state is designed: "Counting…" while loading, and a plain error line if the count fails.

### Guest surfaces
Event-themed: buttons are 52px fills in the event's primary with derived readable text, inputs are 52px with 1.125rem text, panels use the event surface colour with 6px corners, and focus is a double ring in the event's background and primary. The QR on a ticket always sits on white. A check-in that goes through settles its card up into place with a slight overshoot, then a disc in the event's primary pops in and a tick in its readable text colour draws itself; phones that support it buzz once.

### Motion details
Each one explains a change; reduced motion shows the end state at once.
- **Rolling counts:** the main screen's count and the dashboard figures roll digit by digit, like an odometer, over 600ms.
- **Kinetic type:** on the main screen, the event name, poll and quiz questions and the newest arrival turn down into place letter by letter; the raffle winner's name springs up letter by letter. The whole line starts within 900ms.
- **Sliding highlight:** in a button group (the guest filter, the main screen controls, the event status cards) the highlight slides to the new choice over 240ms.
- **Hold to act:** an action that's easy to hit by mistake (undoing a check-in) fills with the soft danger wash while held and acts after 800ms. Letting go early shows a hint; keyboard and screen-reader presses get a confirm dialog.
- **Loading:** grey paper-2 shapes in the layout of what's coming, with a slow paper-0 sheen, never a line of "Loading…" text in the admin.
- **Pop-ups:** a short navy message with a tick slides up in the bottom corner after a save, add, removal or undo, and leaves after 3 seconds.
- **Lists:** rows of the main lists arrive 25ms apart as they first show, 200ms at most in all.

## Do's and Don'ts

### Do:
- **Do** use exactly one zone colour for the current zone and keep every other zone to its small rail strip.
- **Do** set every count and code as a serial: Martian Mono, tabular figures, in ink on paper.
- **Do** give every control a target of at least 44px, and 52px on guest phones. Small buttons in dense lists may sit at 36px for a mouse, and grow to 44px on touch screens (`pointer: coarse`).
- **Do** frame a primary panel with the double rule (1.5px navy outside, a 1px hairline 5px inside) instead of a shadow or a card.
- **Do** put destructive actions in their own section at the end of the page, with an outlined danger button and a confirm dialog.
- **Do** keep transitions at 150ms ease-out on colour and transform (220ms for the rail folding), and let reduced motion cut them to nothing.
- **Do** use the event's own colours and font on every guest and room surface, and Atkinson Hyperlegible for guest reading text.

### Don't:
- **Don't** add side-stripe borders to panels, notices, rows or cards. The current rail tab's 4px seal edge is the only side edge in the system.
- **Don't** put a kicker or eyebrow label above a heading.
- **Don't** use gradient text, glows, glass blur or soft shadows under resting surfaces.
- **Don't** add type sizes beyond the six-step scale, or corner radii beyond 3px and 6px.
- **Don't** put the banknote palette on a guest phone, the entrance sign or the main screen.
- **Don't** use raster images for the rosette or any engraved ornament; draw it as SVG geometry in the zone colour.
