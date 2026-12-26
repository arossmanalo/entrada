import { CylinderGeometry, InstancedMesh, Matrix4, Quaternion, SphereGeometry, Vector3 } from 'three';
import { castOf } from '../room/cast';
import { at, beats, easeIn, easeInOut, lerp, overshoot, range, span } from '../room/motion';
import type { DrawBuilder } from '../room/room';

const SLOTS = 7;
const ACROSS = 1.24;
const DOWN = 0.98;
const BALL = 0.23;
const PEG = 0.075;
const FINALE = 2.4;
const LARGE = 2.25;
/** The room reads the names first, then the camera climbs to the marble. */
const LOOK = 1.1;
const CLIMB = 1;
/** The pegs' notes from the lowest row up, as multiples of the first. */
const PEG_NOTES = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];

/** A gold marble bounces down a tall board of pegs into one of the slots at the bottom. */
export const marbleDrop: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const cast = castOf(draw, SLOTS);
  const slots = cast.names.length;
  const width = Math.max(4, slots + 0.6) * ACROSS;
  const falling = seconds - LOOK - CLIMB - FINALE;
  const rows = Math.round(Math.min(34, 7 + falling * 0.62));
  const top = rows * DOWN + 2.2;

  const board = room.group();
  // Without the polish, or the lamp shows as a white patch in the middle of the drop.
  const matt = surfaces.lacquer.clone();
  matt.roughness = 0.62;
  const panel = room.slab(
    { width: width + 0.5, height: top + 3.4, depth: 0.3, round: 0.08 },
    { edge: surfaces.gold, front: matt, parent: board },
  );
  panel.position.set(0, top / 2 - 0.2, -0.36);
  for (const side of [-1, 1]) {
    const rail = room.slab(
      { width: 0.14, height: top + 3.2, depth: 0.5, round: 0.06 },
      { edge: surfaces.gold, front: surfaces.gold, parent: board },
    );
    rail.position.set((side * width) / 2, top / 2 - 0.2, -0.02);
  }

  const slotX = (index: number) => (index - (slots - 1) / 2) * ACROSS;
  const size = { width: ACROSS - 0.14, height: 0.86, depth: 0.1, round: 0.03 };
  const plates = cast.names.map((name, index) => {
    const plate = room.slab(size, {
      edge: surfaces.gold,
      front: surfaces.face(name, size.width, size.height, { finish: 'ivory', margin: 0.07, maxLines: 3, detail: index === cast.winner ? 1100 : 520 }),
      parent: board,
    });
    plate.position.set(slotX(index), -0.62, 0.02);
    return plate;
  });
  range(slots + 1).forEach((index) => {
    const wall = room.slab(
      { width: 0.07, height: 1.02, depth: 0.42, round: 0.03 },
      { edge: surfaces.gold, front: surfaces.gold, parent: board },
    );
    wall.position.set(slotX(index) - ACROSS / 2, 0.36, 0);
  });

  // Row 0 is the lowest. Its pegs stand on the walls between slots, so the last bounce decides.
  const pegsAcross = (row: number) => (row % 2 === 0 ? slots + 1 : slots);
  const pegX = (row: number, index: number) => (index - (pegsAcross(row) - 1) / 2) * ACROSS;
  const rowY = (row: number) => 0.95 + row * DOWN;
  const count = range(rows).reduce((all, row) => all + pegsAcross(row), 0);
  const pegs = new InstancedMesh(new CylinderGeometry(PEG, PEG, 0.44, 24), surfaces.gold, count);
  pegs.castShadow = true;
  pegs.frustumCulled = false;
  board.add(pegs);
  const lying = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
  const firstPeg: number[] = [];
  range(rows).reduce((next, row) => {
    firstPeg.push(next);
    return next + pegsAcross(row);
  }, 0);
  const setPeg = (row: number, index: number, size: number) => {
    pegs.setMatrixAt(
      at(firstPeg, row) + index,
      new Matrix4().compose(new Vector3(pegX(row, index), rowY(row), -0.02), lying, new Vector3(size, 1, size)),
    );
  };
  range(rows).forEach((row) => range(pegsAcross(row)).forEach((index) => setPeg(row, index, 1)));

  // Worked out from the winning slot upwards: each bounce goes half a step left or right.
  const hits: { x: number; index: number }[] = [];
  let x = slotX(cast.winner);
  range(rows).forEach((row) => {
    const last = pegsAcross(row) - 1;
    const near = x / ACROSS + last / 2;
    const left = Math.round(near - 0.5);
    const inside = (index: number) => index >= (row % 2 === 0 && slots > 2 ? 1 : 0) && index <= last - (row % 2 === 0 && slots > 2 ? 1 : 0);
    const choices = [left, left + 1].filter(inside);
    const index = choices[Math.floor(random() * choices.length)] ?? Math.min(last, Math.max(0, left));
    x = pegX(row, index);
    hits.push({ x, index });
  });
  hits.reverse();

  const ball = room.add(new SphereGeometry(BALL, 64, 48), surfaces.gold, board);
  // A groove round the marble shows that it is rolling.
  room.add(new CylinderGeometry(BALL * 1.006, BALL * 1.006, 0.035, 64, 1, true), surfaces.lacquer, ball);

  const start = LOOK + CLIMB;
  const steps = beats(rows + 1, falling, 2.1);
  const begin = { x: at(hits, 0).x + ACROSS * 0.1, y: rowY(rows - 1) + 1.5 };
  const seat = { x: slotX(cast.winner), y: 0.1 + BALL };
  const stopAt = (index: number) => {
    const hit = hits[index];
    return hit ? { x: hit.x, y: rowY(rows - 1 - index) + BALL + PEG * 0.9 } : seat;
  };
  const winner = at(plates, cast.winner);
  let struck: { row: number; index: number } | null = null;

  room.cue(LOOK, 'whoosh', { length: CLIMB, pitch: 1.2 });
  hits.forEach((hit, bounce) => {
    // Higher up the board is higher in pitch, always on notes that sit well together.
    const note = at(PEG_NOTES, (rows - 1 - bounce) % PEG_NOTES.length);
    room.cue(start + at(steps, bounce), 'peg', { pitch: note, pan: hit.x / 5 });
  });
  room.cue(start + falling, 'thud', { level: 0.9 });
  room.cue(start + falling + 0.35, 'whoosh', { length: 0.8, level: 0.7 });
  room.cue(start + falling + 0.85, 'win');

  return (time) => {
    const falls = time - start;
    let index = steps.findIndex((end) => falls < end);
    if (index === -1) index = steps.length;
    const landed = index >= steps.length;
    const from = index === 0 ? begin : stopAt(index - 1);
    const to = stopAt(Math.min(index, rows));
    const opens = index === 0 ? 0 : at(steps, index - 1);
    const share = landed ? 1 : span(falls, opens, at(steps, index));
    const hop = index === 0 ? 0 : 0.3;
    const drop = from.y - to.y;
    ball.position.set(
      lerp(from.x, to.x, share),
      landed ? seat.y + 0.12 * Math.abs(Math.sin((falls - at(steps, rows)) * 9)) * Math.exp(-(falls - at(steps, rows)) * 4) : from.y + hop * share * 2 - (hop * 2 + drop) * share * share,
      0.02,
    );
    if (falls < 0) ball.position.set(begin.x, begin.y, 0.02);
    ball.rotation.set(0.35, 0, -ball.position.x * 3.2 - Math.max(0, falls) * 1.6 * (landed ? 0 : 1));

    // The peg just struck jumps, then settles.
    if (struck) setPeg(struck.row, struck.index, 1);
    const hit = index > 0 ? hits[index - 1] : undefined;
    struck = hit ? { row: rows - index, index: hit.index } : null;
    if (struck && !landed) {
      const since = falls - opens;
      setPeg(struck.row, struck.index, 1 + 0.9 * Math.exp(-since * 9));
    }
    pegs.instanceMatrix.needsUpdate = true;

    // The board moves past a still camera, so the stage behind stays where it is.
    const lowest = 1.35;
    const follow = Math.max(lowest, ball.position.y - 0.35);
    const climb = easeInOut(span(time, LOOK, start), 3);
    const watched = falls < 0 ? lerp(lowest, follow, climb) : follow;
    const end = easeInOut(span(time, start + falling - 0.2, start + falling + 0.9), 2.6);
    board.position.y = 0.95 - lerp(watched, 0.1, end);
    board.position.z = lerp(0, 0.6, end);
    board.rotation.x = lerp(-0.08, 0, end);

    const won = span(time, start + falling + 0.35, start + falling + 1.15);
    const rise = easeInOut(won, 2.2);
    const large = lerp(1, LARGE, overshoot(won, 0.7));
    // The winning slot's name comes up under the marble and carries it to the front.
    winner.position.set(
      lerp(slotX(cast.winner), 0, rise),
      lerp(-0.62, 1.36 - board.position.y, rise),
      lerp(0.02, 2.4, rise),
    );
    winner.scale.setScalar(large);
    if (won > 0) {
      const top = winner.position.y + (size.height / 2) * large + BALL * lerp(1, 1.25, rise);
      ball.position.set(winner.position.x, Math.max(ball.position.y, top), winner.position.z);
      ball.scale.setScalar(lerp(1, 1.25, rise));
    } else ball.scale.setScalar(1);
    plates.forEach((plate, slot) => {
      if (slot === cast.winner) return;
      plate.position.y = -0.62 - 3 * easeIn(won, 2);
      plate.visible = won < 1;
    });
  };
};
