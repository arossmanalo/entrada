import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape, Vector2, type Mesh } from 'three';
import { castOf, exitTimes } from '../room/cast';
import { at, easeInOut, easeOut, lerp, overshoot, range, seededRandom, span, type Random } from '../room/motion';
import type { DrawBuilder } from '../room/room';

const FINALE = 2.3;
const CRACK = 0.55;
const GRAVITY = 9;
const THICK = 0.09;
const GAP = 0.1;
const FINAL_FEW = 4;

interface Break {
  heart: Vector2;
  shards: { geometry: ExtrudeGeometry; middle: Vector2 }[];
  cracks: BufferGeometry;
}

/** Breaks a pane the way a stone does: long cracks out from one point, and a ring around it. */
function breakPane(width: number, height: number, random: Random): Break {
  const heart = new Vector2((random() - 0.5) * width * 0.4, (random() - 0.5) * height * 0.4);
  const corners = [
    [width / 2, height / 2],
    [-width / 2, height / 2],
    [-width / 2, -height / 2],
    [width / 2, -height / 2],
  ].map(([x, y]) => Math.atan2((y ?? 0) - heart.y, (x ?? 0) - heart.x));
  const between = range(9).map((index) => ((index + random() * 0.8) / 9) * Math.PI * 2 - Math.PI);
  const angles = [...corners, ...between].sort((a, b) => a - b);
  const edgeAt = (angle: number) => {
    const across = Math.cos(angle);
    const up = Math.sin(angle);
    const reachX = (Math.sign(across) * (width / 2) - heart.x) / (across || 1e-6);
    const reachY = (Math.sign(up) * (height / 2) - heart.y) / (up || 1e-6);
    const reach = Math.min(reachX, reachY);
    return new Vector2(heart.x + across * reach, heart.y + up * reach);
  };
  const rims = angles.map(edgeAt);
  const rings = rims.map((rim) => heart.clone().lerp(rim, 0.3 + random() * 0.25));

  const shardFrom = (points: Vector2[]) => {
    const middle = points.reduce((sum, point) => sum.add(point), new Vector2()).divideScalar(points.length);
    const geometry = new ExtrudeGeometry(new Shape(points.map((point) => point.clone().sub(middle))), {
      depth: THICK,
      bevelEnabled: false,
    });
    // Each shard keeps its own part of the name.
    const position = geometry.getAttribute('position');
    const uv = range(position.count).flatMap((index) => [
      (position.getX(index) + middle.x) / width + 0.5,
      (position.getY(index) + middle.y) / height + 0.5,
    ]);
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geometry.translate(0, 0, -THICK / 2);
    return { geometry, middle };
  };

  const shards = angles.flatMap((_, index) => {
    const next = (index + 1) % angles.length;
    return [
      shardFrom([heart, at(rings, index), at(rings, next)]),
      shardFrom([at(rings, index), at(rims, index), at(rims, next), at(rings, next)]),
    ];
  });

  // Cracks as thin blades that taper away from the heart, in the order they run.
  const points: number[] = [];
  const blade = (from: Vector2, to: Vector2, start: number, end: number) => {
    const side = to.clone().sub(from).normalize().rotateAround(new Vector2(), Math.PI / 2);
    const a = from.clone().addScaledVector(side, start);
    const b = from.clone().addScaledVector(side, -start);
    const c = to.clone().addScaledVector(side, -end);
    const d = to.clone().addScaledVector(side, end);
    for (const point of [a, b, c, a, c, d]) points.push(point.x, point.y, 0);
  };
  angles.forEach((_, index) => blade(heart, at(rings, index), 0.014, 0.009));
  angles.forEach((_, index) => blade(at(rings, index), at(rims, index), 0.009, 0.004));
  angles.forEach((_, index) => blade(at(rings, index), at(rings, (index + 1) % angles.length), 0.006, 0.006));
  const cracks = new BufferGeometry();
  cracks.setAttribute('position', new Float32BufferAttribute(points, 3));
  cracks.setAttribute('normal', new Float32BufferAttribute(points.map((_, index) => (index % 3 === 2 ? 1 : 0)), 3));
  return { heart, shards, cracks };
}

function gridFor(count: number): { columns: number; rows: number } {
  const columns = Math.min(count, Math.ceil(Math.sqrt(count * 1.3)));
  return { columns, rows: Math.ceil(count / columns) };
}

/** A wall of dark glass panes, each with a name in gold, breaks until one is left whole. */
export const glassWall: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const cast = castOf(draw, seconds < 14 ? 16 : seconds < 28 ? 20 : 25);
  const { columns, rows } = gridFor(cast.names.length);
  const width = Math.min(3.4, 9.7 / columns - GAP);
  const height = Math.min(1.6, 5 / rows - GAP);
  const breaks = range(3).map(() => breakPane(width, height, random));
  const end = seconds - FINALE;
  const exits = exitTimes(cast.leaving, 1, end - 0.2);
  const exitOf = new Map(exits.map((exit) => [exit.index, exit.time]));
  // Once only a few are left they move together, large enough to read from the back.
  const fewAt = Math.max(0, ...exits.slice(0, Math.max(0, exits.length - FINAL_FEW + 1)).map((exit) => exit.time));
  const few = cast.names.map((_, index) => index).filter((index) => (exitOf.get(index) ?? Infinity) > fewAt);
  const crackLight = surfaces.ivory.clone();
  crackLight.emissive = surfaces.tint(0.3, 0.55);
  const wall = room.group();
  wall.position.set(0, 0.84, 0);

  const panes = cast.names.map((name, index) => {
    const holder = room.group(wall);
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, cast.names.length - row * columns);
    const home = {
      x: ((index % columns) - (inRow - 1) / 2) * (width + GAP),
      y: ((rows - 1) / 2 - row) * (height + GAP),
    };
    const face = surfaces.face(name, width, height, { finish: 'lacquer', margin: height * 0.16, keyline: 0.055, detail: 420 });
    face.transparent = true;
    face.opacity = 0.86;
    face.roughness = 0.07;
    const pane = room.slab({ width, height, depth: THICK, round: 0.02 }, { edge: surfaces.brushed, front: face, back: surfaces.lacquer, parent: holder });
    const pattern = at(breaks, index % breaks.length);
    const cracks = room.add(pattern.cracks, crackLight, holder);
    cracks.position.z = THICK / 2 + 0.004;
    cracks.castShadow = false;
    cracks.visible = false;
    const shards: Mesh[] = [];
    return { holder, home, face, pane, pattern, cracks, seed: index, shards };
  });

  const placeInFew = new Map(few.map((pane, order) => [pane, order]));
  const large = 2.05 / Math.max(1, Math.max(width / 2.1, height / 1.1));

  return (time) => {
    const gather = easeInOut(span(time, fewAt + 0.5, fewAt + 1.5), 2.6);
    const alone = easeInOut(span(time, end + 0.1, end + 1.1), 2.6);
    panes.forEach((pane, index) => {
      const goes = exitOf.get(index) ?? Infinity;
      const { holder, home } = pane;
      const order = placeInFew.get(index);
      const enter = overshoot(span(time, -0.5 + (index % 7) * 0.05, 0.5 + (index % 7) * 0.05), 0.8);
      holder.position.set(home.x, home.y, lerp(-3, 0, enter));
      holder.scale.setScalar(1);
      if (order !== undefined && few.length > 1) {
        const x = few.length === 2 ? (order - 0.5) * (width * large + 0.2) : ((order % 2) - 0.5) * (width * large + 0.2);
        const y = few.length === 2 ? 0 : (0.5 - Math.floor(order / 2)) * (height * large + 0.2);
        holder.position.x = lerp(home.x, x, gather);
        holder.position.y = lerp(home.y, y, gather);
        holder.position.z = 0.9 * Math.sin(gather * Math.PI);
        holder.scale.setScalar(lerp(1, large, gather));
      }
      if (index === cast.winner) {
        holder.position.lerp({ x: 0, y: 0.05, z: 1.2 }, alone);
        holder.scale.setScalar(lerp(holder.scale.x, 7.2 / width, alone * 0.86));
        pane.face.opacity = lerp(0.86, 1, alone);
      }

      const cracking = span(time, goes - CRACK, goes - CRACK * 0.45);
      pane.cracks.visible = cracking > 0 && time < goes;
      if (pane.cracks.visible) {
        const blades = pane.pattern.cracks.getAttribute('position').count / 6;
        pane.cracks.geometry.setDrawRange(0, Math.ceil(easeOut(cracking, 2) * blades) * 6);
        holder.position.x += Math.sin(time * 90) * 0.012;
      }

      const broken = time >= goes;
      pane.pane.visible = !broken;
      if (!broken) return;
      if (pane.shards.length === 0) {
        pane.shards = pane.pattern.shards.map(({ geometry }) =>
          room.add(geometry, [pane.face, surfaces.brushed], holder),
        );
      }
      const since = time - goes;
      const chance = seededRandom(pane.seed + 1);
      pane.shards.forEach((shard, piece) => {
        const { middle } = at(pane.pattern.shards, piece);
        const away = middle.clone().sub(pane.pattern.heart);
        const push = 0.9 + chance() * 1.4;
        const wait = chance() * 0.12;
        const flying = Math.max(0, since - wait);
        shard.position.set(
          middle.x + away.x * push * flying * 1.6,
          middle.y + away.y * push * flying * 1.3 + 0.5 * flying - (GRAVITY / 2) * flying * flying,
          (0.8 + chance() * 2.6) * flying,
        );
        shard.rotation.set((chance() - 0.5) * 9 * flying, (chance() - 0.5) * 9 * flying, (chance() - 0.5) * 5 * flying);
        shard.visible = flying < 1.9;
      });
    });
  };
};
