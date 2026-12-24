# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **The host (primary).** Runs the event from a laptop and a phone: sets it up beforehand, then on the night checks people in, switches the main screen and runs the raffle, quiz, bingo and polls, often while also hosting. Today that is the owner, for family and friends' events (the first real one is Rosalie's 50th Birthday, 27 Dec 2026). Later, the owner wants to run events for other people and clients as a service, so the admin has to feel trustworthy enough to show a client.
- **Guests.** Scan a QR at the entrance and use their own phones all evening: check in once, then vote, answer the quiz, play bingo, share photos, fill in the survey and download a certificate. All ages and mixed tech comfort, from kids to grandparents, some on older phones with large text settings.
- **The room.** Everyone watching the main screen (projector or TV) from across a hall: arrivals, polls, the quiz, bingo calls, teams, the timer, the photo wall and the raffle.

## Product Purpose

Entrada runs an event's attendance and entertainment from one place. Guests check themselves in by scanning the venue QR; checked-in guests are automatically in the raffle ("Entrada Draw") and can join every activity on their phones. Success: a host runs a whole evening without a separate tool for check-in, raffle, games and photos, and guests join in without help.

## Positioning

One host-driven evening, end to end: the venue QR checks people in, the same guest list feeds a server-picked raffle with stage animations, and a single main screen that the host switches from the admin keeps every guest's phone in step with what the room is watching.

## Operating Context

- Before the event: create the event, set its colours, logo and font, import or add guests, add prizes, write quizzes and polls, assign tables, print or display the sign-in page.
- On the night: a laptop drives the projector with the main screen open (signed in); the host controls it from the Main screen tab on a phone or second window; the sign-in page runs on a screen or as a printed sign at the entrance; the host checks in guests without phones from Host check-in.
- After: survey, certificates, dashboard, export and the event report.
- Lighting at venues is often dim (dinners, parties), and the main screen is read from far away.

## Capabilities and Constraints

- React + TypeScript + Vite, Supabase (Postgres with row-level security, realtime pings, storage), deployed on Vercel at entrada-gules.vercel.app.
- Every event has its own colour scheme and font, applied to the guest pages, the sign-in page and the main screen; the admin has its own fixed look.
- Check-in only by the venue QR's per-event code, one guest per phone; the host's typed check-in is the exception for guests without phones.
- Activities: raffle with 17 draw animations, the prize, animation and length picked when drawing, and a draw that can be stopped partway, polls, awards, Q&A, quiz (with previous question), bingo, team maker, picker, timer, seating, photo wall, survey, certificates, dashboard, export, event report.
- Reduced motion must always fall back to plain fades.
- Philippine context: names like titas and lolos, PHP-locale numbers, Asia/Manila time by default.

## Brand Commitments

- Name: Entrada. The raffle is "Entrada Draw".
- Voice: plain, warm, specific. Buttons say what happens. No filler copy.

## Evidence on Hand

- No customers, testimonials, statistics or pricing exist. Do not invent any.
- Real events: Rosalie's 50th Birthday (live), "Entrada test - delete me" (test).

## Product Principles

1. The host is busy: every control the host needs on the night must be reachable in one or two taps, from a phone.
2. Guests should never need help: big, plain, forgiving guest pages that work for grandparents on old phones.
3. The event's own colours lead every guest-facing surface; Entrada's identity lives in the admin and stays out of the event's way.
4. The room reads the main screen from across a hall: scale, contrast and motion that explains what is happening.
5. Trustworthy enough to show a paying client, without pretending to be bigger than it is.

## Accessibility & Inclusion

- Guests include older people with large text settings and older phones: support text zoom, 44px touch targets, high contrast.
- Respect reduced motion everywhere.
