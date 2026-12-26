import { Color, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { castOf, exitTimes } from '../room/cast';
import { at, easeIn, easeInOut, easeOut, lerp, overshoot, smooth, span } from '../room/motion';
import { resultHeight, type DrawBuilder } from '../room/room';

const FINALE = 2.4;
const HEIGHT = 0.95;
const RINGS = [2, 2.95, 3.85];
/** Names ride on top of their ring, so its wire never crosses the letters. */
const RIDE = 0.4;
const TILT = 0.34;
const FEW = 3;
const FLING = 0.9;
const PLANET = 1.55;
/** How far the rings lie over once the planet is in the middle of them. */
const RING_TILT = 0.44;
const WIDER = 1.1;
const MOONS = [
  { size: 0.14, from: 0.35, speed: 0.5 },
  { size: 0.19, from: 2.5, speed: 0.36 },
  { size: 0.24, from: 5.7, speed: 0.26 },
];

/** Names circle a small sun; it pulls harder and flings them out, until one falls into it. */
export const orbit: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const cast = castOf(draw, seconds < 20 ? 12 : 18);
  const count = cast.names.length;
  const end = seconds - FINALE;
  const exits = exitTimes(cast.leaving, 1.3, end - 0.9);
  const exitOf = new Map(exits.map((exit) => [exit.index, exit.time]));
  const fewAt = Math.max(0.6, ...exits.slice(0, Math.max(0, exits.length - FEW + 1)).map((exit) => exit.time));
  const few = cast.names.map((_, index) => index).filter((index) => (exitOf.get(index) ?? Infinity) > fewAt);

  const system = room.group();
  system.position.y = HEIGHT;
  const glow = surfaces.gold.clone();
  glow.metalness = 0;
  glow.roughness = 0.6;
  const sun = room.add(new SphereGeometry(0.72, 64, 48), glow, system);
  sun.castShadow = false;
  const [calm, bright] = surfaces.look.sun;
  const dusk = new Color(...calm);
  const noon = new Color(...bright);
  const plane = room.group(system);
  plane.rotation.set(TILT, 0, 0.09);
  const tracks = RINGS.map((radius) => {
    const track = room.add(new TorusGeometry(radius, 0.018, 10, 220), surfaces.gold, plane);
    track.rotation.x = Math.PI / 2;
    return track;
  });

  // What the last name becomes: a dark planet, named in gold, with the rings about it.
  const planet = room.add(
    new SphereGeometry(PLANET, 96, 72),
    surfaces.face('', 4, 2, {
      finish: 'lacquer',
      detail: 512,
      decorate: (pen, ink) => {
        // The sheet wraps the whole sphere, and its front is a quarter of the way along.
        pen.translate(-1, 0);
        pen.fillStyle = ink;
        surfaces.write(pen, draw.winner, 1.16, 0.8, { maxLines: 3 });
        pen.translate(1, 0);
      },
    }),
    system,
  );
  const moons = MOONS.map(({ size: radius, ...path }) => ({
    ...path,
    moon: room.add(new SphereGeometry(radius, 40, 30), surfaces.gold, plane),
  }));

  const size = { width: 1.72, height: 0.72 };
  const bodies = cast.names.map((name, index) => {
    const ring = index % RINGS.length;
    const inRing = Math.ceil((count - ring) / RINGS.length);
    const face = surfaces.face(name, size.width, size.height, {
      finish: index % 2 === 0 ? 'ivory' : 'lacquer',
      margin: 0.1,
      keyline: index % 2 === 0 ? undefined : 0.045,
      detail: index === cast.winner ? 620 : 360,
    });
    const plate = room.slab(
      { ...size, depth: 0.1, round: 0.045 },
      { edge: surfaces.gold, front: face, back: surfaces.lacquer, parent: system },
    );
    return { plate, ring, start: (Math.floor(index / RINGS.length) / inRing) * Math.PI * 2 + ring * 0.8, lean: random() - 0.5 };
  });
  // Quicker and quicker, with a lurch each time the sun throws something out.
  const travelled = (time: number) => 0.32 * time + (2.6 * time ** 2.1) / seconds ** 1.35;
  const placed = new Vector3();
  const flung = new Vector3();

  const onTrack = (index: number, time: number, target: Vector3) => {
    const body = bodies[index];
    if (!body) return target;
    const order = few.indexOf(index);
    const gather = order === -1 ? 0 : easeInOut(span(time, fewAt + 0.2, fewAt + 1.4), 2);
    const radius = lerp(RINGS[body.ring] ?? 2, 2.6, gather);
    const around = body.start + travelled(time) * lerp(1.6 - body.ring * 0.35, 1.45, gather);
    // The last few share one ring, evenly apart.
    const nose = (few[0] === undefined ? 0 : (bodies[few[0]]?.start ?? 0)) + travelled(time) * 1.45 + (order / few.length) * Math.PI * 2;
    const angle = order === -1 ? around : around + Math.atan2(Math.sin(nose - around), Math.cos(nose - around)) * gather;
    return target.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius).applyEuler(plane.rotation);
  };

  room.cue(0, 'hum', { length: end });
  for (const { index, time } of exits) {
    room.cue(time - 0.1, 'whoosh', { length: 0.55, pitch: 1.5, level: 0.8, pan: onTrack(index, time, placed).x / 4 });
  }
  room.cue(end - 1.2, 'riser', { length: 1.3 });
  room.cue(end + 0.35, 'win');

  return (time) => {
    const alone = easeInOut(span(time, end + 0.1, end + 1.15), 2.4);
    const fall = easeIn(span(time, end - 0.9, end + 0.1), 1.6);
    bodies.forEach(({ plate, lean }, index) => {
      const goes = exitOf.get(index) ?? Infinity;
      const gather = few.includes(index) ? easeInOut(span(time, fewAt + 0.2, fewAt + 1.4), 2) : 0;
      onTrack(index, Math.min(time, goes), placed);
      let scale = lerp(1, 1.4, gather) * overshoot(span(time, -0.5 + index * 0.03, 0.4 + index * 0.03));
      plate.rotation.set(0, 0, 0);
      if (time > goes) {
        const since = time - goes;
        // It leaves along the way it was already going.
        onTrack(index, goes - 0.04, flung);
        flung.subVectors(placed, flung).normalize();
        placed.addScaledVector(flung, 4 * since + 16 * since * since);
        placed.y += 1.5 * since * lean;
        plate.rotation.set(since * 5 * lean, since * 4, since * 6 * lean);
        plate.visible = since < FLING;
      } else plate.visible = true;
      if (index === cast.winner) {
        const spiral = 1 - fall;
        const turn = fall * 7;
        const { x, z } = placed;
        placed.set((x * Math.cos(turn) - z * Math.sin(turn)) * spiral, placed.y * spiral, (x * Math.sin(turn) + z * Math.cos(turn)) * spiral);
        scale *= lerp(1, 0.25, fall);
        plate.rotation.y = fall * 6;
        plate.visible = fall < 1;
      }
      plate.position.copy(placed);
      plate.position.y += RIDE * scale * (1 - (index === cast.winner ? fall : 0));
      plate.scale.setScalar(Math.max(0.001, scale));
    });
    const pulse = exits.reduce((sum, { time: goes }) => sum + (time > goes - 0.15 ? Math.exp(-((time - goes) * 6 + 0.9)) : 0), 0);
    const burst = Math.sin(span(time, end - 0.1, end + 0.9) * Math.PI);
    const heat = Math.min(1, 0.25 * smooth(time / end) + pulse * 0.5) + burst;
    glow.emissive.lerpColors(dusk, noon, Math.min(1, heat));
    sun.scale.setScalar(Math.max(0.001, (1 + 0.1 * Math.min(1.5, pulse) + burst * 0.5) * (1 - alone)));
    const born = overshoot(span(time, end + 0.1, end + 1.1), 0.8);
    planet.visible = born > 0;
    planet.scale.setScalar(Math.max(0.001, born));
    planet.rotation.y = (1 - easeOut(span(time, end + 0.1, end + 1.7), 2.4)) * -9;
    system.position.y = lerp(HEIGHT, resultHeight(0), alone);
    plane.rotation.x = lerp(TILT, RING_TILT, alone);
    moons.forEach(({ moon, from, speed }, index) => {
      const around = from + Math.max(0, time - end) * speed;
      const radius = at(RINGS, index) * WIDER;
      moon.position.set(Math.cos(around) * radius, 0, Math.sin(around) * radius);
      moon.scale.setScalar(Math.max(0.001, alone));
    });
    tracks.forEach((track, index) => track.scale.setScalar(easeOut(span(time, -0.4 + index * 0.12, 0.8 + index * 0.12)) * lerp(1, WIDER, alone)));
  };
};
