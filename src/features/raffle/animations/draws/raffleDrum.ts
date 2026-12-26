import {
  BoxGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { easeInOut, easeOut, lerp, overshoot, range, smooth, span, stepper } from '../room/motion';
import type { DrawBuilder } from '../room/room';

const DRUM = 1.36;
const LONG = 4.4;
const HEIGHT = 1.92;
const TICKETS = 120;
const FINALE = 3;
const STEP = 1 / 90;

/** A ticket with a bite out of each end, its picture stretched over the whole of it. */
function ticketGeometry(width: number, height: number): ExtrudeGeometry {
  const bite = height * 0.14;
  const x = width / 2;
  const y = height / 2;
  const shape = new Shape();
  shape.moveTo(-x, -y);
  shape.lineTo(x, -y);
  shape.lineTo(x, -bite);
  shape.absarc(x, 0, bite, -Math.PI / 2, Math.PI / 2, true);
  shape.lineTo(x, y);
  shape.lineTo(-x, y);
  shape.lineTo(-x, bite);
  shape.absarc(-x, 0, bite, Math.PI / 2, -Math.PI / 2, true);
  shape.closePath();
  const ticket = new ExtrudeGeometry(shape, { depth: 0.03, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
  const position = ticket.getAttribute('position');
  const uv = range(position.count).flatMap((index) => [
    position.getX(index) / width + 0.5,
    position.getY(index) / height + 0.5,
  ]);
  ticket.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return ticket;
}

/** Tickets tumble in a gold cage as it turns one way and the other, and one flies out. */
export const raffleDrum: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  room.floor();

  const cage = room.group();
  cage.position.y = HEIGHT;
  const ring = new TorusGeometry(DRUM, 0.055, 18, 90);
  for (const share of [-0.5, -0.17, 0.17, 0.5]) {
    const hoop = room.add(ring, surfaces.gold, cage);
    hoop.position.x = share * LONG;
    hoop.rotation.y = Math.PI / 2;
  }
  const bar = new CylinderGeometry(0.022, 0.022, LONG, 12);
  range(18).forEach((index) => {
    const around = (index / 18) * Math.PI * 2;
    const rod = room.add(bar, surfaces.gold, cage);
    rod.position.set(0, Math.cos(around) * DRUM, Math.sin(around) * DRUM);
    rod.rotation.z = Math.PI / 2;
  });
  const spoke = new CylinderGeometry(0.028, 0.028, DRUM * 2, 12);
  for (const side of [-0.5, 0.5]) {
    range(4).forEach((index) => {
      const rod = room.add(spoke, surfaces.gold, cage);
      rod.position.x = side * LONG;
      rod.rotation.x = (index / 4) * Math.PI;
    });
    const cap = room.add(new CylinderGeometry(0.2, 0.2, 0.22, 40), surfaces.gold, cage);
    cap.position.x = side * LONG;
    cap.rotation.z = Math.PI / 2;
  }
  const handle = room.group(cage);
  handle.position.x = LONG / 2 + 0.36;
  const axle = room.add(new CylinderGeometry(0.06, 0.06, 0.62, 20), surfaces.gold, handle);
  axle.rotation.z = Math.PI / 2;
  axle.position.x = -0.1;
  room.add(new CylinderGeometry(0.045, 0.045, 0.8, 20), surfaces.gold, handle).position.set(0.2, 0.36, 0);
  const grip = room.add(new CylinderGeometry(0.1, 0.1, 0.46, 24), surfaces.ivory, handle);
  grip.rotation.z = Math.PI / 2;
  grip.position.set(0.44, 0.74, 0);
  // Legs either side, standing on the stage.
  for (const side of [-1, 1]) {
    for (const lean of [-1, 1]) {
      const leg = room.add(new CylinderGeometry(0.06, 0.075, 2.08, 20), surfaces.gold);
      leg.position.set(side * (LONG / 2 + 0.2), HEIGHT / 2, lean * 0.42);
      leg.rotation.x = -lean * 0.42;
    }
    const boss = room.add(new SphereGeometry(0.16, 32, 24), surfaces.gold);
    boss.position.set(side * (LONG / 2 + 0.2), HEIGHT, 0);
    const base = room.slab({ width: 0.26, height: 0.12, depth: 2.1, round: 0.05 }, { edge: surfaces.gold, front: surfaces.gold });
    base.position.set(side * (LONG / 2 + 0.2), 0.06, 0);
  }

  const paper = new BoxGeometry(0.66, 0.31, 0.014);
  const pile = new InstancedMesh(paper, surfaces.ivory, TICKETS);
  const gilt = new InstancedMesh(paper, surfaces.brushed, TICKETS);
  for (const batch of [pile, gilt]) {
    batch.castShadow = true;
    batch.receiveShadow = true;
    batch.frustumCulled = false;
    room.scene.add(batch);
  }
  const loose = range(TICKETS).map((index) => ({
    x: (random() - 0.5) * (LONG - 0.6),
    y: -0.3 - random() * 0.8,
    z: (random() - 0.5) * 0.9,
    vx: 0,
    vy: 0,
    vz: 0,
    // Tickets lie on one another, so each has its own depth in the pile.
    reach: DRUM - 0.12 - 0.8 * random() ** 1.6,
    turn: new Euler(random() * 6, random() * 6, random() * 6),
    spin: [random() - 0.5, random() - 0.5, random() - 0.5] as const,
    gilt: index % 9 === 0,
  }));

  const end = seconds - FINALE;
  const swings = Math.max(1, Math.round(end / 6));
  const each = end / swings;
  /** Turns one way, slows, then goes back the other way for the longer draws. */
  const speedAt = (time: number) => {
    if (time >= end) return 0;
    const swing = Math.floor(time / each);
    const within = time - swing * each;
    return (swing % 2 === 0 ? 1 : -1) * 4.4 * smooth(within / 0.9) * smooth((each - within) / 1.3);
  };
  let turned = 0;
  const tumble = stepper(STEP, (time) => {
    const speed = speedAt(time);
    turned += speed * STEP;
    for (const ticket of loose) {
      ticket.vy -= 9 * STEP;
      ticket.vy *= 0.995;
      ticket.vz *= 0.995;
      ticket.x += ticket.vx * STEP;
      ticket.y += ticket.vy * STEP;
      ticket.z += ticket.vz * STEP;
      if (Math.abs(ticket.x) > LONG / 2 - 0.35) ticket.vx = -Math.sign(ticket.x) * Math.abs(ticket.vx);
      const out = Math.hypot(ticket.y, ticket.z);
      const quick = Math.min(1, Math.hypot(ticket.vy, ticket.vz) / 3 + Math.abs(speed) / 9);
      ticket.turn.x += ticket.spin[0] * quick * 16 * STEP;
      ticket.turn.y += ticket.spin[1] * quick * 16 * STEP;
      ticket.turn.z += ticket.spin[2] * quick * 16 * STEP;
      if (out <= ticket.reach) continue;
      const ny = ticket.y / out;
      const nz = ticket.z / out;
      ticket.y = ny * ticket.reach;
      ticket.z = nz * ticket.reach;
      const outward = ticket.vy * ny + ticket.vz * nz;
      if (outward > 0) {
        ticket.vy -= 1.15 * outward * ny;
        ticket.vz -= 1.15 * outward * nz;
      }
      // The cage drags what lies against it round and up, until it falls away.
      ticket.vy += (-nz * speed * ticket.reach - ticket.vy) * 0.09;
      ticket.vz += (ny * speed * ticket.reach - ticket.vz) * 0.09;
      ticket.vx += (random() - 0.5) * 0.25 * Math.abs(speed) * 0.3;
      ticket.vx *= 0.98;
    }
  });

  // One golden ticket among all the paper ones.
  const size = { width: 4.6, height: 2.1 };
  const face = surfaces.face('', size.width, size.height, {
    finish: 'gold',
    detail: 340,
    decorate: (pen) => {
      // A stub at each end, along a line of perforations.
      pen.lineWidth = 0.028;
      pen.setLineDash([0.07, 0.07]);
      for (const side of [-1, 1]) {
        pen.beginPath();
        pen.moveTo(side * (size.width / 2 - 0.52), -size.height / 2 + 0.1);
        pen.lineTo(side * (size.width / 2 - 0.52), size.height / 2 - 0.1);
        pen.stroke();
      }
      pen.setLineDash([]);
      surfaces.write(pen, draw.winner, size.width - 1.36, size.height - 0.8);
    },
  });
  const winner = room.add(ticketGeometry(size.width, size.height), [face, surfaces.brushed]);
  const matrix = new Matrix4();
  const place = new Vector3();
  const facing = new Quaternion();
  const whole = new Vector3(1, 1, 1);
  const gone = new Vector3(0, 0, 0);

  range(swings).forEach((swing) => {
    room.cue(swing * each, 'rumble', { length: each, level: 0.8 });
    room.cue(swing * each + 0.25, 'rustle', { length: each - 0.6 });
  });
  room.cue(end - 1.1, 'drumroll', { length: 1.2 });
  room.cue(end + 0.15, 'whoosh', { length: 1.2, pitch: 1.3 });
  room.cue(end + 1.25, 'win');

  return (time) => {
    tumble(time);
    const shake = time > end - 0.6 && time < end + 0.3 ? Math.sin(time * 46) * 0.03 * span(time, end - 0.6, end) : 0;
    cage.rotation.x = turned;
    cage.rotation.z = shake;
    loose.forEach((ticket, index) => {
      place.set(ticket.x, HEIGHT + ticket.y, ticket.z);
      facing.setFromEuler(ticket.turn);
      pile.setMatrixAt(index, matrix.compose(place, facing, ticket.gilt ? gone : whole));
      gilt.setMatrixAt(index, matrix.compose(place, facing, ticket.gilt ? whole : gone));
    });
    pile.instanceMatrix.needsUpdate = true;
    gilt.instanceMatrix.needsUpdate = true;

    const flight = span(time, end + 0.15, end + 1.55);
    winner.visible = flight > 0;
    const out = easeOut(flight, 2.6);
    winner.position.set(
      0.5 * Math.sin(flight * Math.PI),
      lerp(HEIGHT - 0.7, 1.86, out) + 1.25 * Math.sin(flight * Math.PI) * (1 - flight * 0.4),
      lerp(0.6, 4.2, out),
    );
    winner.scale.setScalar(lerp(0.12, 0.82, overshoot(flight, 0.6)));
    winner.rotation.set((1 - out) * 7.5, (1 - out) * -5, (1 - out) * 1.2);
    const closer = easeInOut(span(time, end - 1, end + 1.2), 2.2);
    room.dim(lerp(1, 0.92, closer));
    room.camera.position.set(0, 1.55, lerp(8.1, 8.9, closer));
    room.camera.lookAt(0, 1.25, 0);
  };
};
