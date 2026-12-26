import {
  ExtrudeGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Shape,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SoundName } from '../../audio/cues';
import { fieldOf, lineUp, rollCallTimes, standInOrder, wavesOf, type Spot } from './crowd';
import { at, easeIn, easeInOut, easeOut, lerp, overshoot, range, span } from './motion';
import type { Draw, DrawBuilder, Place, Room } from './room';
import type { Finish } from './surfaces';

/** How a name goes, each draw in its own manner. */
type Leave = 'shatter' | 'topple' | 'fling' | 'shrink' | 'flip' | 'fall' | 'swirl';

/** How a draw with names on it starts from everyone in the room. */
export interface RollCall {
  /** How many names the draw goes on with. It is given no others. */
  stays: number;
  /** How many different names the draw is sure to show by itself. With more, there is a roll call. */
  shows?: number;
  leave: Leave;
  finish?: Finish;
  /** How wide a plate is for its height. */
  shape?: number;
  /** The draw's own arrival takes this long; the names that landed on it have done that already. */
  arrived?: number;
}

const SHAPE = 2.4;
const THICK = 0.055;
/** The sheet all names are painted on is at most this many pixels across. */
const SHEET_PIXELS = 3072;
const LEAVING = 0.75;
const SHARDS = 5;
const GRAVITY = 11;
/** The draw comes up from below the stage, as on a lift. */
const LIFT = 7;
/** How far the plates stand apart in depth, from the first to the last. */
const DEEP = 0.2;
const HAND_OVER_SOUND = 0.6;
/** Where the draw will stand, for the last names to go to. */
const MIDDLE = new Vector3(0, 0.86, 0);

const SOUNDS: Record<Leave, { sound: SoundName; times: number; pitch: number; level: number; length?: number }> = {
  shatter: { sound: 'shatter', times: 3, pitch: 1.15, level: 0.8 },
  topple: { sound: 'knock', times: 4, pitch: 0.75, level: 0.9 },
  fling: { sound: 'whoosh', times: 2, pitch: 1.5, level: 0.9, length: 0.45 },
  shrink: { sound: 'peg', times: 4, pitch: 2, level: 0.45 },
  flip: { sound: 'flip', times: 5, pitch: 1, level: 0.9 },
  fall: { sound: 'whoosh', times: 2, pitch: 0.9, level: 0.9, length: 0.5 },
  swirl: { sound: 'whoosh', times: 2, pitch: 1.2, level: 0.9, length: 0.5 },
};

/** Moves a plate that left `since` seconds ago; `luck` is its own two numbers from -1 to 1. */
function sendOff(plate: Object3D, leave: Leave, since: number, luck: readonly [number, number]) {
  const { position, rotation, scale } = plate;
  const share = span(since, 0, LEAVING);
  const [one, two] = luck;
  if (leave === 'topple') {
    rotation.x = (Math.PI / 2) * easeIn(span(since, 0, 0.3), 2);
    position.y -= (GRAVITY / 2) * Math.max(0, since - 0.16) ** 2 * 2.4;
    position.z += since;
  } else if (leave === 'fling') {
    const out = Math.hypot(position.x, position.y - 0.86) || 1;
    const speed = 3 * since + 22 * since * since;
    position.x += (position.x / out) * speed;
    position.y += ((position.y - 0.86) / out) * speed;
    position.z += since * 2;
    rotation.set(since * 5 * one, since * 5 * two, since * 7 * one);
  } else if (leave === 'shrink') {
    scale.multiplyScalar(Math.max(0.0001, 1 - easeIn(share, 1.6)));
    rotation.z = share * 3 * one;
  } else if (leave === 'flip') {
    rotation.y = Math.PI * easeOut(span(since, 0, 0.35), 2);
    position.y -= (GRAVITY / 2) * Math.max(0, since - 0.12) ** 2 * 2.6;
    position.z += 0.5 * Math.sin(Math.min(1, since * 3) * Math.PI);
  } else if (leave === 'fall') {
    position.y -= (GRAVITY / 2) * since * since * 2.2;
    position.x += since * one * 0.6;
    rotation.set(since * two * 3, 0, since * one * 3);
  } else if (leave === 'swirl') {
    const turn = easeIn(share, 1.5) * 3.4;
    const { x } = position;
    const y = position.y - 0.86;
    const near = 1 - easeIn(share, 1.7);
    position.x = (x * Math.cos(turn) - y * Math.sin(turn)) * near;
    position.y = 0.86 + (x * Math.sin(turn) + y * Math.cos(turn)) * near;
    scale.multiplyScalar(Math.max(0.0001, near));
  }
}

/** Everyone's name on a plate of their own: two meshes in all, however many there are. */
function namePlates(room: Room, names: readonly string[], shape: number, finish: Finish) {
  const { surfaces } = room;
  const tall = 1 / shape;
  const columns = Math.max(1, Math.round(Math.sqrt(names.length * tall)));
  const rows = Math.ceil(names.length / columns);
  const sheet = surfaces.face('', columns, rows * tall, {
    finish,
    detail: 360,
    mostPixels: SHEET_PIXELS,
    decorate: (pen, ink) => {
      pen.fillStyle = ink;
      names.forEach((name, index) => {
        pen.save();
        pen.translate((index % columns) + 0.5 - columns / 2, (Math.floor(index / columns) + 0.5 - rows / 2) * tall);
        surfaces.write(pen, name, 0.86, tall * 0.76, { largest: tall * 0.46 });
        pen.restore();
      });
    },
  });
  // Every plate shows its own piece of the one sheet.
  sheet.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec4 piece;\n${shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_MAP
        vMapUv = vMapUv * piece.zw + piece.xy;
      #endif
      #ifdef USE_METALNESSMAP
        vMetalnessMapUv = vMetalnessMapUv * piece.zw + piece.xy;
      #endif`,
    )}`;
  };
  const front = new PlaneGeometry(0.965, tall - 0.035);
  front.translate(0, 0, THICK / 2 + 0.002);
  const pieces = names.flatMap((_, index) => [
    (index % columns) / columns,
    1 - (Math.floor(index / columns) + 1) / rows,
    1 / columns,
    1 / rows,
  ]);
  front.setAttribute('piece', new InstancedBufferAttribute(new Float32Array(pieces), 4));
  const bodies = new InstancedMesh(new RoundedBoxGeometry(1, tall, THICK, 2, 0.02), surfaces.gold, names.length);
  const faces = new InstancedMesh(front, sheet, names.length);
  bodies.castShadow = true;
  for (const mesh of [bodies, faces]) {
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    room.scene.add(mesh);
  }
  return {
    set: (index: number, plate: Object3D) => {
      plate.updateMatrix();
      bodies.setMatrixAt(index, plate.matrix);
      faces.setMatrixAt(index, plate.matrix);
    },
    show: (visible: boolean) => {
      bodies.visible = visible;
      faces.visible = visible;
      bodies.instanceMatrix.needsUpdate = true;
      faces.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Splinters for the plates that break, a few to each. */
function splinters(room: Room, count: number) {
  const { surfaces } = room;
  const shape = new Shape();
  shape.moveTo(-0.5, -0.3);
  shape.lineTo(0.5, -0.12);
  shape.lineTo(-0.1, 0.42);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
  const mesh = new InstancedMesh(geometry, [surfaces.lacquer, surfaces.gold], count * SHARDS);
  mesh.frustumCulled = false;
  room.scene.add(mesh);
  return mesh;
}

/**
 * Opens a draw with everyone in it. All the names stand on stage at once; wave after wave they
 * go, the ones left growing into the room that makes, and the draw takes over with the last few.
 */
export function withRollCall(build: DrawBuilder, { stays, shows = stays, leave, finish = 'ivory', shape = SHAPE, arrived }: RollCall): DrawBuilder {
  return (room, draw) => {
    const count = draw.others.length + 1;
    if (count <= shows) return build(room, draw);

    const line = lineUp(draw.winner, draw.others, stays, draw.random);
    const { staying } = line;
    const waves = wavesOf(count, staying, draw.random);
    const times = rollCallTimes(waves.length, draw.seconds);
    const { pace, handOver, over } = times;
    const luck = line.names.map(() => [draw.random() * 2 - 1, draw.random() * 2 - 1] as const);

    // Where each name stands: at first, and after every wave it is still there for.
    const stands = line.names.map((): Spot[] => []);
    const place = (who: readonly number[]) =>
      fieldOf(who.length, shape).forEach((spot, order) => at(stands, at(who, order)).push(spot));
    place(range(count));
    waves.forEach(({ left }) => place(left));
    const goes = new Map<number, number>();
    waves.forEach(({ leaving }, wave) => {
      leaving.forEach((index, order) => goes.set(index, at(times.waves, wave) + (order / leaving.length) * 0.24 * pace));
    });

    // The draw itself, with only the names that are left, starting where the roll call ends.
    const stage = room.group();
    let ground: Object3D | null = null;
    const landing = new Map<string, Place>();
    const early = arrived ?? 0;
    const inner: Draw = { ...draw, others: draw.others.slice(0, Math.max(0, stays - 1)), seconds: draw.seconds - over + early };
    const move = build(
      {
        ...room,
        scene: stage,
        add: (geometry, material, parent = stage) => room.add(geometry, material, parent),
        group: (parent = stage) => room.group(parent),
        slab: (size, sides) => room.slab(size, { ...sides, parent: sides.parent ?? stage }),
        cue: (time, sound, options) => room.cue(time - early + over, sound, options),
        floor: () => (ground = room.floor()),
        land: (name, spot) => landing.set(name, spot),
      },
      inner,
    );
    const across = [...landing].sort(([, a], [, b]) => b.y - a.y || a.x - b.x).map(([name]) => name);
    const names = standInOrder(line.names, across);
    const plates = namePlates(room, names, shape, finish);
    const shards = leave === 'shatter' ? splinters(room, count) : null;

    room.cue(0, 'whoosh', { length: 0.7 * pace, level: 0.8 });
    room.cue(0.05, 'rustle', { length: 0.7 * pace });
    const { times: many, ...gone } = SOUNDS[leave];
    waves.forEach(({ leaving }, wave) => {
      range(Math.min(many, leaving.length)).forEach((index) => {
        const { x } = at(at(stands, at(leaving, index)), wave);
        room.cue(at(times.waves, wave) + index * 0.06 * pace, gone.sound, {
          ...gone,
          // Higher with every wave, as the room narrows down.
          pitch: gone.pitch * (0.9 + 0.12 * wave) * (0.94 + 0.12 * draw.random()),
          pan: x / 6,
        });
      });
    });
    room.cue(handOver, 'whoosh', { length: HAND_OVER_SOUND * pace, pitch: 0.8 });

    const plate = new Object3D();
    const shard = new Object3D();
    const home = { position: room.camera.position.clone(), facing: room.camera.quaternion.clone() };
    const wanted = new Quaternion();
    const wantedAt = new Vector3();

    const stand = (index: number, time: number) => {
      const spots = at(stands, index);
      const spot = { ...at(spots, 0) };
      spots.slice(1).forEach((next, wave) => {
        const from = at(times.waves, wave) + 0.16 * pace;
        const share = easeInOut(span(time, from, from + 0.38 * pace), 2.2);
        spot.x = lerp(spot.x, next.x, share);
        spot.y = lerp(spot.y, next.y, share);
        spot.width = lerp(spot.width, next.width, share);
      });
      return spot;
    };

    const callRoll = (time: number) => {
      names.forEach((name, index) => {
        const leaves = goes.get(index) ?? Infinity;
        const spot = stand(index, Math.min(time, leaves));
        // They pop up from the middle outwards.
        const wait = (Math.hypot(spot.x, spot.y - 0.86) / 5.5) * 0.35 * pace;
        const enter = overshoot(span(time, wait - 0.05, wait + 0.32 * pace), 1.2);
        // Each a little in front of the last, so two that cross never flicker through each other.
        plate.position.set(spot.x, spot.y, (index / count) * DEEP);
        plate.rotation.set(0, 0, 0);
        plate.scale.setScalar(Math.max(0.0001, spot.width * enter));
        const since = time - leaves;
        if (since > 0) sendOff(plate, leave, since, at(luck, index));
        const broken = since > 0 && shards !== null;
        if (since > LEAVING || broken) plate.scale.setScalar(0);
        else if (time > handOver) {
          const land = landing.get(name);
          if (land) {
            const share = easeInOut(span(time, handOver, over), 2);
            plate.position.lerp(wantedAt.set(land.x, land.y, land.z), share);
            const height = lerp(plate.scale.y, land.height * shape, share);
            plate.scale.setScalar(lerp(plate.scale.x, land.width, share));
            plate.scale.y = height;
          } else {
            const later = (Math.abs(at(luck, index)[0]) * 0.3 + 0.05) * (over - handOver);
            const share = easeIn(span(time, handOver + later, over - 0.02), 2);
            plate.scale.multiplyScalar(1 - share);
            plate.position.lerp(MIDDLE, share * 0.8);
          }
        }
        plates.set(index, plate);

        if (!shards) return;
        range(SHARDS).forEach((piece) => {
          const flying = since > 0 && since < LEAVING;
          shard.scale.setScalar(flying ? spot.width * (0.3 + 0.07 * (piece % 3)) : 0);
          if (flying) {
            const around = (piece / SHARDS) * Math.PI * 2 + at(luck, index)[0] * 3;
            const speed = 1 + 0.5 * at(luck, (index + piece) % count)[1];
            shard.position.set(
              spot.x + Math.cos(around) * (spot.width * 0.24 + 1.5 * speed * since),
              spot.y + Math.sin(around) * (spot.width * 0.12 + 1.2 * speed * since) + 0.6 * since - (GRAVITY / 2) * since * since,
              (0.4 + speed) * since * 2,
            );
            shard.rotation.set(since * 8 * speed, since * 6 * at(luck, index)[1], around + since * 5);
          }
          shard.updateMatrix();
          shards.setMatrixAt(index * SHARDS + piece, shard.matrix);
        });
      });
      if (shards) shards.instanceMatrix.needsUpdate = true;
    };

    const rises = landing.size === 0;
    let rehearsed = false;
    return (time) => {
      const calling = time < over;
      if (calling) callRoll(time);
      plates.show(calling);
      if (shards) shards.visible = calling;
      // The very first picture, painted before anyone sees the stage, has the whole draw in it:
      // the graphics card meets it then, and not in the middle of the show.
      stage.visible = !rehearsed || (rises ? time > handOver : !calling);
      // The floor would shine through names that hang below it.
      if (ground) ground.visible = !rehearsed || !calling;
      if (!rehearsed) {
        rehearsed = true;
        move(early);
        return;
      }
      room.camera.position.copy(home.position);
      room.camera.quaternion.copy(home.facing);
      if (!stage.visible) return;
      move(time - over + early);
      if (!rises) return;
      stage.position.y = -LIFT * (1 - easeOut(span(time, handOver, over + 0.1), 2.6));
      // Some draws are seen from elsewhere, so the view glides over instead of jumping.
      const share = easeInOut(span(time, handOver, over + 0.35 * pace), 2);
      wantedAt.copy(room.camera.position);
      wanted.copy(room.camera.quaternion);
      room.camera.position.lerpVectors(home.position, wantedAt, share);
      room.camera.quaternion.slerpQuaternions(home.facing, wanted, share);
    };
  };
}
