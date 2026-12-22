import { CatmullRomCurve3, CylinderGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { at, clamp01, easeIn, easeInOut, easeOut, lerp, overshoot, range, seededRandom, smooth, span } from '../room/motion';
import type { DrawBuilder } from '../room/room';

const CAPSULE = 0.43;
const PILE = 30;
const FINALE = 2.9;
const RAIL = 3.5;
const HALF_WIDTH = 3.5;
const HALF_DEPTH = 0.95;
const CLAW_DROP = 0.62;

/** Capsules dropped into the tray and left to settle, before anyone sees them. */
function settledPile(seed: number): Vector3[] {
  const random = seededRandom(seed);
  const pile = range(PILE).map(
    (index) => new Vector3((random() - 0.5) * 6, 0.6 + index * 0.14, (random() - 0.5) * 1.4),
  );
  const speeds = pile.map(() => new Vector3());
  const apart = new Vector3();
  range(520).forEach(() => {
    pile.forEach((capsule, index) => {
      const speed = at(speeds, index);
      speed.y -= 0.0022;
      speed.multiplyScalar(0.96);
      capsule.add(speed);
    });
    range(3).forEach(() => {
      pile.forEach((one, a) => {
        pile.slice(a + 1).forEach((two) => {
          apart.subVectors(two, one);
          const distance = apart.length();
          if (distance >= CAPSULE * 2 || distance === 0) return;
          apart.multiplyScalar((CAPSULE * 2 - distance) / distance / 2);
          one.sub(apart);
          two.add(apart);
        });
        one.x = Math.min(HALF_WIDTH - CAPSULE, Math.max(-HALF_WIDTH + CAPSULE, one.x));
        one.z = Math.min(HALF_DEPTH - CAPSULE, Math.max(-HALF_DEPTH + CAPSULE, one.z));
        if (one.y < CAPSULE + 0.12) {
          one.y = CAPSULE + 0.12;
          at(speeds, a).y = 0;
        }
      });
    });
  });
  return pile;
}

/** A gold claw picks through a heap of capsules, lets one or two slip, then brings one home. */
export const clawMachine: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  room.floor();

  const post = new CylinderGeometry(0.07, 0.07, RAIL + 0.35, 24);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const leg = room.add(post, surfaces.gold);
      leg.position.set(x * (HALF_WIDTH + 0.12), (RAIL + 0.35) / 2, z * (HALF_DEPTH + 0.1));
    }
  }
  const tray = (depth: number, z: number, height: number) => {
    const part = room.slab({ width: HALF_WIDTH * 2 + 0.4, height, depth, round: 0.05 }, { edge: surfaces.gold, front: surfaces.lacquer });
    part.position.set(0, height / 2, z);
  };
  tray(HALF_DEPTH * 2, 0, 0.12);
  tray(0.1, HALF_DEPTH + 0.1, 0.5);
  tray(0.1, -HALF_DEPTH - 0.1, 0.7);
  for (const z of [-0.14, 0.14]) {
    const rail = room.add(new CylinderGeometry(0.045, 0.045, HALF_WIDTH * 2 + 0.3, 20), surfaces.gold);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, RAIL, z);
  }

  const shells = [surfaces.ivory, surfaces.gold, surfaces.lacquer, surfaces.ivory, surfaces.deep];
  const upper = new SphereGeometry(CAPSULE, 44, 22, 0, Math.PI * 2, 0, Math.PI / 2);
  const lower = new SphereGeometry(CAPSULE, 44, 22, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const seam = new TorusGeometry(CAPSULE, 0.022, 12, 60);
  const pile = settledPile(Math.floor(random() * 1e6));
  const capsules = pile.map((home, index) => {
    const body = room.group();
    const top = room.group(body);
    room.add(upper, at(shells, index % shells.length), top);
    const bottom = room.group(body);
    room.add(lower, at(shells, (index + 2) % shells.length), bottom);
    const ring = room.add(seam, surfaces.gold, bottom);
    ring.rotation.x = Math.PI / 2;
    const rest = { x: random() * 1.6 - 0.8, y: random() * 6, z: random() * 1.6 - 0.8 };
    return { body, top, bottom, home, rest };
  });

  // It goes for capsules on top of the heap, well apart from each other.
  const end = seconds - FINALE;
  const slips = Math.max(1, Math.min(6, Math.round((end - 3.2) / 5.2)));
  const topmost = range(PILE).filter((index) =>
    pile.every((other, place) => {
      const mine = at(pile, index);
      return place === index || other.y < mine.y + 0.1 || Math.hypot(other.x - mine.x, other.z - mine.z) > CAPSULE * 1.5;
    }),
  );
  const targets: number[] = [];
  range(slips + 1).forEach(() => {
    const open = topmost.filter((index) => !targets.includes(index));
    const before = targets.at(-1);
    const far = open.filter((index) => before === undefined || Math.abs(at(pile, index).x - at(pile, before).x) > 1.5);
    const from = far.length > 0 ? far : open;
    targets.push(from[Math.floor(random() * from.length)] ?? 0);
  });
  const prize = at(targets, slips);
  const lengths = targets.map((_, turn) => (turn === slips ? 1.25 : 1));
  const unit = (end - 0.4) / lengths.reduce((sum, length) => sum + length, 0);
  let begins = 0.4;
  const turns = targets.map((target, turn) => {
    const length = at(lengths, turn) * unit;
    const from = begins;
    begins += length;
    // How high the slipping ones get before the claw loses them.
    return { target, from, length, height: 0.9 + random() * 0.7, holds: turn === slips };
  });

  const trolley = room.group();
  const cart = room.slab({ width: 0.72, height: 0.26, depth: 0.62, round: 0.07 }, { edge: surfaces.gold, front: surfaces.lacquer, parent: trolley });
  cart.position.y = RAIL + 0.02;
  const cable = room.add(new CylinderGeometry(0.026, 0.026, 1, 12), surfaces.gold, trolley);
  const claw = room.group(trolley);
  room.add(new CylinderGeometry(0.17, 0.23, 0.26, 40), surfaces.gold, claw);
  room.add(new SphereGeometry(0.15, 30, 22), surfaces.lacquer, claw).position.y = -0.12;
  const finger = new TubeGeometry(
    new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0.34, -0.12, 0), new Vector3(0.52, -0.46, 0), new Vector3(0.4, -0.84, 0), new Vector3(0.2, -0.98, 0)]),
    40,
    0.048,
    14,
  );
  const fingers = range(3).map((index) => {
    const root = room.group(claw);
    root.rotation.y = (index / 3) * Math.PI * 2 + Math.PI / 6;
    const joint = room.group(root);
    joint.position.x = 0.1;
    room.add(finger, surfaces.gold, joint);
    return joint;
  });

  const size = { width: 4.3, height: 2, depth: 0.05, round: 0.02 };
  const slip = room.slab(size, {
    edge: surfaces.gold,
    front: surfaces.face(draw.winner, size.width, size.height, { finish: 'ivory', margin: 0.26, keyline: 0.1, detail: 380 }),
  });
  const chance = random() * 10;

  return (time) => {
    const turnIndex = Math.max(0, turns.findLastIndex((turn) => time >= turn.from));
    const turn = at(turns, turnIndex);
    const share = clamp01((time - turn.from) / turn.length);
    const home = at(pile, turn.target);
    const before = turnIndex === 0 ? { x: 0, z: 0 } : at(pile, at(turns, turnIndex - 1).target);
    // Across, a wobble over the capsule, down, close, up.
    const go = easeInOut(span(share, 0, 0.3), 2.4);
    const down = easeInOut(span(share, 0.36, 0.54), 2);
    const grip = smooth(span(share, 0.55, 0.62));
    const up = easeInOut(span(share, 0.64, turn.holds ? 1 : 0.94), 1.8);
    const doubt = Math.sin(span(share, 0.26, 0.38) * Math.PI * 2) * 0.12;
    const x = lerp(before.x, home.x, go) + doubt;
    const z = lerp(before.z, home.z, go) * 0.9;
    const rest = RAIL - CLAW_DROP;
    const low = home.y + 0.62;
    const y = lerp(lerp(rest, low, down), rest, up);

    // The capsule that gets away falls out part of the way up.
    const slipAt = turn.holds ? Infinity : Math.min(0.9, 0.64 + 0.3 * (turn.height / (rest - low + 0.4)) ** 0.6);
    const lost = !turn.holds && share > slipAt;
    const sway = Math.sin(time * 5.2 + chance) * (0.05 + 0.1 * (up > 0 && up < 1 ? 1 : 0)) + (go > 0 && go < 1 ? (home.x > before.x ? -0.16 : 0.16) * Math.sin(go * Math.PI) : 0);
    trolley.position.set(x, 0, z);
    claw.position.y = y;
    claw.rotation.z = sway * 0.5;
    cable.position.y = (RAIL + y) / 2;
    cable.scale.y = Math.max(0.01, RAIL - y);
    const bring = easeInOut(span(time, end, end + 1.05), 2.3);
    const open = time > end ? smooth(span(time, end, end + 0.3)) : lost ? smooth(span(share, slipAt, slipAt + 0.03)) * (1 - span(share, 0.96, 1) * 0.2) : 1 - grip;
    fingers.forEach((joint) => {
      joint.rotation.z = lerp(-0.1, 0.62, open);
    });

    capsules.forEach(({ body, top, bottom, home: spot, rest: turned }, index) => {
      body.position.copy(spot);
      body.rotation.set(turned.x, turned.y, turned.z);
      body.scale.setScalar(1);
      top.position.y = 0;
      bottom.position.y = 0;
      if (index === turn.target && grip > 0.5 && time <= end + 0.001) {
        const held = { x: x + sway * 0.3, y: y - 0.62, z };
        if (!lost) body.position.set(held.x, held.y, held.z);
        else {
          const since = (share - slipAt) * turn.length;
          const heightThen = lerp(low, rest, easeInOut(span(slipAt, 0.64, 0.94), 1.8)) - 0.62;
          const drop = heightThen - 4.6 * since * since;
          const bounce = Math.max(0, since - Math.sqrt(Math.max(0, heightThen - spot.y) / 4.6));
          body.position.set(lerp(held.x, spot.x, Math.min(1, since * 3)), Math.max(spot.y + 0.16 * Math.abs(Math.sin(bounce * 9)) * Math.exp(-bounce * 5), drop), lerp(z, spot.z, Math.min(1, since * 3)));
          body.rotation.x += Math.max(0, 1 - since) * since * 6;
        }
      }
      if (index !== prize || time <= end) return;
      // Out it comes to the front, and the halves part.
      const start = { x: at(pile, prize).x, y: rest - 0.62, z: at(pile, prize).z * 0.9 };
      body.position.set(lerp(start.x, 0, bring), lerp(start.y, 1, bring) + Math.sin(bring * Math.PI) * 0.25, lerp(start.z, 3.5, bring));
      body.rotation.set(turned.x * (1 - bring), turned.y * (1 - bring) + bring * 0.5, turned.z * (1 - bring) - bring * 0.12);
      const part = overshoot(span(time, end + 1.15, end + 1.6), 0.6);
      const away = easeIn(span(time, end + 1.3, end + 2.1), 1.5);
      body.scale.setScalar(lerp(1, 2.3, bring));
      top.position.y = part * 0.55 + away * 2.2;
      bottom.position.y = -part * 0.55 - away * 2.2;
      body.position.x += Math.sin(time * 60) * 0.03 * span(time, end + 0.85, end + 1.1) * Number(part === 0);
    });
    const unfold = overshoot(span(time, end + 1.2, end + 1.95), 0.7);
    slip.visible = unfold > 0.001;
    slip.position.set(0, 1, 3.6);
    slip.scale.set(lerp(0.12, 1, unfold), lerp(0.2, 1, easeOut(span(time, end + 1.3, end + 2), 2)), 1);
    const closer = easeInOut(span(time, end - 0.3, end + 1), 2);
    room.camera.position.set(0, lerp(1.95, 1.5, closer), lerp(9.7, 9.4, closer));
    room.camera.lookAt(0, lerp(1.55, 1, closer), 0);
  };
};
