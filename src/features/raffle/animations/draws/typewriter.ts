import { CanvasTexture, CylinderGeometry, LinearFilter, PlaneGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, CatmullRomCurve3, Vector3 } from 'three';
import { fillers } from '../room/cast';
import { at, clamp01, easeInOut, easeOut, lerp, range, span } from '../room/motion';
import type { DrawBuilder } from '../room/room';
import { wrapRows } from '../room/rows';

const PAPER_WIDTH = 9.4;
/** Paper above the first line, and below the last, which stays behind the roller. */
const PAPER_ENDS = { top: 0.9, bottom: 1.4 };
const LINE = 0.98;
/** Letters on a line. A longer name goes on to the next line, so its size says nothing beforehand. */
const LINE_LETTERS = 18;
/** Names longer than these lines hold are typed smaller. */
const MOST_ROWS = 3;
const TYPED_WIDTH = PAPER_WIDTH - 1.6;
const LEFT = -TYPED_WIDTH / 2;
/** Moving on to the next line takes as long as this many keys. */
const RETURN_KEYS = 3;
/** The longest the winner's name takes to type, and always the same: a different start would give it away. */
const SLOW = 4;
const FINALE = 2.4;
/** Clean paper left above the winner's line, so no other name is in the last picture. */
const CLEAN_LINES = 3;
const TYPE_SECONDS = 0.085;
const DETAIL = 160;
/** Where each line is struck, from the middle of the paper's visible part. */
const STRIKE_Y = 0.55;

interface Stroke {
  time: number;
  line: number;
  column: number;
  letter: string;
  /** Strikes a letter out instead of writing one. */
  out: boolean;
}

/** A typewriter tries names and strikes them out, then types the winner's, key by key. */
export const typewriter: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const end = seconds - FINALE;
  const cellFor = (letters: number) => TYPED_WIDTH / Math.max(LINE_LETTERS, letters);
  let across = LINE_LETTERS;
  while (wrapRows(draw.winner, across).length > MOST_ROWS) across += 1;
  const cell = cellFor(across);
  const rows = wrapRows(draw.winner, across);

  // The winner's name gets the slow, heavy keys; the tries before it fill what is left.
  const slow = Math.min(end * 0.42, SLOW);
  const tryTime = end - slow - 0.9;
  const hopefuls = fillers(draw, Math.max(1, Math.min(7, Math.round(tryTime / 2.5))));
  const each = tryTime / hopefuls.length;
  const strokes: Stroke[] = [];
  const feeds: number[] = [];
  hopefuls.forEach((name, line) => {
    const begin = 0.5 + line * each;
    const typing = each * 0.46;
    const step = Math.min(TYPE_SECONDS * 1.3, typing / name.length);
    [...name].forEach((letter, column) => {
      strokes.push({ time: begin + column * step + random() * step * 0.4, line, column, letter, out: false });
    });
    const striking = begin + each * 0.68;
    const quick = Math.min(0.045, (each * 0.18) / name.length);
    [...name].forEach((letter, column) => {
      if (letter !== ' ') strokes.push({ time: striking + column * quick, line, column, letter: 'X', out: true });
    });
    feeds.push(begin + each * 0.92);
  });
  const first = hopefuls.length + CLEAN_LINES;
  const last = first + rows.length - 1;
  const winnerFrom = end - slow;
  range(CLEAN_LINES).forEach((index) => feeds.push(winnerFrom - 0.62 + index * 0.17));
  const keys = rows.reduce((sum, row) => sum + row.length, 0) + (rows.length - 1) * RETURN_KEYS;
  const keyAt = (key: number) => winnerFrom + slow * (keys < 2 ? 1 : key / (keys - 1)) ** 1.25;
  let key = 0;
  rows.forEach((row, index) => {
    if (index > 0) {
      feeds.push(keyAt(key));
      key += RETURN_KEYS;
    }
    [...row].forEach((letter, column) => {
      strokes.push({ time: keyAt(key), line: first + index, column, letter, out: false });
      key += 1;
    });
  });
  // Only as long as the draw needs: every key struck sends the whole sheet to the graphics card.
  const paperHeight = PAPER_ENDS.top + last * LINE + PAPER_ENDS.bottom;
  const lineY = (line: number) => paperHeight / 2 - PAPER_ENDS.top - line * LINE;
  // A try too long for its line is typed smaller; the winner's name is on lines that fit.
  const cellOn = (line: number) => (line < first ? cellFor(hopefuls[line]?.length ?? 0) : cell);
  // Every line starts at the same margin, as on a real one.
  const columnX = (line: number, column: number) => LEFT + (column + 0.5) * cellOn(line);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PAPER_WIDTH * DETAIL);
  canvas.height = Math.round(paperHeight * DETAIL);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser can’t paint lettering.');
  const ink = `#${surfaces.lacquer.color.getHexString(SRGBColorSpace)}`;
  const blank = () => {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(DETAIL, 0, 0, DETAIL, canvas.width / 2, canvas.height / 2);
  };
  const strike = ({ line, column, letter, out }: Stroke) => {
    const size = cellOn(line);
    context.save();
    context.translate(columnX(line, column), -lineY(line));
    // No two keys land quite alike.
    context.rotate((((column * 7 + line * 3) % 5) - 2) * 0.008);
    context.scale(size / 100, size / 100);
    context.font = `${surfaces.look.weight} 138px ${surfaces.look.lettering}, sans-serif`;
    context.textAlign = 'center';
    context.fillStyle = ink;
    context.globalAlpha = out ? 0.92 : 0.96 - ((column * 13) % 7) * 0.012;
    context.fillText(letter, 0, 48);
    context.restore();
  };
  blank();
  const picture = new CanvasTexture(canvas);
  picture.colorSpace = SRGBColorSpace;
  picture.generateMipmaps = false;
  picture.minFilter = LinearFilter;
  const sheetSurface = surfaces.ivory.clone();
  sheetSurface.map = picture;

  const carriage = room.group();
  const paper = room.group(carriage);
  const sheet = room.add(new PlaneGeometry(PAPER_WIDTH, paperHeight), sheetSurface, paper);
  sheet.receiveShadow = true;
  // The winner's double underline, drawn out one letter's width at a time.
  const letters = at(rows, rows.length - 1).length;
  const underline = room.group(paper);
  underline.position.set(LEFT, lineY(last) - cell * 0.55, 0.004);
  for (const row of [0, 1]) {
    const rule = room.add(new PlaneGeometry(letters * cell, 0.045), surfaces.lacquer, underline);
    rule.position.set((letters * cell) / 2, row * -0.1, 0);
    rule.castShadow = false;
  }
  const platen = room.add(new CylinderGeometry(0.42, 0.42, PAPER_WIDTH + 1, 64), surfaces.lacquer, carriage);
  platen.rotation.z = Math.PI / 2;
  platen.position.set(0, STRIKE_Y - 0.95, 0.3);
  for (const side of [-1, 1]) {
    const knob = room.add(new CylinderGeometry(0.5, 0.5, 0.3, 48), surfaces.gold, carriage);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(side * (PAPER_WIDTH / 2 + 0.66), STRIKE_Y - 0.95, 0.3);
  }
  const bailBar = room.group(carriage);
  const bail = room.add(new CylinderGeometry(0.05, 0.05, PAPER_WIDTH + 0.8, 24), surfaces.gold, bailBar);
  bail.rotation.z = Math.PI / 2;
  bail.position.set(0, STRIKE_Y + 0.52, 0.12);
  for (const side of [-0.32, 0.32]) {
    const roller = room.add(new CylinderGeometry(0.12, 0.12, 0.42, 32), surfaces.lacquer, bailBar);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(side * PAPER_WIDTH, STRIKE_Y + 0.52, 0.12);
  }

  // The housing the paper comes up out of. It stays where it is while the carriage runs.
  const housing = room.slab(
    { width: PAPER_WIDTH + 3.4, height: 4, depth: 0.8, round: 0.24 },
    { edge: surfaces.gold, front: surfaces.lacquer },
  );
  housing.position.set(0, STRIKE_Y - 1.3 - 2, 0.42);

  // The machine below: a gold guide where the keys land, and a fan of type bars.
  const guide = room.add(new TorusGeometry(0.46, 0.05, 16, 60, Math.PI), surfaces.gold);
  guide.rotation.z = Math.PI;
  guide.position.set(0, STRIKE_Y + 0.02, 0.24);
  const curve = new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0, 0.9, 0.16), new Vector3(0, 1.75, 0.02), new Vector3(0, 2.2, -0.2)]);
  const barBody = new TubeGeometry(curve, 40, 0.05, 12);
  const bars = range(17).map((index) => {
    const pivot = room.group();
    const fan = (index - 8) / 8;
    pivot.position.set(fan * 1.5, -1.72, 1.35 - Math.abs(fan) * 0.35);
    const arm = room.group(pivot);
    room.add(barBody, surfaces.gold, arm);
    const head = room.slab({ width: 0.32, height: 0.36, depth: 0.14, round: 0.03 }, { edge: surfaces.gold, front: surfaces.gold, parent: arm });
    head.position.set(0, 2.2, -0.24);
    arm.rotation.z = Math.atan2(fan * 1.5, 2.2);
    return { pivot, arm, fan };
  });

  // Once the name is there, it comes to the middle and the camera moves in as far as it leaves room.
  const nameWidth = Math.max(...rows.map((row) => row.length)) * cell;
  const middle = { x: LEFT + nameWidth / 2, y: ((rows.length - 1) * LINE) / 2 };
  const near = Math.max(5, nameWidth / 0.85, (rows.length * LINE) / 0.28);

  strokes.sort((a, b) => a.time - b.time);
  let struck = 0;

  for (const { time, letter, out } of strokes) {
    if (letter !== ' ') room.cue(time, 'key', { level: out ? 0.45 : 1, pitch: 0.92 + 0.16 * random() });
  }
  for (const feed of feeds) room.cue(feed, 'ratchet', { level: 0.8 });
  room.cue(end + 0.05, 'bell');
  room.cue(end + 0.45, 'win');

  return (time) => {
    const due = strokes.findIndex((stroke) => stroke.time > time);
    const count = due === -1 ? strokes.length : due;
    if (count < struck) {
      blank();
      struck = 0;
    }
    if (count > struck) {
      strokes.slice(struck, count).forEach(strike);
      struck = count;
      picture.needsUpdate = true;
    }

    const line = feeds.filter((feed) => time >= feed).length;
    const fed = Math.min(line, last);
    const feedShare = fed === 0 ? 1 : easeInOut(span(time, at(feeds, fed - 1), at(feeds, fed - 1) + 0.28), 2);
    const feed = fed === 0 ? 0 : fed - 1 + feedShare;
    // The paper steps up a line at a time, keeping the line being typed at the guide.
    // The bail that holds the paper down swings up out of the way of the name.
    bailBar.position.y = (1.5 + (rows.length - 1) * LINE) * easeInOut(span(time, end, end + 0.6), 2);
    const ruled = Math.ceil(letters * span(time, end + 0.4, end + 1)) / letters;
    underline.scale.x = Math.max(0.001, ruled);
    underline.visible = ruled > 0;
    const lift = 0.38 * easeInOut(span(time, end + 0.1, end + 0.4), 2);
    paper.position.set(0, STRIKE_Y - lerp(lineY(0), lineY(0) - LINE, feed) + lift, 0);

    const next = strokes[count];
    const latest = strokes[count - 1];
    const targetX = (stroke: Stroke | undefined) => (stroke ? -columnX(stroke.line, stroke.column) * 0.62 : 0);
    const after = latest ? time - latest.time : 0;
    const wait = next && latest ? next.time - latest.time : 1;
    const slide = clamp01(after / Math.min(0.32, Math.max(0.05, wait)));
    const shift = latest ? lerp(targetX(latest), targetX(next ?? latest), easeInOut(slide, 2)) : targetX(next);
    const done = easeInOut(span(time, end + 0.1, end + 1), 2.4);
    carriage.position.x = lerp(shift, -middle.x, done);

    bars.forEach(({ arm, pivot, fan }, index) => {
      const mine = latest && (latest.letter.toUpperCase().charCodeAt(0) * 5 + latest.column) % bars.length === index;
      const hit = mine ? Math.exp(-(((after - 0.015) / 0.045) ** 2)) : 0;
      arm.rotation.x = lerp(1.05, 0.02, hit);
      // Every bar meets the paper at the same place, wherever the letter has moved to.
      const aim = latest ? carriage.position.x + columnX(latest.line, latest.column) : 0;
      arm.rotation.z = Math.atan2(fan * 1.5 - aim * hit, 2.2);
      pivot.position.y = lerp(-1.72, -4.2, done);
    });
    guide.position.x = latest ? lerp(0, carriage.position.x + columnX(latest.line, latest.column), 1 - done) : 0;
    guide.position.y = STRIKE_Y + 0.02 - done * 3;
    const jolt = latest ? Math.exp(-after * 26) * 0.018 : 0;
    carriage.position.y = -jolt;
    const closer = easeInOut(span(time, winnerFrom, end + 0.8), 2);
    const distance = lerp(lerp(9.6, 8.4, closer), near, done);
    room.camera.position.set(0, lerp(1.35, 0.85, closer) + middle.y * done, distance);
    room.camera.lookAt(0, lerp(lerp(0.82, STRIKE_Y + 0.1, closer), STRIKE_Y + 0.2 + middle.y - distance * 0.082, done), 0);
    room.dim(lerp(1, 1.06, easeOut(done)));
  };
};
