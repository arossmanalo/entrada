# Raffle endings and admin design, 22 December 2026

Nothing in this report is live. Everything is saved on this laptop only, as separate commits on `main` that have not been pushed. Pushing puts it live.

## 1. Raffle endings (commit 9bef850)

- Each draw's own final picture now stays up as the result. No jump to a separate winner page.
- All 18 endings are different. See `pictures/draw-endings.jpg`.
- Checked: landing, claiming, no-show, changing prize and back, changing what the screen shows and back, two draws in a row, no 3D graphics, 4:3 projector, very short and very long names, 8 second and 60 second draws.
- Not checked: your real projector and laptop. The typewriter draw has short hiccups (under a tenth of a second) on weak built-in graphics.

- Also run on the real main screen page with sample data, normally and with a computer's "reduce motion" setting on (that one shows the winner's name in plain lettering).

## 2. Admin design

Same look as before, tidied. No feature was added or removed. See `pictures/before-after-laptop.jpg` and `pictures/before-after-phone.jpg`.

**Finding your way (801f976)**
- On a phone, the page you are on used to be hidden off the side of the menu. It now scrolls into view.
- The four buttons under the event name take one row on a phone instead of two, so pages start higher up. The "All events" link is gone on phones only, because "Events" sits right above it.
- The live preview should no longer flash white while it loads. I set this in the page itself but could only test it on my practice copy.

**Matching controls (0c0e5ad)**
- Event status, Q&A and the survey each drew the same Off / Open / Closed choice differently. They now share one.
- Filters and theme presets are rounded like the other buttons. Checkboxes no longer look like round radio buttons.
- "On screen" in the row of activities is now a green dot. It used to be blue text on blue.

**Overview (dfe4648)**
- The big empty black box now shows the live main screen. A phone leaves the picture out to save data; the Main screen page still has it.
- "Run the evening" is the one blue button on the page body.

**Activities (e79eaa7)**
- Polls, awards, quizzes, bingo games and teams sit on the same grey panels as prizes.
- On a phone, each raffle winner gets their own block. Names used to break over three lines.
- "On the main screen" is green everywhere. It was yellow, the warning colour, in polls and quizzes.

**Readability (7adeb00)**
- The arrivals chart's labels were too small to read on a phone. They stay at normal size now.
- If the guest list can't load, the page no longer says "0 guests".
- Seating ran off the right edge of a narrow phone. It fits now (76a864e).

**Printed report (105107e)**
- It was near-white text meant for a black page. It now prints as dark text on white. See `pictures/printed-report.jpg`.

## 3. How it was checked

- Type check, code check, all 174 automatic tests and the production build pass.
- Every event page was opened with sample guests and prizes at laptop size and at 360 wide, the narrowest common phone. None scrolls sideways.
- Also looked at: adding a guest, prize, poll and quiz, deleting a poll, importing a list, the Jump to menu, an empty event, and a failed connection.

Not checked:
- The live site with your own account and real guests. That needs your sign-in.
- A real phone, a real printer and your projector. The printed report was checked as a picture of the print layout, not on paper.

## 4. Left for you to decide

- The four buttons under the event name show on every page. They could show on the Overview only, which would give phones more room.
- Several lists have a blue button on every row (Draw, Approve, Open voting). It is quick to use but busy to look at.
- The raffle page has "Open main screen", which does the same as "Show main screen" at the top.

If you haven't yet, run `supabase/migrations/0019_draw_length.sql` in the Supabase SQL Editor before the party. I can't see from here whether it has been run.
