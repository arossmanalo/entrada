import { InstancedMesh, Matrix4, PlaneGeometry, Quaternion, Euler, Vector3, DoubleSide, type Object3D } from 'three';
import { easeIn, range, span } from './motion';
import type { Room } from './room';

export interface Flake {
  /** When it comes loose. */
  time: number;
  from: { x: number; y: number; z: number };
  push: { x: number; y: number; z: number };
}

const GRAVITY = 5;
const LIFE = 1.6;

/** A handful of gold leaf: each flake comes loose at its own time, flutters down and is gone. */
export function scatterFlakes(room: Room, { count, size, parent }: { count: number; size: number; parent?: Object3D }) {
  const leaf = room.surfaces.gold.clone();
  leaf.side = DoubleSide;
  const flakes = new InstancedMesh(new PlaneGeometry(size, size * 0.7), leaf, count);
  flakes.frustumCulled = false;
  (parent ?? room.scene).add(flakes);
  const matrix = new Matrix4();
  const place = new Vector3();
  const turn = new Quaternion();
  const lean = new Euler();
  const scale = new Vector3();
  return {
    move: (time: number, all: readonly (Flake | null)[]) => {
      range(count).forEach((index) => {
        const flake = all[index];
        const age = flake ? time - flake.time : -1;
        if (!flake || age < 0 || age > LIFE) {
          flakes.setMatrixAt(index, matrix.makeScale(0, 0, 0));
          return;
        }
        const flutter = Math.sin(age * 9 + index) * 0.08;
        place.set(
          flake.from.x + flake.push.x * age + flutter,
          flake.from.y + flake.push.y * age - (GRAVITY / 2) * age * age,
          flake.from.z + flake.push.z * age,
        );
        turn.setFromEuler(lean.set(age * (5 + (index % 5)), age * (3 + (index % 7)), index));
        scale.setScalar((0.5 + (index % 4) * 0.35) * (1 - easeIn(span(age, LIFE * 0.6, LIFE), 2)));
        flakes.setMatrixAt(index, matrix.compose(place, turn, scale));
      });
      flakes.instanceMatrix.needsUpdate = true;
    },
  };
}
