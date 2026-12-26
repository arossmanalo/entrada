import { CylinderGeometry, ExtrudeGeometry, Shape, SphereGeometry, TorusGeometry, type Object3D } from 'three';
import { exitTimes } from '../room/cast';
import { scatterFlakes, type Flake } from '../room/flakes';
import { at, easeIn, easeInOut, easeOut, lerp, overshoot, range, seededRandom, shuffled, span } from '../room/motion';
import type { DrawBuilder } from '../room/room';

const FINALE = 3.4;
const COVER = { width: 1.72, height: 1.12 };
const LARGE = 2.75;
/** The card inside, in the envelope's own size, and how far up it ends. */
const CARD = { width: 1.54, height: 1.16, up: 0.62 };
const FLAKES = 220;

/** Identical sealed envelopes drift on stage; gusts clear them until one is left to open. */
export const sealedEnvelope: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const end = seconds - FINALE;
  const total = Math.max(1, Math.min(18, draw.others.length + 1));
  const columns = Math.min(total, 6);
  const rows = Math.ceil(total / columns);
  const { width, height } = COVER;

  const flapShape = new Shape();
  flapShape.moveTo(-width / 2 + 0.02, 0);
  flapShape.lineTo(-0.1, -height * 0.6);
  flapShape.quadraticCurveTo(0, -height * 0.66, 0.1, -height * 0.6);
  flapShape.lineTo(width / 2 - 0.02, 0);
  flapShape.closePath();
  const flapBody = new ExtrudeGeometry(flapShape, { depth: 0.012, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 });
  const pocketShape = new Shape();
  pocketShape.moveTo(-width / 2, -height / 2);
  pocketShape.lineTo(width / 2, -height / 2);
  pocketShape.lineTo(width / 2, height / 2 - 0.02);
  pocketShape.lineTo(0, -0.06);
  pocketShape.lineTo(-width / 2, height / 2 - 0.02);
  pocketShape.closePath();
  const pocketBody = new ExtrudeGeometry(pocketShape, { depth: 0.012, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 });
  const half = new CylinderGeometry(0.17, 0.185, 0.05, 40, 1, false, 0, Math.PI);
  const dome = new SphereGeometry(0.085, 28, 16);
  const ridge = new TorusGeometry(0.125, 0.012, 10, 40, Math.PI);

  const seal = (parent: Object3D) => {
    const halves = [0, 1].map((side) => {
      const piece = room.group(parent);
      const wax = room.add(half, surfaces.gold, piece);
      wax.rotation.set(Math.PI / 2, side * Math.PI, 0);
      const rim = room.add(ridge, surfaces.gold, piece);
      rim.position.z = 0.026;
      rim.rotation.z = side === 0 ? -Math.PI / 2 : Math.PI / 2;
      return piece;
    });
    const button = room.add(dome, surfaces.gold, halves[0]);
    button.scale.z = 0.4;
    button.position.z = 0.022;
    return halves;
  };

  const envelope = (parent?: Object3D) => {
    const body = room.group(parent);
    const back = room.slab({ width, height, depth: 0.02, round: 0.008 }, { edge: surfaces.ivory, front: surfaces.deep, back: surfaces.ivory, parent: body });
    back.position.z = -0.03;
    const pocket = room.add(pocketBody, surfaces.ivory, body);
    pocket.position.z = 0.014;
    const flap = room.group(body);
    flap.position.set(0, height / 2, 0.034);
    room.add(flapBody, surfaces.ivory, flap);
    const wax = room.group(flap);
    wax.position.set(0, -height * 0.6, 0.045);
    return { body, flap, halves: seal(wax) };
  };

  const chosen = Math.floor(random() * total);
  const letters = range(total).map((index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, total - row * columns);
    return {
      ...envelope(),
      home: {
        x: ((index % columns) - (inRow - 1) / 2) * 1.68 + (row % 2) * 0.3 - 0.15 * Number(rows > 1),
        y: 0.95 + ((rows - 1) / 2 - row) * 1.36,
        z: (random() - 0.5) * 0.9,
      },
      phase: random() * 6,
      lean: (random() - 0.5) * 0.24,
    };
  });
  const leaving = shuffled(range(total).filter((index) => index !== chosen), random);
  const exits = new Map(exitTimes(leaving, 1.4, end - 0.6).map((exit) => [exit.index, exit.time]));

  // It comes most of the way out, so the name sits above the pocket that still holds the card.
  const card = room.slab(
    { width: CARD.width, height: CARD.height, depth: 0.011, round: 0.005 },
    {
      edge: surfaces.gold,
      front: surfaces.face('', CARD.width, CARD.height, {
        finish: 'gold',
        keyline: 0.05,
        detail: 1200,
        decorate: (pen) => {
          pen.translate(0, -0.15);
          surfaces.write(pen, draw.winner, CARD.width - 0.3, 0.66, { maxLines: 3 });
          pen.translate(0, 0.15);
        },
      }),
      parent: at(letters, chosen).body,
    },
  );

  // Gold leaf runs ahead of every gust.
  const gusts = [...new Set([...exits.values()].map((time) => Math.round(time * 2) / 2))];
  const leaf = scatterFlakes(room, { count: FLAKES, size: 0.12 });
  const chance = seededRandom(11);
  const flakes: Flake[] = range(FLAKES).map((index) => {
    const gust = gusts[index % Math.max(1, gusts.length)] ?? 1.4;
    return {
      time: gust - 0.35 + chance() * 0.7,
      from: { x: -6.4 + chance() * 3, y: -0.6 + chance() * 4, z: -0.5 + chance() * 3 },
      push: { x: 6 + chance() * 6, y: 2.4 + chance() * 2.4, z: chance() - 0.5 },
    };
  });

  for (const gust of gusts) room.cue(gust - 0.4, 'whoosh', { length: 1.1, level: 0.9, pitch: 0.8 });
  for (const time of exits.values()) room.cue(time, 'flip', { level: 0.5, pitch: 0.7 + 0.4 * random(), pan: 0.4 });
  room.cue(end - 0.4, 'drumroll', { length: 1.35 });
  room.cue(end + 0.95, 'crack', { length: 0.2, level: 1.6 });
  room.cue(end + 1.2, 'tear', { length: 0.45 });
  room.cue(end + 1.6, 'whoosh', { length: 0.7, level: 0.6, pitch: 1.5 });
  room.cue(end + 2, 'win');

  return (time) => {
    const bring = easeInOut(span(time, end - 0.3, end + 0.75), 2.4);
    letters.forEach(({ body, flap, halves, home, phase, lean }, index) => {
      const enter = easeOut(span(time, -0.5 + (index % 7) * 0.06, 0.8 + (index % 7) * 0.06), 3);
      body.position.set(
        home.x + Math.sin(time * 0.7 + phase) * 0.08,
        home.y + Math.sin(time * 1.1 + phase) * 0.09 - (1 - enter) * 4,
        home.z,
      );
      body.rotation.set(Math.sin(time * 0.8 + phase) * 0.12, Math.sin(time * 0.6 + phase * 2) * 0.2, lean + Math.sin(time * 0.9 + phase) * 0.05);
      const goes = exits.get(index);
      if (goes !== undefined) {
        const since = Math.max(0, time - goes);
        const tug = Math.sin(span(time, goes - 0.5, goes) * Math.PI) * 0.22;
        body.position.x += 9 * since * since + 2 * since - tug;
        body.position.y += 1.4 * since + Math.sin(since * 6 + phase) * 0.3 * Math.min(1, since * 2);
        body.position.z += Math.sin(phase) * since * 1.6;
        body.rotation.x += since * (4 + (index % 3));
        body.rotation.y += since * (3 + (index % 4));
        body.rotation.z -= since * 2;
        body.visible = since < 1.6;
        return;
      }
      const steady = 1 - bring;
      const rise = easeInOut(span(time, end + 1.5, end + 2.4), 2);
      body.position.set(lerp(body.position.x, 0, bring), lerp(lerp(body.position.y, 0.78, bring), -0.06, rise), lerp(body.position.z, 1.4, bring));
      body.rotation.set(body.rotation.x * steady, body.rotation.y * steady, body.rotation.z * steady);
      body.scale.setScalar(lerp(1, LARGE, bring));
      // The wax cracks in two, the flap lifts, and the card comes out.
      const crack = overshoot(span(time, end + 0.95, end + 1.25), 1);
      const drop = easeIn(span(time, end + 1.1, end + 1.75), 2);
      halves.forEach((piece, side) => {
        const way = side === 0 ? 1 : -1;
        piece.position.set(way * (crack * 0.03 + drop * 0.3), -drop * 2.4, drop * 0.7);
        piece.rotation.set(drop * 3, 0, -way * (crack * 0.12 + drop * 1.6));
        piece.visible = drop < 1;
      });
      flap.rotation.x = -Math.PI * 1.03 * easeInOut(span(time, end + 1.2, end + 1.75), 2);
      // Folded right back, it stands behind the card rather than in front of it.
      flap.position.z = lerp(0.034, -0.045, span(time, end + 1.3, end + 1.6));
      const out = easeOut(span(time, end + 1.6, end + 2.5), 2.6);
      card.visible = out > 0;
      card.position.set(0, lerp(0, CARD.up, out), -0.008);
    });
    leaf.move(time, flakes);
  };
};
