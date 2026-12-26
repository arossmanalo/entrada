import { CylinderGeometry, ExtrudeGeometry, Quaternion, Shape, TorusGeometry, Vector3 } from 'three';
import { castOf } from '../room/cast';
import { at, beats, easeInOut, easeOut, lerp, overshoot, range, shuffled, span } from '../room/motion';
import { resultHeight, type DrawBuilder } from '../room/room';

const FINALE = 2.4;
const TRAVEL = 0.62;
/** The winner's star at the end, from its middle to a long point. */
const GREAT_STAR = 1.95;

/** A star with four long points and four short ones. */
function starShape(size: number): Shape {
  const shape = new Shape();
  range(16).forEach((index) => {
    const reach = index % 2 === 1 ? 0.27 : index % 4 === 0 ? 1 : 0.56;
    const around = (index / 16) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(around) * reach * size;
    const y = Math.sin(around) * reach * size;
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  return shape;
}

/** A gold sight sweeps a field of stars, lingers on one after another, and locks on to one. */
export const starLock: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const cast = castOf(draw, 24);
  const count = cast.names.length;
  const end = seconds - FINALE;
  const stops = Math.min(cast.leaving.length, Math.max(1, Math.round((end - 0.6) / 1.75)));

  // Scattered over an uneven grid, so no two names ever sit on top of each other.
  const columns = Math.ceil(Math.sqrt(count * 1.9));
  const rows = Math.ceil(count / columns);
  const cells = shuffled(range(columns * rows), random).slice(0, count);
  const geometry = new ExtrudeGeometry(starShape(1), { depth: 0.12, bevelSize: 0.05, bevelThickness: 0.12, bevelSegments: 2 });
  geometry.center();
  const stars = cast.names.map((name, index) => {
    const cell = at(cells, index);
    const holder = room.group();
    const star = room.add(geometry, surfaces.gold, holder);
    const home = new Vector3(
      ((cell % columns) - (columns - 1) / 2) * (9.4 / columns) + (random() - 0.5) * 0.5,
      0.95 + ((rows - 1) / 2 - Math.floor(cell / columns)) * (4.3 / rows) + (random() - 0.5) * 0.35,
      (random() - 0.5) * 0.7,
    );
    return { name, holder, star, home, size: 0.22 + random() * 0.14, phase: random() * 6 };
  });

  // Where the sight stops: nearer the winner's star each time it moves on.
  const target = at(stars, cast.winner).home;
  const visited = shuffled(cast.leaving, random)
    .slice(0, stops)
    .sort((a, b) => at(stars, b).home.distanceTo(target) - at(stars, a).home.distanceTo(target));
  const path = [...visited, cast.winner];
  const lengths = beats(stops, end - 0.6 - TRAVEL, 2.1);
  const arrivals = path.map((_, order) => 0.6 + TRAVEL + (order === 0 ? 0 : at(lengths, order - 1)));
  const leaves = (order: number) => (order < stops ? at(arrivals, order + 1) - TRAVEL : Infinity);

  const plates = path.map((index, order) => {
    const { name } = at(stars, index);
    const plate = room.group();
    const size = { width: 2.7, height: 0.86, depth: 0.09, round: 0.04 };
    room.slab(size, {
      edge: surfaces.gold,
      front: surfaces.face(name, size.width, size.height, {
        finish: order === stops ? 'lacquer' : 'ivory',
        keyline: order === stops ? 0.05 : undefined,
        margin: 0.13,
        detail: order === stops ? 560 : 330,
      }),
      parent: plate,
    });
    return plate;
  });

  const sight = room.group();
  room.add(new TorusGeometry(0.66, 0.035, 18, 100), surfaces.gold, sight);
  const inner = room.group(sight);
  range(3).forEach((index) => {
    const arc = room.add(new TorusGeometry(0.47, 0.022, 14, 40, Math.PI * 0.44), surfaces.gold, inner);
    arc.rotation.z = (index / 3) * Math.PI * 2;
  });
  range(4).forEach((index) => {
    const tick = room.slab({ width: 0.3, height: 0.05, depth: 0.05, round: 0.02 }, { edge: surfaces.gold, front: surfaces.gold, parent: sight });
    const around = (index / 4) * Math.PI * 2;
    tick.position.set(Math.cos(around) * 0.8, Math.sin(around) * 0.8, 0);
    tick.rotation.z = around;
  });

  // Lines drawn from star to star as the sight moves, like a constellation being joined up.
  const wire = new CylinderGeometry(0.014, 0.014, 1, 8);
  const lines = path.slice(1).map(() => room.add(wire, surfaces.gold));
  const up = new Vector3(0, 1, 0);
  const along = new Vector3();
  const seen = new Quaternion();
  const spot = new Vector3();
  const drift = ({ home, phase }: (typeof stars)[number], time: number, into: Vector3) =>
    into.set(home.x + Math.sin(time * 0.5 + phase) * 0.07, home.y + Math.cos(time * 0.42 + phase * 2) * 0.07, home.z);

  arrivals.forEach((arrival, step) => {
    const pan = at(stars, at(path, step)).home.x / 5;
    room.cue(arrival - TRAVEL, 'whoosh', { length: TRAVEL, level: 0.4, pitch: 1.6, pan });
    room.cue(arrival, 'sonar', { pan });
  });
  room.cue(end - 1, 'riser', { length: 1.1, level: 0.7 });
  room.cue(end, 'clamp');
  room.cue(end + 0.4, 'win');

  return (time) => {
    const alone = easeInOut(span(time, end + 0.35, end + 1.35), 2.5);
    const order = Math.max(0, arrivals.findLastIndex((arrival) => time >= arrival - TRAVEL));
    const here = at(stars, at(path, order));
    const before = order === 0 ? null : at(stars, at(path, order - 1));
    const move = easeInOut(span(time, at(arrivals, order) - TRAVEL, at(arrivals, order)), 2.6);
    drift(here, time, spot);
    const from = before ? drift(before, time, along).clone() : new Vector3(-7, 3.4, 0.8);
    sight.position.lerpVectors(from, spot, move);
    sight.position.z = 0.75 + Math.sin(move * Math.PI) * 0.6;
    const settle = order === stops ? easeOut(span(time, at(arrivals, order), end)) : 0;
    const hold = overshoot(span(time, at(arrivals, order) - 0.1, at(arrivals, order) + 0.35), 2);
    sight.position.lerp(along.set(0, resultHeight(0), -0.3), alone);
    sight.scale.setScalar(lerp(1.35, 1, hold) * lerp(1, 0.72, settle) * (1 + 2.9 * alone));
    sight.rotation.z = time * 0.35;
    inner.rotation.z = -time * (1.3 + settle * 5);

    stars.forEach((entry, index) => {
      const step = path.indexOf(index);
      const { holder, star, size, phase } = entry;
      drift(entry, time, holder.position);
      const passed = step !== -1 && step < stops ? easeInOut(span(time, leaves(step), leaves(step) + 0.7), 2) : 0;
      const looked = step === -1 ? 0 : span(time, at(arrivals, step) - 0.15, at(arrivals, step) + 0.25);
      const appear = overshoot(span(time, -0.4 + (phase % 1) * 0.6, 0.2 + (phase % 1) * 0.6), 2);
      star.rotation.set(0, Math.sin(time * 1.1 + phase) * 0.55, Math.sin(time * 0.3 + phase) * 0.2 + looked * Math.PI * 0.5);
      let scale = size * appear * (1 + 0.5 * looked) * (1 - passed * 0.62);
      holder.position.z -= passed * 1.2;
      if (index === cast.winner) {
        const flash = Math.sin(span(time, end, end + 0.8) * Math.PI);
        scale *= 1 + flash * 0.9;
        holder.position.lerp(spot.set(0, resultHeight(0.4), 0.4), alone);
        scale = lerp(scale, GREAT_STAR, alone);
        star.rotation.z = lerp(star.rotation.z, Math.PI, alone);
        star.rotation.y *= 1 - alone * 0.8;
      } else {
        const push = alone * 0.35;
        holder.position.x *= 1 + push;
        holder.position.y = 0.95 + (holder.position.y - 0.95) * (1 + push);
      }
      holder.scale.setScalar(Math.max(0.0001, scale));
    });

    plates.forEach((plate, step) => {
      const { holder, home } = at(stars, at(path, step));
      const isLast = step === stops;
      const show = overshoot(span(time, at(arrivals, step) + 0.02, at(arrivals, step) + 0.34), 1.2);
      const hide = isLast ? 0 : easeInOut(span(time, leaves(step), leaves(step) + 0.35), 2);
      // Under the sight, or over it near the foot of the picture; and never past the sides.
      const below = home.y > -0.1 ? -1.3 : 1.3;
      const x = Math.min(3.7, Math.max(-3.7, home.x));
      plate.visible = show > 0 && hide < 1;
      plate.position.set(x, holder.position.y + below * lerp(0.7, 1, show), 1.1);
      if (isLast) plate.position.set(lerp(x, 0, alone), lerp(home.y + below, resultHeight(3), alone), lerp(1.1, 3, alone));
      plate.scale.setScalar(Math.max(0.001, show * (1 - hide)) * (isLast ? lerp(1, 1.7, alone) : 1));
      plate.rotation.set((1 - show) * 1.2 + hide * -0.9, 0, 0);
    });

    lines.forEach((line, index) => {
      const a = at(stars, at(path, index)).holder.position;
      const b = at(stars, at(path, index + 1)).holder.position;
      const drawn = easeInOut(span(time, at(arrivals, index + 1) - TRAVEL, at(arrivals, index + 1)), 2.6);
      along.subVectors(b, a);
      const length = along.length() * drawn;
      along.normalize();
      line.visible = length > 0.01 && alone < 0.98;
      line.position.copy(a).addScaledVector(along, length / 2);
      line.quaternion.copy(seen.setFromUnitVectors(up, along));
      const thin = 1 - alone;
      line.scale.set(thin, Math.max(0.001, length), thin);
    });
  };
};
