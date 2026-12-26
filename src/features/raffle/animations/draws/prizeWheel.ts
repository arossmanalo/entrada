import {
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  type MeshStandardMaterial,
} from 'three';
import { fillers } from '../room/cast';
import { at, coast, easeInOut, easeOut, lerp, range, shuffled, smooth, span } from '../room/motion';
import { resultHeight, type DrawBuilder } from '../room/room';

const RADIUS = 2.42;
const HUB = 0.5;
const HEIGHT = 0.86;
const SLICES = 12;
/** The winner's slice comes off the wheel in this long. */
const FINALE = 2.6;
const FORWARD = 3;
const LARGE = 2;
/** How often in a second the wheel is checked for a peg going by, for its sound. */
const PEG_CHECKS = 120;

/** One slice lying flat, its middle pointing along x. */
function sliceShape(angle: number): Shape {
  const shape = new Shape();
  shape.absarc(0, 0, RADIUS, -angle / 2, angle / 2, false);
  shape.absarc(0, 0, HUB * 0.9, angle / 2, -angle / 2, true);
  return shape;
}

/** A wheel of names spins past a gold pointer, crawls over its last pegs and stops. */
export const prizeWheel: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const names = shuffled([draw.winner, ...fillers(draw, SLICES - 1)], random);
  const place = names.indexOf(draw.winner);
  const angle = (Math.PI * 2) / SLICES;

  const stand = room.group();
  stand.position.y = HEIGHT;
  const wheel = room.group(stand);
  const geometry = new ExtrudeGeometry(sliceShape(angle * 0.985), {
    depth: 0.12,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 2,
    curveSegments: 10,
  });
  const quiet: MeshStandardMaterial[] = [];
  const otherNames: MeshStandardMaterial[] = [];
  const own = (material: MeshStandardMaterial, winning: boolean) => {
    const copy = material.clone();
    if (!winning) quiet.push(copy);
    return copy;
  };
  const pale = own(surfaces.ivory, false);
  const dark = own(surfaces.lacquer, false);
  const slices = names.map((name, index) => {
    const slice = room.group(wheel);
    slice.rotation.z = index * angle;
    const isPale = index % 2 === 0;
    const wins = index === place;
    const body = wins ? own(isPale ? surfaces.ivory : surfaces.lacquer, true) : isPale ? pale : dark;
    room.add(geometry, body, slice);
    const length = RADIUS - HUB - 0.5;
    const words = surfaces.words(name, length, 0.56, { ink: isPale ? 'black' : 'gold', largest: 0.3, detail: wins ? 620 : 330 });
    if (!wins) otherNames.push(words);
    const label = room.add(new PlaneGeometry(length, 0.56), words, slice);
    label.position.set(RADIUS - 0.12 - length / 2, 0, 0.145);
    label.castShadow = false;
    return slice;
  });

  // Behind the slices, the rim and the pegs the pointer rides over.
  const back = room.add(new CircleGeometry(RADIUS + 0.12, 96), surfaces.brushed, wheel);
  back.position.z = -0.03;
  room.add(new TorusGeometry(RADIUS + 0.1, 0.13, 28, 160), surfaces.gold, wheel).position.z = 0.05;
  const peg = new CylinderGeometry(0.045, 0.045, 0.3, 20);
  range(SLICES).forEach((index) => {
    const around = (index + 0.5) * angle;
    const pin = room.add(peg, surfaces.gold, wheel);
    pin.position.set(Math.cos(around) * (RADIUS + 0.02), Math.sin(around) * (RADIUS + 0.02), 0.24);
    pin.rotation.x = Math.PI / 2;
    room.add(new SphereGeometry(0.075, 20, 14), surfaces.gold, wheel).position.set(pin.position.x, pin.position.y, 0.4);
  });
  const dome = [
    [0, 0.42],
    [0.12, 0.41],
    [0.22, 0.34],
    [0.26, 0.27],
    [0.38, 0.25],
    [0.5, 0.2],
    [HUB + 0.04, 0.12],
    [HUB + 0.04, 0],
  ].map(([across, up]) => new Vector2(across, up));
  const hub = room.add(new LatheGeometry(dome.reverse(), 72), surfaces.gold, wheel);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.12;

  // The pointer hangs outside the rim on the right, where the names read level.
  const pointer = room.group(stand);
  pointer.position.set(RADIUS + 0.66, 0, 0.36);
  const blade = new Shape();
  blade.moveTo(-0.72, 0);
  blade.quadraticCurveTo(-0.3, 0.06, 0, 0.2);
  blade.absarc(0, 0, 0.2, Math.PI / 2, -Math.PI / 2, true);
  blade.quadraticCurveTo(-0.3, -0.06, -0.72, 0);
  const bladeBody = new ExtrudeGeometry(blade, { depth: 0.08, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3 });
  room.add(bladeBody, surfaces.ivory, pointer);
  const boss = room.add(new CylinderGeometry(0.13, 0.15, 0.2, 40), surfaces.gold, pointer);
  boss.rotation.x = Math.PI / 2;
  boss.position.z = 0.08;

  // It stops a little way past a peg, so the slice before looks like the one for a long time.
  const spin = seconds - FINALE;
  const length = spin - 0.25;
  const run = coast(length, Math.min(9, length - 0.8), 2.7);
  const turns = Math.max(4, Math.round(run.atSpeed * 1.6));
  const rest = (0.16 + random() * 0.2) * angle;
  const level = angle / 2 - rest;
  const total = turns * Math.PI * 2 + place * angle + level;
  const colours = quiet.map((material) => material.color.clone());
  const winner = at(slices, place);

  const passed = (time: number) => (total * run.share(time - 0.25)) / angle + 0.5;
  range(Math.ceil((spin - 0.25) * PEG_CHECKS)).forEach((check) => {
    const time = 0.25 + check / PEG_CHECKS;
    const pegsHit = Math.floor(passed(time + 1 / PEG_CHECKS)) - Math.floor(passed(time));
    // Quieter when they come fast, so a full spin is a whirr and the last pegs are clear.
    const quick = (passed(time + 0.05) - passed(time)) / 0.05;
    if (pegsHit > 0) room.cue(time, 'tick', { level: lerp(1, 0.4, span(quick, 3, 18)), pitch: 0.92 + 0.16 * random(), pan: 0.3 });
  });
  room.cue(spin - 1.6, 'drumroll', { length: 1.7 });
  room.cue(spin + 0.15, 'whoosh', { length: 1 });
  room.cue(spin + 1, 'win');

  return (time) => {
    const share = span(time, 0.25, spin);
    const turned = total * run.share(time - 0.25);
    const won = easeInOut(span(time, spin + 0.15, spin + 1.35), 2.4);
    wheel.rotation.z = -turned + level * won;

    const pegs = turned / angle + 0.5;
    const since = pegs - Math.floor(pegs);
    const push = smooth((since - 0.72) / 0.28);
    const spring = Math.exp(-since * 16) * Math.cos(since * 40);
    pointer.rotation.z = 0.42 * (share > 0 && share < 1 ? push + spring * 0.35 : push);

    const closer = easeInOut(span(time, spin * 0.62, spin), 2.4) * (1 - won);
    room.camera.position.set(lerp(0, 1.55, closer), lerp(1.35, 0.98, closer), lerp(9.6, 5.6, closer));
    room.camera.lookAt(lerp(0, 1.45, closer), lerp(0.82, HEIGHT, closer), 0);

    // The slice slides out of the wheel and comes to the front, where its name reads level.
    const x = Math.sin(won * Math.PI) * 0.7 - won * 1.5 * LARGE;
    const y = won * (resultHeight(FORWARD) - HEIGHT);
    const turn = -wheel.rotation.z;
    winner.position.set(
      x * Math.cos(turn) - y * Math.sin(turn),
      x * Math.sin(turn) + y * Math.cos(turn),
      won * FORWARD,
    );
    winner.scale.setScalar(lerp(1, LARGE, won));
    quiet.forEach((material, index) => material.color.copy(at(colours, index)).multiplyScalar(lerp(1, 0.3, won)));
    for (const name of otherNames) name.opacity = 1 - won;
    stand.rotation.y = lerp(-0.1, 0.02, easeOut(share, 2));
  };
};

