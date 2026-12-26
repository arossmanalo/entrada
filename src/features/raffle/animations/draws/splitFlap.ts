import { Float32BufferAttribute, PlaneGeometry, type Mesh } from 'three';
import { at, easeIn, easeInOut, lerp, range, shuffled, span } from '../room/motion';
import type { DrawBuilder } from '../room/room';
import { boardFor, rowsOn, type Board } from '../room/rows';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const CELL = { width: 0.62, height: 0.98, gap: 0.075 };
const FINALE = 2;
/** Flaps turn this often until their last seconds, when they slow to a stop. */
const FLIP = 0.1;
const SLOWING = 1.7;
const CURVE = 1.7;
/** The last flaps to stop are letters, so the wait is never for an empty one. */
const LAST_LETTERS = 3;
/** Seconds between the clacks of a board full of turning flaps. */
const PATTER = 0.07;

const STEP = { x: CELL.width + CELL.gap, y: CELL.height + 0.2 };

function measure({ columns, rows }: Board) {
  const wide = columns * STEP.x + 0.5;
  const tall = rows * STEP.y + 0.42;
  return { wide, tall, fit: Math.min(9.2 / wide, 4 / tall, 1.35) };
}

/** How many flips a flap still has to make with this long left: slower and slower to none. */
function flipsLeft(left: number): number {
  const slow = SLOWING / (CURVE * FLIP);
  return left < SLOWING ? slow * (left / SLOWING) ** CURVE : slow + (left - SLOWING) / FLIP;
}

/** A departures board clatters through the alphabet, its letters locking in out of order. */
export const splitFlap: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const everyone = [draw.winner, ...draw.others].map((name) => name.toUpperCase());
  const size = boardFor(everyone, (board) => measure(board).fit);
  const { columns } = size;
  const rows = rowsOn(size, draw.winner.toUpperCase());
  const symbols = [...new Set([' ', ...ALPHABET, ...rows.join('')])];

  // Every letter painted once on one sheet; each flap shows its own piece of it.
  const across = 8;
  const down = Math.ceil(symbols.length / across);
  const sheet = surfaces.face('', across * CELL.width, down * CELL.height, {
    finish: 'lacquer',
    detail: 260,
    decorate: (pen) => {
      symbols.forEach((symbol, index) => {
        pen.save();
        pen.translate(
          ((index % across) + 0.5 - across / 2) * CELL.width,
          (Math.floor(index / across) + 0.5 - down / 2) * CELL.height,
        );
        if (symbol !== ' ') surfaces.write(pen, symbol, CELL.width * 0.86, CELL.height * 0.9, { maxLines: 1 });
        pen.restore();
      });
    },
  });
  const halves = new Map<string, PlaneGeometry>();
  const half = (symbol: string, top: boolean) => {
    const key = `${symbol}${top}`;
    const made = halves.get(key);
    if (made) return made;
    const index = Math.max(0, symbols.indexOf(symbol));
    const left = (index % across) / across;
    const upper = 1 - (Math.floor(index / across) + (top ? 0 : 0.5)) / down;
    const lower = upper - 0.5 / down;
    const right = left + 1 / across;
    const flap = new PlaneGeometry(CELL.width, CELL.height / 2 - 0.008);
    flap.setAttribute('uv', new Float32BufferAttribute([left, upper, right, upper, left, lower, right, lower], 2));
    halves.set(key, flap);
    return flap;
  };

  const { wide, tall, fit } = measure(size);
  const board = room.group();
  board.position.y = 0.95;
  board.scale.setScalar(fit);
  const casing = room.slab({ width: wide + 0.34, height: tall + 0.34, depth: 0.4, round: 0.14 }, { edge: surfaces.gold, front: surfaces.gold, parent: board });
  casing.position.z = -0.32;
  const panel = room.slab({ width: wide, height: tall, depth: 0.1, round: 0.05 }, { edge: surfaces.deep, front: surfaces.deep, parent: board });
  panel.position.z = -0.13;

  const end = seconds - FINALE;
  const letters = rows.flatMap((row, line) => range(columns).map((column) => ({ line, column, symbol: row[column] ?? ' ' })));
  // Empty flaps stop in among the letters: stopping first, they would show how long the name is.
  const spelled = shuffled(letters.filter((letter) => letter.symbol !== ' '), random);
  const early = shuffled([...letters.filter((letter) => letter.symbol === ' '), ...spelled.slice(LAST_LETTERS)], random);
  const stopping = [...early, ...spelled.slice(0, LAST_LETTERS)];
  const lockAt = new Map(
    stopping.map((letter, order) => {
      // The first ones come quickly; the last ones keep the room waiting.
      const share = order / (stopping.length - 1);
      return [letter, lerp(Math.min(2.4, end * 0.25), end, share ** 1.35)];
    }),
  );
  const cells = letters.map((letter) => {
    const cell = room.group(board);
    // Each row sits in the middle of the board.
    const shift = Math.floor((columns - at(rows, letter.line).length) / 2);
    const column = (letter.column + shift) % columns;
    cell.position.set((column - (columns - 1) / 2) * STEP.x, ((rows.length - 1) / 2 - letter.line) * STEP.y, 0);
    const quarter = CELL.height / 4;
    const still = (top: boolean) => {
      const flap = room.add(half(' ', top), sheet, cell);
      flap.position.y = top ? quarter : -quarter;
      return flap;
    };
    const upper = still(true);
    const lower = still(false);
    const turning = room.group(cell);
    const front = room.add(half(' ', true), sheet, turning);
    front.position.set(0, quarter, 0.012);
    const back = room.add(half(' ', false), sheet, turning);
    back.position.set(0, quarter, 0.008);
    back.rotation.x = Math.PI;
    const lock = lockAt.get(letter) ?? end;
    const order = shuffled([...ALPHABET], random);
    return { letter, upper, lower, turning, front, back, lock, order };
  });

  const show = (flap: Mesh, symbol: string, top: boolean) => {
    const wanted = half(symbol, top);
    if (flap.geometry !== wanted) flap.geometry = wanted;
  };

  // Too many flaps turn at once to hear each one: a patter that thins out as they lock.
  const locks = [...lockAt.values()].sort((a, b) => a - b);
  range(Math.floor(end / PATTER)).forEach((beat) => {
    const time = beat * PATTER;
    const turning = locks.filter((lock) => lock > time).length / locks.length;
    if (turning > 0) room.cue(time, 'clack', { level: 0.12 + 0.3 * turning, pitch: 1.1 + 0.5 * random(), pan: random() * 1.2 - 0.6 });
  });
  spelled.forEach((letter) => room.cue(lockAt.get(letter) ?? end, 'clack', { pitch: 0.75, pan: (letter.column / columns) * 1.2 - 0.6 }));
  room.cue(end + 0.15, 'win');

  return (time) => {
    for (const cell of cells) {
      const left = flipsLeft(Math.max(0, cell.lock - time));
      // Counting down to 0, which is the letter it was always going to stop on.
      const next = Math.floor(left);
      const share = 1 - (left - next);
      const symbolAt = (index: number) =>
        index <= 0 ? cell.letter.symbol : at(cell.order, index % cell.order.length);
      const done = left === 0;
      const shown = done ? cell.letter.symbol : symbolAt(next + 1);
      const coming = symbolAt(next);
      show(cell.upper, coming, true);
      show(cell.lower, shown, false);
      show(cell.front, shown, true);
      show(cell.back, coming, false);
      cell.turning.visible = !done;
      cell.turning.rotation.x = Math.PI * easeIn(share, 1.6);
    }
    const last = Math.max(0, ...[...lockAt.values()]);
    const closer = easeInOut(span(time, end * 0.55, end), 2);
    const result = easeInOut(span(time, end + 0.5, end + 1.4), 2);
    room.camera.position.z = lerp(lerp(9.6, 8.7, closer), 10.8, result);
    board.position.y = lerp(0.95, 1.82, result);
    room.dim(1 + 0.4 * Math.sin(span(time, last, last + 0.9) * Math.PI));
  };
};
