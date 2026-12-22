import { castOf, exitTimes } from '../room/cast';
import { at, easeIn, easeInOut, lerp, overshoot, range, span } from '../room/motion';
import type { DrawBuilder } from '../room/room';

const FINALE = 2.2;
const TIERS = 3;
const RISE = 1.12;
const TABLET = { height: 0.98, depth: 0.16 };
const FALL = 0.55;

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
  range(tiers).forEach((tier) => {
    if (tier === 0) return;
    const step = room.slab(
      { width: perTier * across + 0.5, height: tier * RISE, depth: deep, round: 0.04 },
      { edge: surfaces.gold, front: surfaces.lacquer },
    );
    step.position.set(0, (tier * RISE) / 2, -tier * deep);
  });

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
    const face = surfaces.face(name, width, TABLET.height, {
      finish: 'ivory',
      margin: 0.13,
      maxLines: 3,
      detail: 440,
    });
    const tablet = room.slab(
      { width, height: TABLET.height, depth: TABLET.depth, round: 0.06 },
      { edge: surfaces.gold, front: face, back: surfaces.lacquer, parent: foot },
    );
    tablet.position.set(0, TABLET.height / 2, -TABLET.depth / 2);
    return { foot, home, sway: random() * 6 };
  });

  return (time) => {
    const alone = easeInOut(span(time, end, end + 1.05), 2.6);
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
      foot.position.set(lerp(home.x, 0, alone), lerp(home.y, 0.12, alone), lerp(home.z, 3.1, alone));
      foot.position.y += Math.sin(alone * Math.PI) * 0.5;
      foot.scale.multiplyScalar(lerp(1, Math.min(2.35, 5.6 / width), alone));
    });
    const winner = at(tablets, cast.winner);
    const drift = easeInOut(span(time, end * 0.5, end), 2) * (1 - alone);
    room.camera.position.set(winner.home.x * 0.12 * drift, 1.35 + 0.35 * drift, lerp(9.6, 8.8, drift));
    room.camera.lookAt(winner.home.x * 0.12 * drift, 0.82 + 0.35 * drift, 0);
  };
};
