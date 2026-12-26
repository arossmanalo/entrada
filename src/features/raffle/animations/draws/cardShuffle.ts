import { castOf } from '../room/cast';
import { at, beats, easeInOut, easeOut, lerp, overshoot, range, smooth, span } from '../room/motion';
import type { DrawBuilder } from '../room/room';

const FINALE = 2.4;
const CARD = { width: 1.62, height: 2.3 };
const TURN = 0.6;
const FAN = 8;
const LARGE = 1.25;

/** Cards show their names, turn over, change places faster and faster, then turn back one by one. */
export const cardShuffle: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const cast = castOf(draw, seconds < 14 ? 5 : 7);
  const count = cast.names.length;
  const scale = Math.min(1.12, 9.7 / (count * (CARD.width + 0.2)));
  const stepX = (CARD.width + 0.2) * scale;
  const slotX = (slot: number) => (slot - (count - 1) / 2) * stepX;
  const table = room.group();
  table.position.y = 0.92;

  const back = surfaces.face('', CARD.width, CARD.height, {
    finish: 'lacquer',
    keyline: 0.08,
    detail: 400,
    decorate: (pen) => surfaces.look.emblem(pen, CARD.width - 0.28, CARD.height - 0.28),
  });
  const cards = cast.names.map((name, index) => {
    const holder = room.group(table);
    const front = surfaces.face(name, CARD.width, CARD.height, {
      finish: 'ivory',
      margin: 0.17,
      keyline: 0.08,
      maxLines: 4,
      largest: 0.42,
      detail: index === cast.winner ? 620 : 380,
    });
    room.slab({ ...CARD, depth: 0.045, round: 0.02 }, { edge: surfaces.gold, front, back, parent: holder });
    return holder;
  });

  // At the end the rest of the pack opens out behind the winner's card like a hand of cards.
  const hand = range(FAN).map((index) => {
    const pivot = room.group(table);
    const card = room.slab({ ...CARD, depth: 0.02, round: 0.009 }, { edge: surfaces.gold, front: back, parent: pivot });
    card.position.y = CARD.height * 0.62;
    return { pivot, share: (index / (FAN - 1)) * 2 - 1 };
  });

  const end = seconds - FINALE;
  const shown = Math.min(1.5, seconds * 0.12);
  const start = shown + TURN + 0.15;
  // Turning back takes a beat a card, and the room watches the last two.
  const turning = Math.min(end * 0.42, (count - 1) * 1.5);
  const shuffleEnd = end - turning;
  const swaps = count < 2 ? 0 : Math.round((shuffleEnd - start) * 2.3);
  const ends = beats(swaps, Math.max(0, shuffleEnd - start), 0.42);
  const orders: { slots: number[]; a: number; b: number }[] = [];
  let slots = range(count);
  range(swaps).forEach(() => {
    const a = Math.floor(random() * count);
    const b = (a + 1 + Math.floor(random() * (count - 1))) % count;
    orders.push({ slots, a, b });
    slots = slots.map((slot) => (slot === a ? b : slot === b ? a : slot));
  });
  const settled = slots;
  const reveals = beats(count - 1, turning, 1.9);
  const revealAt = new Map(cast.leaving.map((card, order) => [card, shuffleEnd + at(reveals, order) - at(reveals, 0) * 0.8]));

  cast.names.forEach((_, index) => {
    room.cue(Math.max(0, index * 0.05), 'flip', { level: 0.6 });
    room.cue(shown + index * 0.04 + 0.15, 'flip', { level: 0.5, pitch: 0.8 });
  });
  orders.forEach(({ slots: places, a, b }, swap) => {
    const time = start + (swap === 0 ? 0 : at(ends, swap - 1));
    room.cue(time, 'flip', { pitch: 0.85 + 0.3 * random(), pan: (a + b) / Math.max(1, places.length - 1) - 1 });
  });
  for (const time of revealAt.values()) {
    room.cue(time + 0.1, 'flip', { level: 1.1 });
    room.cue(time + TURN, 'thud', { level: 0.35, pitch: 1.4 });
  }
  room.cue(end - 1.3, 'drumroll', { length: 1.4 });
  room.cue(end + 0.25, 'flip', { level: 1.2, pitch: 0.7 });
  room.cue(end + 0.65, 'win');

  return (time) => {
    const shuffling = time - start;
    const step = ends.findIndex((ending) => shuffling < ending);
    const order = shuffling < 0 ? orders[0] : step === -1 ? undefined : orders[step];
    const opens = step > 0 ? at(ends, step - 1) : 0;
    const share = shuffling < 0 || step === -1 ? 0 : easeInOut(span(shuffling, opens, at(ends, step)), 1.9);
    const alone = easeInOut(span(time, end, end + 1), 2.5);

    const open = overshoot(span(time, end + 0.8, end + 1.6), 0.7);
    hand.forEach(({ pivot, share: side }, index) => {
      pivot.visible = open > 0.001;
      // Both halves pass behind the winner, the outermost cards furthest back.
      pivot.position.set(0, 0.29 - CARD.height * 0.62 * LARGE, 4.2 - Math.abs(side) * 0.3 - index * 0.004);
      pivot.rotation.z = -side * 1.12 * open;
      pivot.scale.setScalar(LARGE * 0.98);
    });

    cards.forEach((card, index) => {
      const slot = at(order ? order.slots : settled, index);
      const enter = overshoot(span(time, -0.4 + index * 0.05, 0.4 + index * 0.05), 0.9);
      let x = slotX(slot);
      let z = 0;
      let lean = 0;
      if (order && (slot === order.a || slot === order.b)) {
        const other = slot === order.a ? order.b : order.a;
        x = lerp(x, slotX(other), share);
        const forward = slot === order.a ? 1 : -0.8;
        z = Math.sin(share * Math.PI) * forward * 1.15;
        lean = Math.sin(share * Math.PI * 2) * 0.14;
      }
      const down = easeInOut(span(time, shown + index * 0.04, shown + TURN + index * 0.04), 2);
      const turnsAt = index === cast.winner ? end : (revealAt.get(index) ?? Infinity);
      const up = easeInOut(span(time, turnsAt, turnsAt + (index === cast.winner ? 0.95 : TURN)), 2);
      card.rotation.set(0, Math.PI * (down + up), lean);
      card.scale.setScalar(scale);
      const y = lerp(-5, Math.sin(time * 1.3 + slot) * 0.03, enter);
      card.position.set(x, y, z + Math.sin(up * Math.PI) * 0.9);
      if (index === cast.winner) {
        // Until it's the only one left, nothing here may set it apart from the others.
        card.position.set(lerp(x, 0, alone), lerp(y, 0.29, alone) + Math.sin(alone * Math.PI) * 0.15, lerp(z, 4.3, alone));
        card.scale.setScalar(lerp(scale, LARGE, alone));
        // While the others turn over, the one left trembles a little.
        const wait = smooth(span(time, end - 1.6, end)) * (1 - alone);
        card.rotation.z += Math.sin(time * 26) * 0.012 * wait;
        return;
      }
      // Once it isn't them, the card bows out of the light.
      const leave = easeOut(span(time, turnsAt + TURN + 0.25, turnsAt + TURN + 1), 2);
      card.position.y -= leave * 0.35;
      card.position.z -= leave * 1.4 + alone * 1.5;
      card.position.y -= easeInOut(alone, 2) * 7;
    });
  };
};
