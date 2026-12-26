import { CylinderGeometry, ExtrudeGeometry, Path, Shape, Vector3 } from 'three';
import { exitTimes } from '../room/cast';
import { at, easeIn, easeInOut, lerp, overshoot, range, seededRandom, span } from '../room/motion';
import type { DrawBuilder } from '../room/room';

const PUCK = 0.52;
const STEP = 1 / 120;
const FINALE = 2.4;
const RINGS = [3.75, 3.15, 2.55, 1.95, 1.4];
const DEPTH = 0.26;
const FULL = 14;
/** Pucks closing in on each other slower than this touch without a sound. */
const LOUD = 0.9;
/** The rings that open round the winner at the end, each from its inner edge to its outer. */
const TARGET = [
  { inner: 0.98, outer: 1.32 },
  { inner: 1.4, outer: 1.74 },
  { inner: 1.82, outer: 2.16 },
];

interface Puck {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  outAt: number | null;
}

/** The pucks slide and knock about; at each exit the one nearest the edge is sent over it. */
function createBout(count: number, seed: number, exits: readonly number[], floorAt: (time: number) => number) {
  const random = seededRandom(seed);
  const pucks: Puck[] = range(count).map((index) => {
    const ring = index < 5 ? 1.05 : 2.55;
    const around = index < 5 ? (index / Math.min(5, count)) * Math.PI * 2 : ((index - 5) / Math.max(1, count - 5)) * Math.PI * 2 + 0.3;
    return { x: Math.cos(around) * ring, y: 0, z: Math.sin(around) * ring, vx: 0, vy: 0, vz: 0, outAt: null };
  });
  const knocks: { time: number; force: number; x: number }[] = [];
  let gone = 0;
  let time = 0;
  const step = () => {
    const edge = floorAt(time) - PUCK;
    const inside = pucks.filter((puck) => puck.outAt === null);
    while (gone < exits.length && time >= at(exits, gone) && inside.length > 1) {
      const loser = inside.reduce((far, puck) => (Math.hypot(puck.x, puck.z) > Math.hypot(far.x, far.z) ? puck : far));
      const out = Math.hypot(loser.x, loser.z) || 1;
      loser.outAt = time;
      loser.vx = (loser.x / out) * 4.6 + loser.vx * 0.3;
      loser.vz = (loser.z / out) * 4.6 + loser.vz * 0.3;
      inside.splice(inside.indexOf(loser), 1);
      gone += 1;
    }
    for (const puck of pucks) {
      if (puck.outAt === null) {
        // Never quite still: small shoves keep the pucks meeting.
        const lively = inside.length === 1 ? 0 : 15;
        puck.vx += (random() - 0.5) * lively * STEP * 6;
        puck.vz += (random() - 0.5) * lively * STEP * 6;
        const calm = inside.length === 1 ? 0.95 : 0.9965;
        puck.vx *= calm;
        puck.vz *= calm;
        const speed = Math.hypot(puck.vx, puck.vz);
        if (speed > 3.4) {
          puck.vx *= 3.4 / speed;
          puck.vz *= 3.4 / speed;
        }
        const out = Math.hypot(puck.x, puck.z);
        if (out > edge) {
          const nx = puck.x / out;
          const nz = puck.z / out;
          puck.x = nx * edge;
          puck.z = nz * edge;
          const outward = puck.vx * nx + puck.vz * nz;
          if (outward > 0) {
            puck.vx -= 1.9 * outward * nx;
            puck.vz -= 1.9 * outward * nz;
          }
        }
      } else if (Math.hypot(puck.x, puck.z) > floorAt(time) - 0.05) puck.vy -= 9 * STEP;
      puck.x += puck.vx * STEP;
      puck.y += puck.vy * STEP;
      puck.z += puck.vz * STEP;
    }
    inside.forEach((one, a) => {
      inside.slice(a + 1).forEach((two) => {
        const dx = two.x - one.x;
        const dz = two.z - one.z;
        const apart = Math.hypot(dx, dz);
        if (apart >= PUCK * 2 || apart === 0) return;
        const nx = dx / apart;
        const nz = dz / apart;
        const overlap = (PUCK * 2 - apart) / 2;
        one.x -= nx * overlap;
        one.z -= nz * overlap;
        two.x += nx * overlap;
        two.z += nz * overlap;
        const closing = (one.vx - two.vx) * nx + (one.vz - two.vz) * nz;
        if (closing <= 0) return;
        if (closing > LOUD) knocks.push({ time, force: closing, x: one.x });
        one.vx -= closing * nx * 0.97;
        one.vz -= closing * nz * 0.97;
        two.vx += closing * nx * 0.97;
        two.vz += closing * nz * 0.97;
      });
    });
    time += STEP;
  };
  return {
    pucks,
    /** Every knock hard enough to hear. */
    knocks,
    runTo: (until: number) => {
      while (time < until) step();
    },
  };
}

function ringGeometry(outer: number, inner: number): ExtrudeGeometry {
  const shape = new Shape();
  shape.absarc(0, 0, outer, 0, Math.PI * 2, false);
  if (inner > 0) {
    const hole = new Path();
    hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const ring = new ExtrudeGeometry(shape, { depth: DEPTH, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 72 });
  ring.rotateX(-Math.PI / 2);
  ring.translate(0, -DEPTH - 0.03, 0);
  return ring;
}

/** Pucks with names knock about on a round floor that falls away ring by ring. */
export const shrinkingRing: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const count = Math.min(FULL, draw.others.length + 1);
  const end = seconds - FINALE;
  const exits = exitTimes(range(count - 1), 1.5, end - 0.35, 4).map((exit) => exit.time);
  // A ring drops when the pucks left could still move about without it.
  const roomy = [9, 6, 4, 2];
  const drops = roomy.map((left) => {
    const needed = count - left;
    return needed <= 0 ? 0.7 : at(exits, Math.min(exits.length - 1, needed - 1)) + 0.45;
  });
  const floorAt = (time: number) => {
    const fallen = drops.filter((drop) => time >= drop).length;
    const next = at(RINGS, Math.min(RINGS.length - 1, fallen));
    const before = at(RINGS, Math.max(0, fallen - 1));
    const since = fallen === 0 ? 1 : span(time, at(drops, fallen - 1) - 0.01, at(drops, fallen - 1) + 0.3);
    return lerp(before, next, since);
  };

  // Played through once in secret to learn which puck is left; that one gets the winner's name.
  const seed = Math.floor(random() * 1e9);
  const rehearsal = createBout(count, seed, exits, floorAt);
  rehearsal.runTo(end + 0.5);
  const survivor = Math.max(0, rehearsal.pucks.findIndex((puck) => puck.outAt === null));
  const bout = createBout(count, seed, exits, floorAt);
  const others = draw.others.slice(0, count - 1);
  const names = [...others.slice(0, survivor), draw.winner, ...others.slice(survivor)];

  const arena = room.group();
  arena.position.set(0, -0.15, -0.6);
  const finishes = [surfaces.lacquer, surfaces.brushed];
  const floors = RINGS.map((outer, index) => {
    const inner = RINGS[index + 1] ?? 0;
    return room.add(ringGeometry(outer - 0.02, inner === 0 ? 0 : inner + 0.02), at(finishes, index % 2), arena);
  });
  const body = new CylinderGeometry(PUCK, PUCK, 0.2, 60);
  const cap = new CylinderGeometry(PUCK * 0.9, PUCK * 0.9, 0.02, 60);
  // A cylinder's lid carries its picture sideways to the room.
  cap.rotateY(Math.PI / 2);
  const discs = names.map((name, index) => {
    const puck = room.group(arena);
    room.add(body, surfaces.gold, puck);
    const top = surfaces.face('', PUCK * 1.8, PUCK * 1.8, {
      finish: (index + survivor) % 2 === 0 ? 'ivory' : 'lacquer',
      decorate: (pen) => surfaces.write(pen, name, 0.8, 0.5, { maxLines: 3 }),
      detail: index === survivor ? 900 : 480,
    });
    const lid = room.add(cap, [surfaces.gold, top, surfaces.gold], puck);
    lid.position.y = 0.105;
    return puck;
  });
  // The floor's rings come back, standing, as the target the winner is the middle of.
  const target = room.group();
  target.position.set(0, 1.62, 4);
  target.scale.setScalar(1.13);
  const rings = TARGET.map(({ inner, outer }, index) => {
    const ring = room.add(ringGeometry(outer, inner), index % 2 === 0 ? surfaces.lacquer : surfaces.brushed, target);
    ring.rotation.x = Math.PI / 2;
    return ring;
  });
  const middle = new Vector3();

  for (const { time, force, x } of rehearsal.knocks) {
    if (time < end) room.cue(time, 'knock', { level: Math.min(1, force / 3.5), pitch: 0.9 + 0.3 * random(), pan: x / 4 });
  }
  for (const { outAt, x } of rehearsal.pucks) {
    if (outAt !== null) room.cue(outAt, 'whoosh', { length: 0.7, level: 0.7, pan: Math.sign(x) * 0.5 });
  }
  drops.forEach((drop) => {
    room.cue(drop - 0.6, 'rumble', { length: 0.9 });
    room.cue(drop, 'thud', { pitch: 0.8 });
  });
  room.cue(end + 0.1, 'whoosh', { length: 1 });
  room.cue(end + 0.95, 'win');

  return (time) => {
    bout.runTo(time);
    floors.forEach((floor, index) => {
      const drop = drops[index] ?? Infinity;
      const shiver = time > drop - 0.6 && time < drop ? Math.sin(time * 70) * 0.012 : 0;
      const since = Math.max(0, time - drop);
      floor.position.y = shiver - 4.5 * since * since;
      floor.rotation.x = since * 0.25 * (index % 2 === 0 ? 1 : -1);
      floor.visible = since < 1.6;
    });
    const alone = easeInOut(span(time, end + 0.1, end + 1.25), 2.5);
    rings.forEach((ring, index) => {
      const opens = end + 0.75 + index * 0.16;
      const open = overshoot(span(time, opens, opens + 0.6), 1);
      ring.visible = open > 0;
      ring.scale.setScalar(Math.max(0.001, open));
      ring.position.z = -index * 0.16;
      ring.rotation.z = (1 - open) * (index % 2 === 0 ? 1.5 : -1.5);
    });
    discs.forEach((disc, index) => {
      const puck = at(bout.pucks, index);
      const enter = overshoot(span(time, -0.4 + index * 0.04, 0.4 + index * 0.04), 1.2);
      disc.position.set(puck.x, puck.y + 0.1 + (1 - enter) * 3, puck.z);
      const tumbling = puck.outAt === null ? 0 : easeIn(span(time, puck.outAt + 0.15, puck.outAt + 1.4), 1.2);
      disc.rotation.set(tumbling * 7 * Math.sign(puck.vz || 1), 0, -tumbling * 7 * Math.sign(puck.vx || 1));
      disc.visible = puck.y > -9;
      if (index !== survivor) return;
      disc.position.lerp(middle.set(0, 1.77, 4.9), alone);
      disc.position.y += Math.sin(alone * Math.PI) * 0.4;
      disc.rotation.set(alone * (Math.PI / 2 - 0.03), 0, 0);
      disc.scale.setScalar(lerp(1, 1.95, alone));
    });
    const near = easeInOut(span(time, end * 0.45, end), 2) * (1 - alone);
    room.camera.position.set(0, lerp(lerp(6.2, 5.2, near), 1.6, alone), lerp(lerp(7.4, 5.7, near), 9.6, alone));
    room.camera.lookAt(0, lerp(lerp(0.1, -0.1, near), 0.85, alone), lerp(-0.45, 0, alone));
  };
};
