import { BackSide, CylinderGeometry, LatheGeometry, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { easeInOut, easeOut, lerp, range, smooth, span, stepper } from '../room/motion';
import type { DrawBuilder } from '../room/room';

const GLOBE = 1.62;
const HEIGHT = 2.06;
const BALL = 0.27;
const BALLS = 26;
const STEP = 1 / 120;
const FINALE = 3.4;
const NECK = 0.34;

/** Numbered balls dance on a jet of air in a glass globe, and one is blown out of the top. */
export const lottoBalls: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  room.floor();

  const globe = room.add(new SphereGeometry(GLOBE, 72, 54), surfaces.glass);
  globe.position.y = HEIGHT;
  globe.castShadow = false;
  globe.renderOrder = 3;
  const inner = surfaces.glass.clone();
  inner.side = BackSide;
  inner.envMapIntensity = 0.25;
  const far = room.add(new SphereGeometry(GLOBE * 0.985, 72, 54), inner);
  far.position.y = HEIGHT;
  far.castShadow = false;
  const collar = room.add(new TorusGeometry(NECK + 0.05, 0.06, 20, 60), surfaces.gold);
  collar.position.y = HEIGHT + Math.sqrt(GLOBE ** 2 - NECK ** 2);
  collar.rotation.x = Math.PI / 2;
  const stand = [
    [1.5, 0],
    [1.5, 0.1],
    [1.32, 0.2],
    [0.74, 0.3],
    [0.62, 0.42],
    [0.72, 0.56],
    [1.02, 0.78],
    [1.06, 0.84],
    [0.98, 0.86],
  ].map(([across, up]) => new Vector2(across, up));
  room.add(new LatheGeometry(stand, 96), surfaces.gold);
  const band = room.add(new CylinderGeometry(1.51, 1.51, 0.05, 96, 1, true), surfaces.lacquer);
  band.position.y = 0.055;

  const winning = Math.floor(random() * BALLS);
  const paint = (index: number) => {
    const wins = index === winning;
    const number = String(index + 1);
    return surfaces.face('', 4, 2, {
      finish: index % 3 === 0 ? 'gold' : index % 3 === 1 ? 'ivory' : 'lacquer',
      detail: wins ? 500 : 90,
      decorate: (pen, ink) => {
        // The sheet wraps the whole ball: a number on two sides, or the name on the winner's front.
        for (const side of [-1, 1]) {
          pen.save();
          pen.translate(side, 0);
          pen.fillStyle = ink;
          pen.lineWidth = 0.035;
          pen.strokeStyle = ink;
          pen.beginPath();
          pen.ellipse(0, 0, 0.5, 0.5, 0, 0, Math.PI * 2);
          if (wins && side === -1) surfaces.write(pen, draw.winner, 1.12, 0.92, { maxLines: 3 });
          else {
            pen.stroke();
            surfaces.write(pen, number, 0.7, 0.66, { maxLines: 1 });
          }
          pen.restore();
        }
      },
    });
  };
  const sphere = new SphereGeometry(BALL, 48, 36);
  const balls = range(BALLS).map((index) => {
    const body = room.add(index === winning ? new SphereGeometry(BALL, 96, 72) : sphere, paint(index));
    body.renderOrder = 1;
    const around = index * 2.4;
    return {
      body,
      at: new Vector3(Math.cos(around) * (0.2 + (index % 5) * 0.22), -1.1 + index * 0.05, Math.sin(around) * (0.2 + (index % 5) * 0.2)),
      speed: new Vector3(),
      axis: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(),
    };
  });

  const end = seconds - FINALE;
  // Gusts come and go; between them the balls drop and the room thinks it is over.
  const gusts = Math.max(1, Math.round((end - 0.4) / 4.5));
  const each = (end - 0.4) / gusts;
  const airAt = (time: number) => {
    const within = time - 0.4 - Math.floor((time - 0.4) / each) * each;
    if (time < 0.4 || time > end) return 0;
    return smooth(within / 0.5) * smooth((each - within) / 0.7);
  };
  const apart = new Vector3();
  const mix = stepper(STEP, (time) => {
    const air = airAt(time);
    for (const ball of balls) {
      const isOut = ball.body === balls[winning]?.body && time > end;
      if (isOut) continue;
      ball.speed.y -= 9.5 * STEP;
      const centre = Math.hypot(ball.at.x, ball.at.z);
      const jet = Math.exp(-((centre / 0.7) ** 2));
      ball.speed.y += air * jet * 44 * STEP * (0.5 + random());
      ball.speed.x += (air * (random() - 0.5) * 34 - (air * ball.at.x * (ball.at.y < -0.6 ? 7 : -1.5))) * STEP;
      ball.speed.z += (air * (random() - 0.5) * 34 - (air * ball.at.z * (ball.at.y < -0.6 ? 7 : -1.5))) * STEP;
      ball.speed.multiplyScalar(0.9985);
      ball.at.addScaledVector(ball.speed, STEP);
      const reach = GLOBE - BALL - 0.04;
      const out = ball.at.length();
      if (out > reach) {
        const outward = ball.speed.dot(ball.at) / out;
        ball.at.multiplyScalar(reach / out);
        if (outward > 0) ball.speed.addScaledVector(ball.at, (-1.5 * outward) / reach);
      }
    }
    for (let a = 0; a < balls.length; a += 1) {
      for (let b = a + 1; b < balls.length; b += 1) {
        const one = balls[a];
        const two = balls[b];
        if (!one || !two || (time > end && (a === winning || b === winning))) continue;
        apart.subVectors(two.at, one.at);
        const distance = apart.length();
        if (distance >= BALL * 2 || distance === 0) continue;
        apart.divideScalar(distance);
        const overlap = (BALL * 2 - distance) / 2;
        one.at.addScaledVector(apart, -overlap);
        two.at.addScaledVector(apart, overlap);
        const closing = one.speed.dot(apart) - two.speed.dot(apart);
        if (closing <= 0) continue;
        one.speed.addScaledVector(apart, -closing * 0.88);
        two.speed.addScaledVector(apart, closing * 0.88);
      }
    }
  });
  const spun = new Vector3();
  let left: Vector3 | null = null;

  range(gusts).forEach((gust) => {
    const from = 0.4 + gust * each;
    room.cue(from, 'air', { length: each });
    // The balls knock about by chance, so their patter does too.
    range(Math.round((each - 0.7) * 13)).forEach(() => {
      room.cue(from + 0.4 + random() * (each - 0.7), 'knock', { level: 0.16 + 0.3 * random(), pitch: 1.7 + random(), pan: random() - 0.5 });
    });
  });
  room.cue(end - 0.8, 'riser', { length: 0.9, level: 0.7 });
  room.cue(end + 0.35, 'pop', { level: 1.2 });
  room.cue(end + 0.6, 'whoosh', { length: 1 });
  room.cue(end + 2.1, 'win');

  return (time) => {
    mix(time);
    balls.forEach((ball, index) => {
      if (index === winning && time > end) return;
      ball.body.position.set(ball.at.x, ball.at.y + HEIGHT, ball.at.z);
      spun.copy(ball.at).multiplyScalar(2.6);
      ball.body.rotation.set(spun.z + index, spun.x, -spun.x);
    });
    const winner = balls[winning];
    if (!winner) return;
    if (time <= end) {
      left = null;
      winner.body.scale.setScalar(1);
    } else {
      left ??= winner.at.clone();
      const top = HEIGHT + GLOBE;
      const rise = easeInOut(span(time, end, end + 0.75), 2);
      const fly = easeInOut(span(time, end + 0.6, end + 1.7), 2.2);
      const x = lerp(left.x, 0, Math.min(1, rise * 1.4));
      const y = lerp(HEIGHT + left.y, top + 0.35, rise);
      const z = lerp(left.z, 0, Math.min(1, rise * 1.4));
      winner.body.position.set(x, lerp(y, 1.6, fly) + Math.sin(fly * Math.PI) * 0.35, lerp(z, 4.3, fly));
      winner.body.scale.setScalar(lerp(1, 3.75, fly));
      // It lands showing its number, then rolls round to the name.
      const roll = easeInOut(span(time, end + 1.75, end + 2.45), 2.4);
      const spin = 1 - easeOut(span(time, end, end + 1.7), 2);
      winner.body.rotation.set(spin * 9, Math.PI * (1 - roll), spin * 3);
    }
    const closer = easeInOut(span(time, end + 0.4, end + 1.6), 2);
    room.camera.position.set(0, lerp(1.7, 1.35, closer), lerp(9.1, 9.6, closer));
    room.camera.lookAt(0, lerp(1.35, 0.82, closer), 0);
  };
};
