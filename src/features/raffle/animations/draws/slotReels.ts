import {
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Path,
  PlaneGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector3,
  type Material,
} from 'three';
import { at, coast, easeInOut, lerp, overshoot, range, span } from '../room/motion';
import type { DrawBuilder } from '../room/room';
import { writeWords } from '../room/surfaces';
import { fillers } from '../room/cast';

const REEL = 1.5;
const ROUND = Math.PI * 2;
const WORDS = 10;
const ROW = (ROUND * REEL) / WORDS;
const WINDOW = 2.3;
const FINALE = 2.2;
const COINS = 90;
const COIN_FROM = 1.6;
const GRAVITY = 9;
/** Turning faster than this, the words smear as they would to the eye. */
const BLUR_SPEED = 3.4;

/** At most three reels: first name, the middle, and last name. */
function nameParts(name: string): string[] {
  const words = name.split(' ').filter(Boolean);
  if (words.length <= 3) return words;
  return [at(words, 0), words.slice(1, -1).join(' '), at(words, words.length - 1)];
}

/** A strip of paper wrapped round a drum, its picture upright at the front. */
function reelGeometry(width: number): PlaneGeometry {
  const strip = new PlaneGeometry(width, 1, 1, 90);
  const position = strip.getAttribute('position');
  const normals: number[] = [];
  range(position.count).forEach((index) => {
    const turn = (position.getY(index) + 0.5) * ROUND;
    position.setXYZ(index, position.getX(index), Math.sin(turn) * REEL, Math.cos(turn) * REEL);
    normals.push(0, Math.sin(turn), Math.cos(turn));
  });
  strip.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  return strip;
}

/** Reels in a gold cabinet stop one by one, spelling the winner's name part by part. */
export const slotReels: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const parts = nameParts(draw.winner);
  const letters = parts.map((part) => Math.max(4, part.length + 1));
  const sum = letters.reduce((all, count) => all + count, 0);
  const width = Math.min(8.8, Math.max(5, sum * 0.52));
  const gap = 0.07;
  const others = fillers(draw, 24).map(nameParts);

  room.floor();
  const machine = room.group();
  machine.position.y = 1.62;
  machine.scale.setScalar(0.92);

  let left = -width / 2;
  const reels = parts.map((part, order) => {
    const across = (width * at(letters, order)) / sum;
    const pool = others.map((name) => name[Math.min(order, name.length - 1)] ?? part);
    const place = Math.floor(random() * WORDS);
    const words = range(WORDS).map((index) =>
      index === place ? part : at(pool, Math.floor(random() * pool.length)),
    );
    const strip = (smears: readonly number[]) =>
      surfaces.face('', across - gap, ROUND * REEL, {
        finish: 'ivory',
        decorate: (pen, ink) => {
          words.forEach((word, index) => {
            pen.save();
            pen.translate(0, (index + 0.5 - WORDS / 2) * ROW);
            pen.fillStyle = ink;
            pen.globalAlpha = 1 / smears.length;
            for (const smear of smears) {
              pen.save();
              pen.translate(0, smear * ROW);
              writeWords(pen, word, across - gap - 0.22, ROW * 0.8, { maxLines: 1, largest: 0.66 });
              pen.restore();
            }
            pen.restore();
          });
        },
      });
    const sharp = strip([0]);
    const smeared = strip(range(17).map((index) => (index - 8) * 0.045));
    const reel = room.add(reelGeometry(across - gap), sharp, machine);
    reel.position.set(left + across / 2, 0, -REEL - 0.1);
    left += across;
    // How far the drum must turn to bring the winning word to the front.
    const rest = (1 - (place + 0.5) / WORDS) * ROUND;
    return { reel, sharp, smeared, rest };
  });

  const frameShape = new Shape();
  const outer = { x: width / 2 + 0.55, y: WINDOW / 2 + 0.5 };
  const corner = 0.32;
  frameShape.moveTo(-outer.x + corner, -outer.y);
  frameShape.lineTo(outer.x - corner, -outer.y);
  frameShape.quadraticCurveTo(outer.x, -outer.y, outer.x, -outer.y + corner);
  frameShape.lineTo(outer.x, outer.y - corner);
  frameShape.quadraticCurveTo(outer.x, outer.y, outer.x - corner, outer.y);
  frameShape.lineTo(-outer.x + corner, outer.y);
  frameShape.quadraticCurveTo(-outer.x, outer.y, -outer.x, outer.y - corner);
  frameShape.lineTo(-outer.x, -outer.y + corner);
  frameShape.quadraticCurveTo(-outer.x, -outer.y, -outer.x + corner, -outer.y);
  const hole = new Path();
  hole.moveTo(-width / 2 - 0.05, -WINDOW / 2);
  hole.lineTo(-width / 2 - 0.05, WINDOW / 2);
  hole.lineTo(width / 2 + 0.05, WINDOW / 2);
  hole.lineTo(width / 2 + 0.05, -WINDOW / 2);
  hole.closePath();
  frameShape.holes.push(hole);
  const frame = room.add(
    new ExtrudeGeometry(frameShape, { depth: 0.3, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 5 }),
    surfaces.gold,
    machine,
  );
  frame.position.z = 0;
  // A black groove follows the frame, as it does the number on the main screen.
  const groove = (y: number) => {
    const line = room.slab(
      { width: width + 0.5, height: 0.09, depth: 0.05, round: 0.02 },
      { edge: surfaces.lacquer, front: surfaces.lacquer, parent: machine },
    );
    line.position.set(0, y, 0.355);
  };
  groove(WINDOW / 2 + 0.26);
  groove(-WINDOW / 2 - 0.26);
  const inside = room.slab(
    { width: width + 0.9, height: WINDOW + 0.8, depth: 2.2, round: 0.2 },
    { edge: surfaces.lacquer, front: surfaces.lacquer, parent: machine },
  );
  inside.position.z = -REEL - 0.9;
  const foot = room.slab(
    { width: width + 1.7, height: 0.26, depth: 1.9, round: 0.08 },
    { edge: surfaces.gold, front: surfaces.gold, parent: machine },
  );
  foot.position.set(0, -outer.y - 0.15, -0.7);

  // The markers either side of the winning line.
  const marker = new Shape();
  marker.moveTo(0, 0);
  marker.lineTo(-0.36, 0.2);
  marker.lineTo(-0.36, -0.2);
  marker.closePath();
  const markerBody = new ExtrudeGeometry(marker, { depth: 0.05, bevelSize: 0.02, bevelThickness: 0.02 });
  for (const side of [-1, 1]) {
    const arrow = room.add(markerBody, surfaces.lacquer, machine);
    arrow.position.set(side * (width / 2 + 0.1), 0, 0.36);
    if (side === 1) arrow.rotation.y = Math.PI;
    if (side === 1) arrow.position.z = 0.43;
  }

  const lever = room.group(machine);
  lever.position.set(outer.x + 0.2, -0.35, -0.3);
  const joint = room.add(new CylinderGeometry(0.24, 0.24, 0.3, 40), surfaces.gold, lever);
  joint.rotation.z = Math.PI / 2;
  const arm = room.group(lever);
  room.add(new CylinderGeometry(0.055, 0.07, 1.5, 24), surfaces.gold, arm).position.set(0.16, 0.75, 0);
  room.add(new SphereGeometry(0.21, 40, 30), surfaces.ivory, arm).position.set(0.16, 1.6, 0);

  // At the end two shutters leave only the winning line in the window, and the machine pays out.
  const shutter = WINDOW / 2 - ROW * 0.54;
  const shutters = [-1, 1].map((side) => {
    const blind = room.group(machine);
    blind.position.set(0, (side * WINDOW) / 2, 0.08);
    const leaf = room.slab(
      { width: width + 0.1, height: shutter, depth: 0.06, round: 0.02 },
      { edge: surfaces.gold, front: surfaces.lacquer, parent: blind },
    );
    leaf.position.y = (-side * shutter) / 2;
    return blind;
  });
  const coins = new InstancedMesh(new CylinderGeometry(0.15, 0.15, 0.035, 32), surfaces.gold, COINS);
  coins.castShadow = true;
  coins.frustumCulled = false;
  room.scene.add(coins);
  const tossed = range(COINS).map(() => {
    const side = random() < 0.5 ? -1 : 1;
    return {
      wait: random() * 0.9,
      x: side * random() * 1.4,
      z: -1.9 - random() * 0.5,
      across: side * (0.5 + random() * 3.2),
      up: 4.4 + random() * 3,
      towards: random() * 1.6,
      spin: 5 + random() * 9,
    };
  });
  const matrix = new Matrix4();
  const place = new Vector3();
  const turned = new Quaternion();
  const lean = new Euler();
  const whole = new Vector3(1, 1, 1);
  const gone = new Vector3(0, 0, 0);

  const start = 0.75;
  const end = seconds - FINALE;
  const stops = reels.map((_, order) =>
    reels.length === 1
      ? end
      : lerp(Math.max(lerp(start, end, 0.45), end - 16), end, order / (reels.length - 1)),
  );
  const runs = reels.map(({ rest }, order) => {
    const length = at(stops, order) - start;
    // The last reel crawls the longest.
    const last = order === reels.length - 1;
    const run = coast(length, Math.min(last ? 8 : 4, length - 0.8), last ? 3 : 2.2);
    return { total: Math.max(2, Math.round(run.atSpeed * 1.5)) * ROUND + rest, share: run.share };
  });
  const turnAt = (order: number, time: number) => {
    const run = at(runs, order);
    return run.total * run.share(time - start);
  };

  return (time) => {
    reels.forEach(({ reel, sharp, smeared }, order) => {
      const turn = turnAt(order, time);
      const speed = (turn - turnAt(order, time - 0.02)) / 0.02;
      const next: Material = speed > BLUR_SPEED ? smeared : sharp;
      if (reel.material !== next) reel.material = next;
      // The drum knocks against its stop and settles.
      const since = time - at(stops, order);
      const knock = since > 0 ? 0.05 * Math.exp(-since * 9) * Math.sin(since * 34) : 0;
      reel.rotation.x = turn + knock;
    });
    const pull = time < start ? easeInOut(span(time, 0.15, start - 0.1), 2) : 1 - overshoot(span(time, start, start + 0.6));
    arm.rotation.x = pull * 1.5;
    const jolt = Math.max(0, ...stops.map((stop) => (time > stop ? Math.exp(-(time - stop) * 10) : 0)));
    machine.position.y = 1.62 - jolt * 0.03;
    const paid = end + 0.35;
    const close = easeInOut(span(time, paid, paid + 0.6), 2);
    for (const blind of shutters) blind.scale.y = Math.max(0.001, close);
    tossed.forEach((coin, index) => {
      const since = Math.max(0, time - paid - coin.wait);
      // Up from behind the machine, down to the floor, and flat once it lands.
      const lands = (coin.up + Math.sqrt(coin.up ** 2 + 2 * GRAVITY * COIN_FROM)) / GRAVITY;
      const flying = Math.min(since, lands);
      place.set(
        coin.x + coin.across * flying,
        COIN_FROM + coin.up * flying - (GRAVITY / 2) * flying ** 2 + 0.03,
        coin.z + coin.towards * flying,
      );
      const tumble = coin.spin * (lands - flying);
      turned.setFromEuler(lean.set(tumble, 0, tumble * 0.6));
      coins.setMatrixAt(index, matrix.compose(place, turned, since > 0 ? whole : gone));
    });
    coins.instanceMatrix.needsUpdate = true;

    const closer = easeInOut(span(time, end - Math.min(4, end * 0.35), end + 0.4), 2.2);
    const result = easeInOut(span(time, end + 0.2, end + 1.3), 2.2);
    room.camera.position.set(0, lerp(1.35, 1.5, closer), lerp(9.6, width > 7 ? 9 : 7.8, closer));
    // Looking lower lifts the machine clear of the prize's name.
    room.camera.lookAt(0, lerp(lerp(0.95, 1.55, closer), 0.78, result), 0);
    const cheer = span(time, end, end + 0.9);
    room.dim(1 + 0.35 * Math.sin(cheer * Math.PI));
  };
};
