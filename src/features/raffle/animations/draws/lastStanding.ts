import { castOf, exitTimes } from '../room/cast';
import { at, easeIn, easeInOut, easeOut, lerp, overshoot, range, span } from '../room/motion';
import type { DrawBuilder } from '../room/room';

const FINALE = 2.2;
const TIERS = 3;
const RISE = 1.12;
const TABLET = { height: 0.98, depth: 0.16 };
const FALL = 0.55;
/** Where the winner's step ends up, and how tall the winner stands on it. */
const PODIUM = { top: 0.8, z: 2, stands: 2.2 };

/** Names stand in tiers on the stage and topple, until only the winner is upright. */
export const lastStanding: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const cast = castOf(draw, seconds < 14 ? 15 : seconds < 28 ? 18 : 21);
  const count = cast.names.length;
  const tiers = Math.min(TIERS, Math.ceil(count / 4));
  const perTier = Math.ceil(count / tiers);
  const across = Math.min(2.6, 9.6 / perTier);
  const width = across - 0.14;
  room.floor();

  const deep = 0.9;
  const steps = range(tiers).flatMap((tier) => {
    if (tier === 0) return [];
    const step = room.slab(
      { width: perTier * across + 0.5, height: tier * RISE, depth: deep, round: 0.04 },
      { edge: surfaces.gold, front: surfaces.lacquer },
    );
    step.position.set(0, (tier * RISE) / 2, -tier * deep);
    return [{ step, y: step.position.y }];
  });
  const podium = room.group();
  const stand = (wide: number, height: number, z: number) => {
    const step = room.slab(
      { width: wide, height, depth: deep, round: 0.04 },
      { edge: surfaces.gold, front: surfaces.lacquer, parent: podium },
    );
    step.position.set(0, height / 2, z);
  };
  const broad = Math.min(5.4, (width * PODIUM.stands) / TABLET.height + 0.7);
  stand(broad, PODIUM.top, PODIUM.z);
  stand(broad + 2, PODIUM.top * 0.5, PODIUM.z + deep * 0.6);

  const end = seconds - FINALE;
  const exits = new Map(exitTimes(cast.leaving, 1.2, end - 0.3).map((exit) => [exit.index, exit.time]));
  const tablets = cast.names.map((name, index) => {
    const tier = tiers - 1 - Math.floor(index / perTier);
    const inTier = Math.min(perTier, count - (tiers - 1 - tier) * perTier);
    const foot = room.group();
    const home = {
      x: ((index % perTier) - (inTier - 1) / 2) * across,
      y: tier * RISE + 0.01,
      z: -tier * deep + 0.12,
    };
    const lettering = { margin: 0.13, maxLines: 3, detail: index === cast.winner ? 620 : 440 };
    const face = surfaces.face(name, width, TABLET.height, { ...lettering, finish: 'ivory' });
    // Its back is only seen when the winner turns round, all in gold.
    const back =
      index === cast.winner
        ? surfaces.face(name, width, TABLET.height, { ...lettering, finish: 'gold', keyline: 0.045 })
        : surfaces.lacquer;
    const tablet = room.slab(
      { width, height: TABLET.height, depth: TABLET.depth, round: 0.06 },
      { edge: surfaces.gold, front: face, back, parent: foot },
    );
    tablet.position.set(0, TABLET.height / 2, -TABLET.depth / 2);
    return { foot, home, sway: random() * 6 };
  });

  for (const [index, goes] of exits) {
    const { x } = at(tablets, index).home;
    room.cue(goes, 'whoosh', { length: FALL, level: 0.22, pan: x / 5 });
    room.cue(goes + FALL * 0.9, 'thud', { level: 0.6, pitch: 0.9 + random() * 0.4, pan: x / 5 });
  }
  room.cue(end - 1.4, 'drumroll', { length: 1.5 });
  room.cue(end + 0.1, 'whoosh', { length: 1 });
  room.cue(end + 1.05, 'win');

  return (time) => {
    const alone = easeInOut(span(time, end, end + 1.15), 2.4);
    for (const { step, y } of steps) {
      step.position.y = y - alone * (tiers + 1) * RISE;
      step.visible = alone < 1;
    }
    podium.position.y = lerp(-1.2, 0, easeOut(span(time, end + 0.1, end + 1)));
    podium.visible = time > end;
    tablets.forEach(({ foot, home, sway }, index) => {
      const enter = overshoot(span(time, -0.4 + index * 0.02, 0.35 + index * 0.02), 1);
      const goes = exits.get(index) ?? Infinity;
      foot.position.set(home.x, home.y, home.z);
      foot.scale.set(1, Math.max(0.001, enter), 1);
      // It rocks first, so the eye gets there before it goes.
      const rocking = span(time, goes - 0.7, goes) * Number(time < goes);
      foot.rotation.z = Math.sin(time * 22 + sway) * 0.05 * rocking;
      const fall = span(time, goes, goes + FALL);
      const since = time - goes - FALL;
      const bounce = since > 0 ? 0.16 * Math.abs(Math.sin(since * 11)) * Math.exp(-since * 6) : 0;
      foot.rotation.x = (Math.PI / 2) * easeIn(fall, 2.4) - bounce;
      // Fallen ones tip off the edge, so the tier in front stays clear to read.
      const slide = easeIn(span(time, goes + FALL * 0.8, goes + FALL * 0.8 + 0.7), 2);
      foot.position.z += slide * 1.2;
      foot.position.y -= slide * 7;
      foot.visible = slide < 1;
      if (index !== cast.winner) return;
      const scale = PODIUM.stands / TABLET.height;
      foot.position.set(
        lerp(home.x, 0, alone),
        lerp(home.y, PODIUM.top, alone) + Math.sin(alone * Math.PI) * 0.7,
        lerp(home.z, PODIUM.z, alone),
      );
      foot.rotation.y = Math.PI * 3 * easeInOut(span(time, end + 0.1, end + 1.45), 1.9);
      foot.scale.multiplyScalar(lerp(1, Math.min(scale, 4.9 / width), alone));
    });
    const winner = at(tablets, cast.winner);
    const drift = easeInOut(span(time, end * 0.5, end), 2) * (1 - alone);
    room.camera.position.set(winner.home.x * 0.12 * drift, 1.35 + 0.35 * drift, lerp(9.6, 8.8, drift));
    room.camera.lookAt(winner.home.x * 0.12 * drift, 0.82 + 0.35 * drift, 0);
  };
};
