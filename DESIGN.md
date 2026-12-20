---
name: Entrada
description: Event check-in, raffle and activities, designed as a gallery, lit after dark for the room and by day for the host
colors:
  ground: "#f5f5f7"
  paper-0: "#ffffff"
  paper-1: "#eeeef1"
  paper-2: "#e4e4e9"
  line: "#e1e1e6"
  line-strong: "#b6b6be"
  ink-1: "#1d1d1f"
  ink-2: "#424247"
  ink-3: "#6b6b72"
  accent: "#1d1d1f"
  accent-hover: "#3a3a3e"
  accent-soft: "#e6eefb"
  on-accent: "#f5f5f7"
  link: "#0a5fc8"
  rail-selected: "#3a3a3e"
  danger: "#a8281f"
  danger-soft: "#f6e1dd"
  warn: "#7a5200"
  warn-soft: "#f6ecd2"
  ok: "#2f6b2a"
  ok-soft: "#e1eedb"
typography:
  display:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "clamp(2.25rem, 5vw, 3.5rem)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "clamp(1.75rem, 3vw, 2.5rem)"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-strong:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.5
  label:
    fontFamily: "Hanken Grotesk, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.5
  guest-body:
    fontFamily: "Atkinson Hyperlegible, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: "10px"
  md: "18px"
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
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "44px"
  button-primary:
    backgroundColor: "{colors.ink-1}"
    textColor: "{colors.on-accent}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-danger:
    backgroundColor: "{colors.paper-0}"
    textColor: "{colors.danger}"
    rounded: "{rounded.pill}"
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
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  panel:
    backgroundColor: "{colors.paper-0}"
    textColor: "{colors.ink-1}"
    rounded: "{rounded.md}"
    padding: "24px"
  strip:
    backgroundColor: "{colors.ink-1}"
    width: "76px"
  strip-item-on:
    backgroundColor: "{colors.rail-selected}"
    rounded: "{rounded.sm}"
    height: "56px"
  dialog:
    backgroundColor: "{colors.paper-0}"
    textColor: "{colors.ink-1}"
    rounded: "{rounded.md}"
    padding: "24px"
    width: "min(640px, 100vw - 32px)"
---

# Design System: Entrada

## Overview

**Creative North Star: "Midnight gallery"**

Every screen is a gallery room that shows one thing at a time, lit and large, with everything else set small and quiet around it. The room the guests see is the gallery after dark: the main screen, the raffle, the entrance sign and the guest phones are dark stages in each event's own colours, with the count, the question or the winner as the exhibit. The host's admin is the same gallery by day: a pale porcelain room with white panels hung on it, near-black ink and large, tightly set headings.

Decoration is left out on purpose. There are no ornaments, no coloured zones, no framed borders and no resting shadows. Hierarchy comes from scale: very large type for the exhibit, small captions in a reading face for what names it.

**Key Characteristics:**
- After dark (event-facing): the event's background lit slightly brighter where the exhibit stands and falling darker toward the edges, one exhibit per scene, captions in Atkinson Hyperlegible.
- By day (admin): porcelain ground, white panels at 18px corners, near-black pill buttons, one blue for links, focus and the selected choice.
- Large headings set tight (about -0.035em in the admin, -0.022em on stage so narrow event fonts don't touch).
- Flat. The only shadows belong to things that float: dialogs, menus and pop-ups.

## Colors

### Admin (by day)
- **Porcelain** (ground): the page.
- **White** (paper-0): panels, buttons, inputs, dialogs. A panel stands off the ground by tone alone, never by border or shadow.
- **Wells** (paper-1, paper-2): hover fills, neutral tags, loading shapes.
- **Hairlines** (line, line-strong): row rules, table header rule, input and button outlines.
- **Ink** (ink-1, ink-2, ink-3): text, then secondary text, then hints and meta. ink-1 is also the strip, the dark tiles and the primary button (`--accent` is its alias).
- **Blue** (link, accent-soft): links, the text caret, the focus ring, the "On screen" chip and the selected-option wash. It's the only colour in the admin that isn't status.
- **Rail** (rail-text, rail-wash, rail-selected): the near-black strip and dark tiles, with a lifted graphite fill for the current item. **Live** (#34c759) is only the steady dot beside "On screen now" on a dark tile, always with the words.
- **Status** (danger, warn, ok and their soft fills): notices, tags and the danger button only.

### Event themes (after dark)
Each event stores primary, accent, background, surface and font. `deriveTheme` computes readable text, muted text, borders and hovers as `--ev-*` properties. On a stage (`.event-stage`), the background is lit with two radial washes of the event's own background: 9% brighter around the exhibit, 38% darker at the far edges. On the main screen and the raffle the primary is also the poster: a full-height column down the left, filled with it, carrying the event in its readable text colour. On the dark stage beside it, the primary is the one light: the newest arrival, the leading poll bar, the winner's name, team rules. Surface is the plinth: quiz tiles and the prize label.

### Named Rules
**The One Light Rule.** On the stage, a scene has one exhibit in the event's primary colour. Everything else is the stage's text or muted text. The poster is the one exception: a solid field of the primary carrying its readable text colour at full strength, never faded.

**The Two Rooms Rule.** The admin palette never reaches a guest or the room, and event colours never reach the admin.

## Typography

**Admin:** Hanken Grotesk (400 to 800, self-hosted). Headings 700, tracked -0.035em at display sizes, -0.02em for section titles. Labels, table headers and tile names are sentence case at 0.875rem 600, never uppercase and tracked. Counts use tabular figures in the same face (`.serial`).

**Event-facing:** the event's own font (from Google Fonts) carries the exhibit: the event name, the count, the question, the winner, the names. Every caption, sentence, step and web address is Atkinson Hyperlegible, so every age can read it, and a typed address is never set in a condensed display face.

### Hierarchy (admin)
- **Display** (700, 2.25 to 3.5rem, line 1): top page titles ("Events").
- **Headline** (700, 1.75 to 2.5rem): the event name in its page head, event names in the list, the activity now on screen.
- **Title** (700, 1.25rem): section headings.
- **Body** (400, 1rem, 1.5).
- **Body strong** (600, 0.875rem): buttons, field labels, back links.
- **Label** (600, 0.875rem or 0.8125rem, ink-3): panel headings, table headers, tile names.

### Hierarchy (main screen)
- **Exhibit:** the newest arrival up to 13% of the screen's height; a guest's welcome and the winner's name up to 22%; a prize before its draw up to 26% (15% for names over 16 characters); poll, quiz and top Q&A questions up to 6.5rem.
- **Poster:** the event name up to 9rem on arrivals and 4.5rem beside an activity; the count up to 12rem on arrivals and 7rem beside an activity.
- **Supporting:** earlier arrivals, poll options, team names, 1.4 to 4.5rem, each older arrival a step smaller and quieter.
- **Caption:** 1 to 2rem Atkinson Hyperlegible: the date and venue, "guests have arrived", "Just arrived", "Live poll", "2 min ago", vote counts and addresses.

## Layout

**Main screen.** A poster beside a stage. The poster, a column in the event's primary down the left, holds whose evening it is: logo, name, date and venue at the top, the count and its caption locked together lower down, the check-in code on white with "Scan to check in" at the foot. It takes 42% of the width on arrivals and 29% beside an activity. The stage beside it, dark and lit, holds the one thing happening now, at a padding of 28 to 96px. Each mode builds in when it changes: the room's lighting first, then the content rising into place. Nothing scrolls on a projector; under 720px the poster becomes a band across the top and the stage follows.
- **Arrivals:** the guest book. The newest first name tops the stage, large and in the primary, then each older name a step smaller and quieter down a ruled list that fades out at the foot, each with how long ago they came in. Each new guest first gets the whole screen on the primary ("Welcome" over their first name, rising letter by letter) for about 3.6 seconds, then it shrinks away.
- **Polls and awards:** the question across the top of the stage, then the answers as labelled bars, the leader's bar and share in the primary and the rest in grey; more than four answers split into two columns. The vote count and the address sit at the foot.
- **Q&A:** the most upvoted question set like a poll's question with its votes in the primary, the rest as ruled rows beneath.
- **Quiz:** the question with a countdown ring at its top right, then four answer tiles in two columns, each with its letter. At the reveal the right tile fills with the primary and a tick; the rest dim with their counts.
- **Full-width modes** (award reveals, teams, picker, timer, photos): the poster folds into a band across the top with the name and the count, and the scene takes the whole width. Teams are columns under a rule in the primary, names set large.

**Raffle.** The same poster and stage. Before a draw the poster takes the whole screen: "Prize 2 of 5", the prize huge, then how many are left and who is in the draw. Once there is a winner the poster narrows to 36% and the winner's name fills the stage beside it, with earlier winners listed at the poster's foot. During the reveal the poster steps away and the animation has the whole screen.

**Guest pages and the entrance sign.** The same lit stage. Guest pages are a single 30rem column under a large tight event name. Once checked in, the hub reads like a story: what's on the main screen comes first as a card nearly the height of the phone, its question and answers set at the foot under the thumb ("watch the screen" messages set large in the event's type), then one card per other activity at its natural height. The sign puts the event, the headline and the steps at left and the code on its plinth at right; printed, the stage lighting drops to a flat background.

**Admin.** A 76px near-black strip down the left (under 720px, a row across the top that scrolls away), beside the page. Top pages open with a large title on the bare ground and a 72rem column. Inside an event the head (name, status, quick links) sits on the ground, then a sticky section bar: the zones as a row of pills, and the pages of the current zone as tabs beneath. An event opens on its **Overview**: the main screen as a large dark tile showing what's on now, guests beside it with the evening's one big number and a meter, the raffle under that, results across the foot. The **Main screen** page is a desk: a live, shrunk copy of the room's screen beside a dark panel naming what's on, then everything that can be shown as rows of tiles. Spacing is the 4px scale (4 to 64). Breakpoints: 640px, 720px, 960px, 1200px.

## Elevation & Depth

Flat. White on porcelain does the separating in the admin; lighting does it on the stage. The **Float** shadow (`0 16px 40px rgb(29 29 31 / 0.14), 0 2px 8px rgb(29 29 31 / 0.08)`) belongs to dialogs, menus and pop-ups only, under a 45% near-black scrim for dialogs.

## Shapes

Generous and soft. Admin: 10px (sm) on inputs, checkboxes and strip items; 18px (md) on panels, tiles, dialogs and the event rows; pills on every button and tag. Stage: the same tokens are raised inside `.event-stage` to 12px and 20 to 28px, and event buttons are pills. Poll bars and bingo cells are fully rounded.

## Components

### Buttons
- **Shape:** pill, at least 44px tall (52px on guest phones), 1px strong-hairline outline on white.
- **Primary:** near-black with off-white text, one per view ("New event", "Show main screen"). Hover lifts to graphite.
- **Danger:** red text with a faint red outline; hover fills with the soft danger wash. Only in an isolated section or a confirm dialog.
- **Quiet:** no outline or fill until hover.
- **Focus:** a 3px blue ring at 40% (a lighter blue on the near-black strip and dark tiles).

### Panels
White, 18px corners, 24px padding, no border, no shadow. The event rows on the events list are panels with the name at headline size. Dark tiles (the Overview's main screen tile, the desk's "On screen now" panel, the tile of whatever is on screen) are near-black with off-white text, a light pill for their one action, and the live dot. Guest rows sit on one white panel with a 40px initials mark; each prize is its own panel with its name at 1.75rem.

### Inputs / Fields
White, 1px strong-hairline border, 10px corners, 44px tall. Hover darkens the border; focus turns it near-black with the blue ring. Labels above at 0.875rem 600; hints below in ink-3. Dropdowns and the date picker are our own floating panels with the Float shadow. Checkboxes and radios are 20px, filling near-black with an off-white tick.

### Notices
Soft status fill with status text, 10px corners, no border.

### Tables
Headers in sentence case, 0.8125rem 600 ink-3, over a strong hairline; rows on hairlines with tabular figures; hover takes the porcelain tone.

### Navigation
- **Strip:** near-black, full height, sticky: a light "E" tile, then Events and Jump to as icons with small labels, sign out at the foot. The current item takes the graphite fill.
- **Jump to:** opened from the strip or with Ctrl+K (Cmd+K). A white floating search box near the top of the screen over every page of the event you are in and every event; arrow keys move, Enter opens, Esc closes.
- **Section bar:** the zones (Overview, Set up, Guests, Activities, Results) as pills with a near-black highlight that slides to the current one, and the current zone's pages as tabs with a near-black underline.

### Sign-in
The stage after dark on one side, with the wordmark and the line "Check-in, the raffle and every activity of the evening, run from one place" set large; the form in a white panel on porcelain beside it.

### Guest surfaces
Panels in the event's surface colour at stage corners, pill buttons in the event's primary, 52px inputs. The QR on a ticket always sits on white. A check-in that goes through settles its card up into place with a slight overshoot, then a disc in the event's primary pops in and a tick in its readable text colour draws itself; phones that support it buzz once.

### Motion details
Each one explains a change; reduced motion shows the end state at once.
- **Rolling counts:** the main screen's count and the dashboard figures roll digit by digit, like an odometer, over 600ms.
- **Kinetic type:** on the main screen, the event name, poll and quiz questions and the newest arrival turn down into place letter by letter; the raffle winner's name springs up letter by letter. The whole line starts within 900ms.
- **Sliding highlight:** in a button group (the section bar's zones, the guest filter, the main screen controls, the event status cards) the highlight slides to the new choice over 240ms.
- **Hold to act:** an action that's easy to hit by mistake (undoing a check-in) fills with the soft danger wash while held and acts after 800ms. Letting go early shows a hint; keyboard and screen-reader presses get a confirm dialog.
- **Loading:** paper-2 shapes in the layout of what's coming, with a slow white sheen, never a line of "Loading…" text in the admin.
- **Pop-ups:** a short near-black message with a tick slides up in the bottom corner after a save, add, removal or undo, and leaves after 3 seconds.
- **Lists:** rows of the main lists arrive 25ms apart as they first show, 200ms at most in all.
- **Poll bars:** fill over 600ms with the same ease as the rolling count.

## Do's and Don'ts

### Do:
- **Do** give each scene one exhibit in the event's primary colour, and set everything that names it as a caption.
- **Do** separate admin surfaces by tone (white on porcelain), not by borders or shadows.
- **Do** keep targets at least 44px, and 52px on guest phones; small list buttons may be 36px for a mouse and grow on touch screens.
- **Do** put destructive actions in their own section at the end of a page, with a danger button and a confirm dialog.
- **Do** keep transitions at 150 to 250ms ease-out on colour and transform, except the number and bar motions above, and let reduced motion cut them.
- **Do** use Atkinson Hyperlegible for every sentence and address on an event-facing screen.

### Don't:
- **Don't** colour-code sections; their icons and headings tell them apart.
- **Don't** use uppercase tracked labels or a kicker above a heading.
- **Don't** add borders and shadows to resting panels, or frame a panel inside another.
- **Don't** use gradient text, glows, glass blur, or any lighting on the stage other than the two washes of the event's own background. The poster beside the stage is flat.
- **Don't** put the admin palette on a guest phone, the entrance sign or the main screen.
