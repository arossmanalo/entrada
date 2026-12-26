// What the Gold script design is made of. Each piece is drawn as an outline, traced by tracer.js,
// and saved with the numbers the app needs to set it like type: all in ems of the piece's font.

const EYE = 2700;

/** Where a glyph stands decides which of its sides show: towards the middle of the screen. */
const STANDS = { left: 1, centre: 0, right: -1 };

const DIGITS = { font: 'Archivo Black', size: 860, margin: 130, deep: 150, bevel: 5, aside: 900, below: 420 };
/** The number in gold: its rounder edges catch the light, since its flat front can't. */
const GOLD_DIGITS = { ...DIGITS, bevel: 11 };
// The peso sign comes from Crimson Pro, since Gupter has none.
const LETTERS = { font: 'Gupter", "Crimson Pro', size: 300, margin: 64, deep: 84, bevel: 3.5, aside: 560, below: 260 };
const SCRIPT = { font: 'Herr Von Muellerhoff', size: 460, margin: 64 };

const CAPITALS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÑÁÉÍÓÚÜÇ0123456789.,’-&!:()/?+%“”₱';
/** What "st", "nd", "rd" and "th" are written with, for an event's number at the right of the wall. */
const ENDINGS = 'dhnrst';
const NUMBER_WORDS = ['one', 'seven', 'eighteen', 'thirty', 'forty', 'sixty', 'seventy', 'eighty', 'ninety'];
const UPRIGHT = ['second', 'seconds', 'vote', 'votes', 'question', 'questions', 'bingo', 'correct', 'first', ...NUMBER_WORDS];
const LEVEL = ['first', 'correct', 'congratulations', 'welcome', 'ask away'];

const round = (value) => Math.round(value * 10000) / 10000;

function glyph(kit, character, stand, passes, gold = false) {
  const { font, size, margin, deep, bevel, aside, below } = kit;
  const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  pen.font = `${size}px "${font}"`;
  const box = pen.measureText(character);
  const left = Math.ceil(box.actualBoundingBoxLeft) + margin;
  const top = Math.ceil(box.actualBoundingBoxAscent) + margin;
  const width = left + Math.ceil(box.actualBoundingBoxRight) + margin;
  const height = top + Math.ceil(box.actualBoundingBoxDescent) + margin;
  pen.canvas.width = width;
  pen.canvas.height = height;
  pen.font = `${size}px "${font}"`;
  pen.fillText(character, left, top);
  const eye = [width / 2 + STANDS[stand] * aside, top - size * 0.35 + below, EYE];
  const light = tracePiece({ kind: gold ? 'gold solid' : 'solid', pen, width, height, eye, passes, deep, bevel });
  return {
    picture: develop(light, width, height, passes, gold),
    facts: {
      width: round(width / size),
      height: round(height / size),
      left: round(-left / size),
      top: round(-top / size),
      advance: round(box.width / size),
    },
  };
}

function ribbon(draw, width, height, passes, unit) {
  const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  draw(pen);
  const eye = [width / 2, height / 2 + 200, EYE];
  const light = tracePiece({ kind: 'ribbon', pen, width, height, eye, passes, deep: 40, lift: 40, round: 10 });
  return {
    picture: develop(light, width, height, passes, true),
    facts: { width: round(width / unit), height: round(height / unit) },
  };
}

function word(text, upright, passes) {
  const { font, size, margin } = SCRIPT;
  const ruler = new OffscreenCanvas(1, 1).getContext('2d');
  ruler.font = `${size}px "${font}"`;
  const box = ruler.measureText(text);
  const long = Math.ceil(box.actualBoundingBoxLeft + box.actualBoundingBoxRight) + margin * 2;
  const tall = Math.ceil(box.actualBoundingBoxAscent + box.actualBoundingBoxDescent) + margin * 2;
  const draw = (pen) => {
    if (upright) {
      pen.translate(0, long);
      pen.rotate(-Math.PI / 2);
    }
    pen.font = `${size}px "${font}"`;
    pen.lineWidth = size / 150;
    pen.lineJoin = 'round';
    const x = margin + box.actualBoundingBoxLeft;
    const y = margin + box.actualBoundingBoxAscent;
    pen.fillText(text, x, y);
    pen.strokeText(text, x, y);
  };
  return upright ? ribbon(draw, tall, long, passes, size) : ribbon(draw, long, tall, passes, size);
}

/** Traced from the family's own welcome sign, so it is the same handwriting. */
async function fifty(passes) {
  const path = new Path2D(await (await fetch('fifty.path.txt')).text());
  const scale = 0.8;
  const draw = (pen) => {
    pen.translate(56, -10);
    pen.scale(scale, scale);
    pen.fill(path, 'evenodd');
  };
  return ribbon(draw, 560, 1400, passes, 860);
}

function ball(kind, radius, passes) {
  const width = Math.round(radius * 3.4);
  const height = Math.round(radius * 3.6);
  const balloon = kind.includes('balloon');
  const eye = [width / 2, height / 2 + 100, EYE];
  const lift = balloon ? radius * 0.7 : radius * 1.1;
  const light = tracePiece({ kind, width, height, eye, passes, radius, lift, deep: balloon ? 150 : 60 });
  return {
    picture: develop(light, width, height, passes, kind.startsWith('gold')),
    facts: { width: 3.4, height: 3.6 },
  };
}

const slug = (text) => text.replaceAll(' ', '-');
/** Capitals and marks by code point: file names can't hold every character on every computer. */
const code = (character) => character.codePointAt(0).toString(16).padStart(4, '0');

function listPieces() {
  const pieces = [];
  for (const stand of ['left', 'right', 'centre']) {
    for (const character of '0123456789:ABCD') {
      pieces.push([`digit-${stand}-${code(character)}`, (passes) => glyph(DIGITS, character, stand, passes)]);
    }
    for (const character of CAPITALS) {
      pieces.push([`letter-${stand}-${code(character)}`, (passes) => glyph(LETTERS, character, stand, passes)]);
    }
  }
  for (const character of '0123456789') {
    pieces.push([`gold-left-${code(character)}`, (passes) => glyph(GOLD_DIGITS, character, 'left', passes, true)]);
  }
  for (const character of ENDINGS) {
    pieces.push([`digit-right-${code(character)}`, (passes) => glyph(DIGITS, character, 'right', passes)]);
  }
  for (const text of UPRIGHT) pieces.push([`up-${slug(text)}`, (passes) => word(text, true, passes)]);
  for (const text of LEVEL) pieces.push([`word-${slug(text)}`, (passes) => word(text, false, passes)]);
  pieces.push(['up-fifty', fifty]);
  pieces.push(['ball-gold-bead', (passes) => ball('gold bead', 36, passes)]);
  pieces.push(['ball-pearl', (passes) => ball('pearl', 36, passes)]);
  pieces.push(['ball-gold-balloon', (passes) => ball('gold balloon', 120, passes)]);
  pieces.push(['ball-balloon', (passes) => ball('balloon', 120, passes)]);
  return pieces;
}

async function make() {
  const query = new URLSearchParams(location.search);
  const passes = Number(query.get('passes') ?? 700);
  const only = query.get('only') ? new RegExp(query.get('only')) : /./;
  const [part, parts] = (query.get('part') ?? '0/1').split('/').map(Number);
  await Promise.all([DIGITS, LETTERS, SCRIPT].map(({ font }) => document.fonts.load(`100px "${font}"`, 'A₱')));
  const list = listPieces().filter(([name]) => only.test(name)).filter((_, index) => index % parts === part);
  for (const [name, render] of list) {
    document.title = name;
    const { picture, facts } = await render(passes);
    const file = await picture.convertToBlob({ type: 'image/webp', quality: 0.86 });
    await fetch(`/save/${name}`, { method: 'POST', headers: { facts: JSON.stringify(facts) }, body: file });
  }
  document.title = 'done';
}
make().catch((error) => {
  document.title = `failed: ${error}`;
  throw error;
});
