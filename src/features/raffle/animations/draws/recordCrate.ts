import { CylinderGeometry, TorusGeometry, type Mesh } from 'three';
import { fillers } from '../room/cast';
import { at, coast, easeIn, easeInOut, easeOut, lerp, range, shuffled, span } from '../room/motion';
import type { DrawBuilder } from '../room/room';
import type { Emblem } from '../room/artwork';
import type { Finish } from '../room/surfaces';

const SLEEVE = 2.75;
const FINALE = 2.5;
const SPACING = 0.27;
/** Sleeves on show at once: the ones tipped forward, and the ones still waiting behind. */
const AHEAD = 1;
const BEHIND = 9;
const FLOOR = 0.1;
const SCALE = 1.14;
/** How far back the crate goes once the right record is out of it. */
const AWAY = 9;
/** How often in a second the crate is checked for a sleeve going over, for its sound. */
const SLEEVE_CHECKS = 120;

type Cover = (pen: CanvasRenderingContext2D, emblem: Emblem) => void;

const circles: Cover = (pen) => {
  range(5).forEach((index) => {
    pen.lineWidth = 0.085;
    pen.beginPath();
    pen.arc(0, 0.42, 0.24 + index * 0.21, 0, Math.PI * 2);
    pen.stroke();
  });
};
const sunrise: Cover = (pen, emblem) => {
  pen.save();
  pen.beginPath();
  pen.rect(-SLEEVE / 2, -0.5, SLEEVE, SLEEVE / 2 + 0.38);
  pen.clip();
  emblem(pen, SLEEVE - 0.34, SLEEVE - 0.2, 26);
  pen.restore();
};
const stripes: Cover = (pen) => {
  range(6).forEach((index) => pen.fillRect(-1.12, -0.34 + index * 0.25, 2.24, 0.06 + index * 0.024));
};
const COVERS: { finish: Finish; art: Cover }[] = [
  { finish: 'ivory', art: sunrise },
  { finish: 'lacquer', art: circles },
  { finish: 'gold', art: stripes },
  { finish: 'lacquer', art: sunrise },
  { finish: 'ivory', art: circles },
];

/** Someone thumbs through a crate of records, slows, goes one too far, and comes back. */
export const recordCrate: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  room.floor();
  const end = seconds - FINALE;
  const past = end - 0.75;
  const run = coast(past - 0.7, Math.min(8, past - 1.5), 2.3);
  const last = Math.max(8, Math.round(run.atSpeed * 6.5));
  const others = shuffled(fillers(draw, Math.max(12, Math.min(24, draw.others.length))), random);
  const nameAt = (index: number) => (index === last ? draw.winner : at(others, index % others.length));

  const crate = room.group();
  crate.position.set(0, 0, 0.4);
  crate.scale.setScalar(SCALE);
  const deep = (AHEAD + BEHIND) * SPACING;
  const box: Mesh[] = [];
  const homes: number[] = [];
  const board = (width: number, height: number, depth: number, x: number, y: number, z: number) => {
    const part = room.slab({ width, height, depth, round: 0.05 }, { edge: surfaces.gold, front: surfaces.lacquer, parent: crate });
    part.position.set(x, y, z);
    box.push(part);
    homes.push(z);
  };
  const wide = SLEEVE + 0.5;
  board(wide + 0.2, 0.94, 0.14, 0, 0.47, 1.62);
  board(wide + 0.2, 1.3, 0.14, 0, 0.65, -deep * 0.72);
  board(0.14, 1.05, deep * 0.72 + 1.6, wide / 2, 0.52, (1.62 - deep * 0.72) / 2);
  board(0.14, 1.05, deep * 0.72 + 1.6, -wide / 2, 0.52, (1.62 - deep * 0.72) / 2);
  const label = room.add(new TorusGeometry(0.24, 0.035, 14, 60), surfaces.gold, crate);
  label.position.set(0, 0.5, 1.71);
  box.push(label);
  homes.push(1.71);

  const makeFace = (name: string, cover: (typeof COVERS)[number], detail: number) =>
    surfaces.face('', SLEEVE, SLEEVE, {
      finish: cover.finish,
      detail,
      decorate: (pen, ink) => {
        // The name runs along the top of the sleeve, where it shows above the crate.
        pen.save();
        pen.translate(0, -SLEEVE / 2 + 0.6);
        surfaces.write(pen, name, SLEEVE - 0.34, 0.86);
        pen.restore();
        pen.fillStyle = ink;
        pen.save();
        pen.translate(0, 0.34);
        cover.art(pen, surfaces.look.emblem);
        pen.restore();
      },
    });
  const faces = new Map<string, ReturnType<typeof makeFace>>();
  const faceFor = (index: number) => {
    const key = index === last ? 'winner' : String(index % others.length);
    const made = faces.get(key);
    if (made) return made;
    const face = makeFace(nameAt(index), at(COVERS, index % COVERS.length), index === last ? 520 : 250);
    faces.set(key, face);
    return face;
  };
  range(others.length).forEach(faceFor);
  faceFor(last);

  const pool = range(AHEAD + BEHIND + 1).map(() => {
    const hinge = room.group(crate);
    const sleeve = room.slab(
      { width: SLEEVE, height: SLEEVE, depth: 0.075, round: 0.02 },
      { edge: surfaces.ivory, front: surfaces.ivory, back: surfaces.lacquer, parent: hinge },
    );
    sleeve.position.y = SLEEVE / 2;
    return { hinge, sleeve };
  });
  const record = room.group();
  const disc = room.add(new CylinderGeometry(1.24, 1.24, 0.035, 110), surfaces.lacquer, record);
  disc.rotation.x = Math.PI / 2;
  range(6).forEach((index) => {
    const groove = room.add(new TorusGeometry(0.58 + index * 0.115, 0.008, 8, 120), surfaces.deep, record);
    groove.position.z = 0.02;
  });
  const middle = room.add(new CylinderGeometry(0.42, 0.42, 0.045, 60), surfaces.gold, record);
  middle.rotation.x = Math.PI / 2;

  const reached = (time: number) => {
    // One sleeve too far, then back to the right one.
    return (last + 1) * run.share(time - 0.7) - easeInOut(span(time, end - 0.45, end + 0.05), 2);
  };

  range(Math.ceil(end * SLEEVE_CHECKS)).forEach((check) => {
    const time = check / SLEEVE_CHECKS;
    const next = reached(time + 1 / SLEEVE_CHECKS);
    // Each sleeve claps over as it passes, going forwards or coming back.
    if (Math.floor(next) === Math.floor(reached(time))) return;
    const quick = Math.abs(next - reached(time)) * SLEEVE_CHECKS;
    room.cue(time, 'flip', { level: lerp(1, 0.55, span(quick, 1, 8)), pitch: 0.6 + 0.2 * random() });
  });
  room.cue(end - 1.5, 'drumroll', { length: 1.6 });
  room.cue(end + 0.15, 'whoosh', { length: 0.9 });
  room.cue(end + 0.95, 'win');
  room.cue(end + 1.15, 'scrape', { length: 0.6, level: 0.5, pitch: 0.5 });

  return (time) => {
    const flipped = reached(time);
    const first = Math.floor(flipped) - AHEAD;
    const rise = easeInOut(span(time, end + 0.15, end + 1.15), 2.4);
    pool.forEach(({ hinge, sleeve }, slot) => {
      const index = first + ((((slot - first) % pool.length) + pool.length) % pool.length);
      hinge.visible = index >= 0 && flipped - index < 1;
      if (!hinge.visible) return;
      const face = faceFor(index);
      if (Array.isArray(sleeve.material) && sleeve.material[4] !== face) {
        sleeve.material = [surfaces.ivory, surfaces.ivory, surfaces.ivory, surfaces.ivory, face, surfaces.lacquer];
      }
      // How far this one has been tipped towards the room.
      const tipped = easeInOut((flipped - index) / 0.6, 1.7);
      const swept = easeIn((flipped - index - 0.2) / 0.8, 1.7);
      const waiting = Math.max(0, index - flipped);
      // It comes up over the front of the crate and sweeps away under the room's eyes.
      hinge.position.set(0, FLOOR + tipped * 0.95 - swept * 5.4, lerp(0.75 - waiting * SPACING - rise * AWAY, 1.7, tipped) + swept * 2.6);
      hinge.rotation.x = lerp(-0.16, 0.5, tipped) + swept * 0.9;
      if (index === last && rise > 0) {
        hinge.position.y = lerp(FLOOR, 0.15, rise) + Math.sin(rise * Math.PI) * 1.2;
        hinge.position.z = lerp(0.75, 1.6, rise);
        hinge.position.x = lerp(0, -0.8, rise);
        hinge.rotation.x = lerp(hinge.rotation.x, 0, rise);
      }
    });
    // Not before the sleeve has settled, or the record shows in front of the name.
    const slide = easeOut(span(time, end + 1.15, end + 1.85), 3);
    record.visible = slide > 0;
    record.scale.setScalar(SCALE);
    record.position.set(lerp(-0.9, 1.05, slide), (0.15 + SLEEVE / 2) * SCALE, 0.4 + 1.6 * SCALE);
    for (const part of box) part.position.z = at(homes, box.indexOf(part)) - rise * AWAY;
    record.rotation.z = -time * 1.6;
    const closer = easeInOut(span(time, end * 0.5, end), 2) * (1 - rise);
    room.camera.position.set(0, lerp(2.5, lerp(2.15, 1.7, rise), Math.max(closer, rise)), lerp(8.6, 8.2, closer));
    room.camera.lookAt(0, lerp(1.5, 1.38, rise), 0);
  };
};
