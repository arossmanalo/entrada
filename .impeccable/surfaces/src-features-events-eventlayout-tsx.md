---
version: 1
slug: "src-features-events-eventlayout-tsx"
primary_target: "src/features/events/EventLayout.tsx"
related_targets: ["src/features/admin/AdminLayout.tsx"]
---

# Surface: Entrada admin (host app)

Scope: every signed-in host screen: events list, new event, the event layout and its tabs, the Main screen controller, sign-in, report and sign-in page controls. Mode: Operate.
Audience and job: the host sets up events beforehand and runs the night from a laptop and a phone. Later shown to paying clients, so it must feel trustworthy.
Constraints: guest pages, the sign-in page display and the main screen keep each event's own colours; only their structure and craft follow this brief. Reduced motion always.

## Direction contract

THESIS: Entrada printed like money: fine engraved line work, one denomination colour per zone, every count set like a serial number. It refuses the grey-sidebar, white-card, indigo-accent admin.

OWN-WORLD: ivory note paper ground (#f1eee5) with a deeper band (#e9e4d6) for page heads; intaglio navy ink (#1b2338) for the rail and primary actions; denomination colours by zone: Set up gold #e8b923, Guests green #5d8f3a, Activities blue #3f6fb2, Results red #c8102e; serial red for figures. Hanken Grotesk for UI, Martian Mono for counts, codes and serials. Hairline-ruled tables, framed panels with an inner rule like a note border, 3-4px corners, no soft shadows.

STORY: the host knows which zone they are in at a glance, reads every count as a serial, finds the next action in one tap, and the screen looks like a product worth paying for.

FIRST VIEWPORT: navy rail left with brand and event serial, four zones each with a colour strip, the current page filled in its zone colour with a gold edge. Page head band with a guilloche rosette engraved at right, a small mono zone label, a large heading and the event's action buttons. Work area: the primary panel first (on screen now, or the tab's main list) with its action at right; side panels for counts.

FORM: chosen grounded direction 3 (Peso banknote) of seven from the re-roll round; seed:3a275753ed53b238. Raised by: colour-coded zones with only the current one in full colour (Catalog Sleeve); destructive actions isolated by space (Developer Console); few type sizes, rank by weight and case (Timetable Slide Rack).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
