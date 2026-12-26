import { CanvasTexture, CircleGeometry, CylinderGeometry, PlaneGeometry } from 'three';
import { at, easeInOut, easeOut, lerp, range, seededRandom, shuffled, span } from '../room/motion';
import { scatterFlakes } from '../room/flakes';
import type { DrawBuilder } from '../room/room';

const CARD = { width: 8.4, height: 4.5 };
const FOIL = { width: 7.3, height: 2.7 };
const FINALE = 2.2;
const COLUMNS = 8;
const DETAIL = 130;

/** A gold coin scrapes the foil off a card, a patch here and a patch there, until the name shows. */
export const scratchCard: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const card = room.group();
  card.position.y = 0.88;
  const front = surfaces.face('', CARD.width, CARD.height, { finish: 'lacquer', keyline: 0.16, detail: 200 });
  room.slab({ ...CARD, depth: 0.12, round: 0.05 }, { edge: surfaces.gold, front, parent: card });
  const panel = room.add(
    new PlaneGeometry(FOIL.width, FOIL.height),
    surfaces.face(draw.winner, FOIL.width, FOIL.height, { finish: 'ivory', margin: 0.46, detail: 270 }),
    card,
  );
  panel.position.z = 0.066;

  // The foil is a sheet of gold with a mask; scratching paints black into the mask.
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(FOIL.width * DETAIL);
  canvas.height = Math.round(FOIL.height * DETAIL);
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('This browser can’t paint the foil.');
  const mask = new CanvasTexture(canvas);
  const foilSurface = surfaces.face('', FOIL.width, FOIL.height, {
    finish: 'gold',
    detail: 200,
    decorate: (brush) => {
      brush.globalAlpha = 0.16;
      surfaces.look.emblem(brush, FOIL.width, FOIL.height, 40);
      brush.globalAlpha = 1;
    },
  });
  foilSurface.alphaMap = mask;
  foilSurface.transparent = true;
  foilSurface.metalnessMap = null;
  foilSurface.metalness = 1;
  foilSurface.roughness = 0.34;
  const foil = room.add(new PlaneGeometry(FOIL.width, FOIL.height), foilSurface, card);
  foil.position.z = 0.08;
  foil.castShadow = false;

  // The coin scrubs one column at a time, in no order anyone could guess.
  const start = 0.8;
  const end = seconds - FINALE;
  const patch = FOIL.width / COLUMNS;
  const order = shuffled(range(COLUMNS), random);
  const waits = order.map((_, turn) => 1 + 1.3 * (turn / (COLUMNS - 1)) ** 2);
  const sum = waits.reduce((all, wait) => all + wait, 0);
  let begins = start;
  const visits = order.map((column, turn) => {
    const length = (at(waits, turn) / sum) * (end - start);
    const visit = { from: begins, to: begins + length, x: (column + 0.5) * patch - FOIL.width / 2 };
    begins += length;
    return visit;
  });
  const strokesIn = (length: number) => Math.max(4, Math.round(length * 4.5));
  const coinAt = (time: number): { x: number; y: number; down: boolean } => {
    const turn = visits.findIndex((visit) => time < visit.to);
    const visit = visits[turn];
    if (!visit || time < start) return { x: at(visits, 0).x, y: FOIL.height * 0.6, down: false };
    const length = visit.to - visit.from;
    const moving = Math.min(0.34, length * 0.25);
    const share = span(time, visit.from + moving, visit.to);
    const passes = strokesIn(length);
    const swing = share * passes;
    const pass = Math.floor(swing);
    const within = easeInOut(swing - pass, 1.5);
    const scrub = {
      x: visit.x + lerp(-0.52, 0.52, share) * patch * 1.05,
      y: (pass % 2 === 0 ? lerp(0.5, -0.5, within) : lerp(-0.5, 0.5, within)) * FOIL.height * 1.05,
    };
    if (time >= visit.from + moving) return { ...scrub, down: true };
    const before = visits[turn - 1];
    const lastPass = before ? strokesIn(before.to - before.from) : 1;
    const leftAt = before
      ? { x: before.x + 0.52 * patch * 1.05, y: (lastPass % 2 === 0 ? 0.5 : -0.5) * FOIL.height * 1.05 }
      : { x: visit.x, y: FOIL.height * 0.6 };
    const glide = easeInOut(span(time, visit.from, visit.from + moving), 2);
    return { x: lerp(leftAt.x, scrub.x, glide), y: lerp(leftAt.y, scrub.y, glide), down: false };
  };

  const coin = room.group(card);
  const disc = room.add(new CylinderGeometry(0.62, 0.62, 0.13, 72), surfaces.gold, coin);
  disc.rotation.x = Math.PI / 2;
  const emblem = room.add(
    new CircleGeometry(0.5, 60),
    surfaces.face('', 1, 1, {
      finish: 'gold',
      detail: 300,
      decorate: (brush) => surfaces.look.emblem(brush, 1, 1, 18),
    }),
    coin,
  );
  emblem.position.z = 0.067;
  emblem.castShadow = false;

  const dust = scatterFlakes(room, { count: 260, size: 0.055, parent: card });
  const scrape = seededRandom(5);
  const flakeTimes = range(260).map((index) => lerp(start + 0.3, end, (index + scrape()) / 260));
  const flakes = flakeTimes.map((time) => {
    const from = coinAt(time);
    return {
      time,
      from: { x: from.x, y: from.y, z: 0.2 },
      push: { x: (scrape() - 0.5) * 2.4, y: 0.6 + scrape() * 1.6, z: 0.6 + scrape() * 1.6 },
      down: from.down,
    };
  });

  // The coin never reaches the very edge, so a ragged frame of foil is left round the name.
  const scratchable = new Path2D();
  const inset = { x: FOIL.width / 2 - 0.2, y: FOIL.height / 2 - 0.17 };
  const nicks = 34;
  range(4).forEach((side) => {
    range(nicks).forEach((index) => {
      const along = 1 - (2 * index) / nicks;
      const bite = (scrape() - 0.35) * 0.2;
      const across = { x: along * inset.x, y: inset.y - bite };
      const beside = { x: -inset.x + bite, y: along * inset.y };
      const corner = side % 2 === 0 ? across : beside;
      const turn = side < 2 ? 1 : -1;
      if (side === 0 && index === 0) scratchable.moveTo(corner.x * turn, corner.y * turn);
      else scratchable.lineTo(corner.x * turn, corner.y * turn);
    });
  });
  scratchable.closePath();

  let scratched = 0;
  const STEP = 1 / 240;
  const clear = () => {
    pen.restore();
    pen.save();
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.setTransform(DETAIL, 0, 0, -DETAIL, canvas.width / 2, canvas.height / 2);
    pen.clip(scratchable);
    scratched = 0;
  };
  clear();

  for (const { from, to, x } of visits) {
    const moving = Math.min(0.34, (to - from) * 0.25);
    const passes = strokesIn(to - from);
    const stroke = (to - from - moving) / passes;
    range(passes).forEach((pass) => {
      room.cue(from + moving + pass * stroke, 'scrape', { length: stroke * 0.9, pitch: pass % 2 === 0 ? 1 : 0.86, pan: x / 5 });
    });
  }
  room.cue(end, 'whoosh', { length: 0.8, level: 0.6 });
  room.cue(end + 0.35, 'win');

  return (time) => {
    if (time < scratched) clear();
    pen.fillStyle = '#000';
    for (; scratched < Math.min(time, end); scratched += STEP) {
      const { x, y, down } = coinAt(scratched);
      if (!down) continue;
      // A ragged edge: several small bites rather than one clean stroke.
      const rough = (Math.sin(scratched * 913) + 1) / 2;
      pen.beginPath();
      pen.ellipse(x + (rough - 0.5) * 0.06, y, 0.2 + rough * 0.05, 0.13, 0, 0, Math.PI * 2);
      pen.fill();
    }
    // The last crumbs over the name come away on their own.
    if (time > end && time < end + 1.2) {
      pen.globalAlpha = 0.12;
      pen.fill(scratchable);
      pen.globalAlpha = 1;
    }
    mask.needsUpdate = true;

    const { x, y, down } = coinAt(Math.min(time, end - 0.001));
    const lift = down ? 0 : 0.35;
    const park = easeInOut(span(time, end, end + 0.9), 2);
    const enter = 1 - easeOut(span(time, 0.1, start), 3);
    const spin = 1 - easeOut(span(time, end, end + 2), 2);
    // Its work done, the coin spins to rest on the corner of the card.
    coin.position.set(
      lerp(x + enter * 3, CARD.width / 2 - 0.35, park),
      lerp(y + enter * 3, -CARD.height / 2 + 0.85, park) + Math.sin(park * Math.PI) * 0.6,
      lerp(0.5 + lift, 0.22 + spin * 0.8, park) + Math.sin(park * Math.PI),
    );
    coin.rotation.set(-0.7 * (1 - park), lerp(0.35, spin * Math.PI * 6, park), lerp(time * 2.2, 0.15, park));
    coin.scale.setScalar(lerp(1, 1.25, park));
    dust.move(time, flakes.map((flake) => (flake.down ? flake : null)));
    const enterCard = easeOut(span(time, -0.4, 0.7), 3);
    const result = easeInOut(span(time, end + 0.1, end + 1.2), 2.2);
    card.position.y = lerp(-5, lerp(0.88, 1.62, result), enterCard);
    card.rotation.set(lerp(-0.5, -0.04, enterCard), Math.sin(time * 0.5) * 0.05, down ? Math.sin(time * 40) * 0.0018 : 0);
    const closer = easeInOut(span(time, end * 0.6, end + 1), 2);
    room.camera.position.z = lerp(lerp(9.6, 8.4, closer), 11, result);
  };
};
