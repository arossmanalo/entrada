# To do: main screen designs for other events

**Start after Sunday, December 27, 2026.** Until the party is over, don't push to `main`: every
push updates the live site.

The Sunburst made for Rosalie's 50th stays as it is, and so does Gold script, the second design.
These are added beside them.

## Before building

- [ ] Choose which of the five to build, and note any changes to the pictures
- [ ] Refine the Veil: whiter, softer fabric (it is the least finished)
- [ ] Try one design moving on an ordinary laptop first. Only still pictures exist so far

## Build

- [x] Let each event choose its main screen design in its settings (Theme tab)
- [x] Events that already exist keep the look they have now
- [ ] Wedding: **Veil**. The net sways; it draws aside between screens
- [ ] House blessing: **Capiz window**. Palms sway, sunlight shifts; the panels slide open
- [ ] Kids' birthday: **Pop-up book**. Balloons bob, clouds drift; the page turns
- [ ] Debut: **Eighteen roses**. Light moves over the petals; they close and open
- [ ] Christmas: **Parol**. Bulbs chase, water shimmers; the lights burst outward

Each design is finished only when it covers every main screen: arrivals, raffle, polls, awards,
quiz, Q&A, bingo, photos, teams, the timer and the entrance sign, with the 17 raffle draws recoloured and lit to
match (`room/looks.ts`). It also needs a still version for people who turn motion off and for weak laptops.

## Check before going live

- [ ] Long names, long questions, old square projectors and phone width
- [ ] A practice draw in every design
- [ ] Ask before pushing live

## Later ideas

Candlelight (adult birthday), Two rings (anniversary), Nursery mobile (baby shower), Still water
(christening), Banderitas (fiesta), Caps in the air (graduation), Slide projector (reunion),
Curtain call (company party).

## Where things are

- `pictures/`: the five designs as shown, plus each backdrop without words. Kept on this laptop
  only, not in Git.
- `source/`: the Blender scenes and the page that lays the words over them. From that folder,
  `bash go.sh 1920x1080 96 veil:hero veil:busy` renders a scene, and the picture lands beside it.
- `source/gold-script/`: remakes the solid letters and gold words of the Gold script design.
