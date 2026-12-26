import { CylinderGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { castOf } from '../room/cast';
import { at, beats, easeInOut, lerp, overshoot, range, shuffled, smooth, span } from '../room/motion';
import { resultHeight, type DrawBuilder } from '../room/room';

const STATIONS = 8;
const BARS = 79;
const WIDE = 9;
const FINALE = 2.4;
const TRAVEL = 0.7;
const LOW = 0.05;
const SIGN = { width: 4.7, height: 1.62, depth: 0.1, round: 0.035 };
const FORWARD = 2.8;
/** Each station's note, as a multiple of the first. */
const STATION_NOTES = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2];

/** A needle tunes along a row of gold bars; names it leaves fall silent, until one resonates. */
export const frequencyLock: DrawBuilder = (room, draw) => {
  const { surfaces } = room;
  const { random, seconds } = draw;
  const cast = castOf(draw, STATIONS);
  const count = cast.names.length;
  room.floor();
  const apart = WIDE / count;
  const stationX = (index: number) => (index - (count - 1) / 2) * apart;

  const bars = new InstancedMesh(new RoundedBoxGeometry(0.074, 1, 0.22, 3, 0.03), surfaces.gold, BARS);
  bars.castShadow = true;
  bars.receiveShadow = true;
  bars.frustumCulled = false;
  room.scene.add(bars);
  const plinth = room.slab({ width: WIDE + 0.5, height: 0.12, depth: 0.9, round: 0.04 }, { edge: surfaces.gold, front: surfaces.lacquer });
  plinth.position.y = 0.06;

  const size = { width: Math.min(2.4, apart - 0.12), height: 0.62, depth: 0.08, round: 0.035 };
  const plates = cast.names.map((name, index) =>
    room.slab(size, {
      edge: surfaces.gold,
      front: surfaces.face(name, size.width, size.height, { finish: 'ivory', margin: 0.075, detail: index === cast.winner ? 900 : 500 }),
    }),
  );
  // The winner's plate turns over into a black one, wide enough to fill the stage.
  const sign = room.slab(SIGN, {
    edge: surfaces.gold,
    front: surfaces.face(draw.winner, SIGN.width, SIGN.height, {
      finish: 'lacquer',
      margin: 0.24,
      keyline: 0.08,
      detail: 400,
    }),
  });
  const needle = room.group();
  const blade = room.slab({ width: 0.05, height: 3.7, depth: 0.05, round: 0.02 }, { edge: surfaces.ivory, front: surfaces.ivory, parent: needle });
  blade.position.y = 1.85;
  const weight = room.add(new CylinderGeometry(0.2, 0.2, 0.16, 48), surfaces.gold, needle);
  weight.rotation.x = Math.PI / 2;
  weight.position.y = 0.06;
  needle.position.z = 0.16;

  // It tunes to every station at least once; each one it leaves goes quiet.
  const end = seconds - FINALE;
  const extra = Math.max(0, Math.round((end - 1) / 1.7) - count);
  const tour = shuffled(cast.leaving, random);
  const passing = range(extra).map((index) => tour[index % Math.max(1, tour.length)] ?? cast.winner);
  const visits = [...passing, ...tour, cast.winner];
  const hops = visits.length;
  const ends = beats(hops, end - 0.5, 2.3);
  const arrive = (hop: number) => 0.5 + (hop === 0 ? 0 : at(ends, hop - 1)) + Math.min(TRAVEL, (at(ends, hop) - (hop === 0 ? 0 : at(ends, hop - 1))) * 0.55);
  const depart = (hop: number) => 0.5 + at(ends, hop);
  const quietAt = cast.names.map((_, station) => (station === cast.winner ? Infinity : depart(visits.lastIndexOf(station))));
  const matrix = new Matrix4();
  const place = new Vector3();
  const upright = new Quaternion();
  const stretch = new Vector3();

  visits.forEach((station, hop) => {
    const opens = hop === 0 ? 0.3 : depart(hop - 1);
    room.cue(opens, 'static', { length: Math.max(0.1, arrive(hop) - opens) });
    room.cue(arrive(hop), 'tune', { pitch: at(STATION_NOTES, station % STATION_NOTES.length), pan: stationX(station) / 5 });
  });
  room.cue(end - 1, 'riser', { length: 1.1, level: 0.7 });
  room.cue(end + 0.5, 'win');

  return (time) => {
    const found = visits.findIndex((_, hop) => time < depart(hop));
    const hop = found === -1 ? hops - 1 : found;
    const from = hop === 0 ? -WIDE / 2 - 0.4 : stationX(at(visits, hop - 1));
    const to = stationX(at(visits, hop));
    const opens = hop === 0 ? 0.3 : depart(hop - 1);
    const move = easeInOut(span(time, opens, arrive(hop)), 2.4);
    // It hunts back and forth a little before it settles on a station.
    const hunt = Math.sin((time - arrive(hop)) * 9) * 0.1 * Math.exp(-Math.max(0, time - arrive(hop)) * 3) * Number(time > arrive(hop));
    const x = lerp(from, to, move) + hunt;
    const tuned = smooth(span(time, arrive(hop) - 0.15, arrive(hop) + 0.25));
    const alone = easeInOut(span(time, end + 0.1, end + 1.15), 2.5);
    const swell = smooth(span(time, end - 1, end + 0.3));
    const chime = overshoot(span(time, end + 0.45, end + 1.35), 0.8);
    needle.position.x = x;
    needle.position.y = -alone * 5;
    needle.visible = alone < 1;
    needle.rotation.z = (to - from) * -0.035 * Math.sin(move * Math.PI);

    const loud = cast.names.map((_, station) => 1 - easeInOut(span(time, at(quietAt, station), at(quietAt, station) + 0.55), 2));
    const heightAt = (across: number) => {
      const near = Math.exp(-(((across - x) / 0.62) ** 2));
      const peaks = loud.reduce((sum, level, station) => {
        const off = (across - stationX(station)) / (0.42 * Math.min(1.5, apart));
        const winning = station === cast.winner ? 1 + swell * 0.2 : 1 - swell * 0.4;
        return sum + level * winning * Math.exp(-off * off);
      }, 0);
      const hum = 0.55 + 0.3 * Math.sin(across * 5.1 + time * 7) + 0.25 * Math.sin(across * 8.7 - time * 11);
      return LOW + peaks * (0.62 + 0.34 * hum) + near * (0.5 + 0.75 * tuned * peaks) * (0.75 + 0.35 * hum);
    };
    range(BARS).forEach((index) => {
      const across = (index / (BARS - 1) - 0.5) * WIDE;
      const rise = smooth(span(time, -0.3 + Math.abs(across) * 0.05, 0.6 + Math.abs(across) * 0.05));
      // At the end the whole row strikes up behind the name, tallest in the middle.
      const beat = 0.5 + 0.32 * Math.sin(across * 3.1 + time * 5.3) + 0.18 * Math.sin(across * 7.3 - time * 8.1);
      const chorus = (1.15 + 1.75 * Math.cos((across / WIDE) * Math.PI * 0.8)) * (0.72 + 0.42 * beat);
      const height = Math.max(0.02, lerp(heightAt(across) * rise, chorus, chime));
      bars.setMatrixAt(index, matrix.compose(place.set(across, 0.12 + height / 2, 0), upright, stretch.set(1, height, 1)));
    });
    bars.instanceMatrix.needsUpdate = true;

    plates.forEach((plate, station) => {
      const level = at(loud, station);
      const enter = overshoot(span(time, 0.1 + station * 0.05, 0.7 + station * 0.05), 1);
      const target = 0.12 + Math.max(heightAt(stationX(station)), 0.75 * level) + 0.46;
      const here = Math.exp(-(((stationX(station) - x) / 0.5) ** 2)) * tuned;
      plate.position.set(stationX(station), target * enter, 0.3 + here * 0.3);
      plate.scale.setScalar(Math.max(0.001, (0.92 + here * 0.16) * enter));
      // Out of tune, a name tips over backwards and sinks away.
      plate.rotation.x = -(1 - level) * 1.5;
      if (level < 1) plate.position.y -= (1 - level) * 1.4;
      plate.visible = level > 0.02;
      if (station !== cast.winner) return;
      const y = lerp(plate.position.y, resultHeight(FORWARD) - 0.1, alone);
      const large = SIGN.height / size.height;
      const turn = alone * Math.PI;
      plate.position.set(lerp(plate.position.x, 0, alone), y, lerp(plate.position.z, FORWARD, alone));
      plate.scale.setScalar(lerp(plate.scale.x, large, alone));
      plate.rotation.y = turn;
      plate.visible = alone < 0.5;
      sign.visible = alone >= 0.5;
      sign.position.copy(plate.position);
      sign.scale.setScalar(plate.scale.x / large);
      sign.rotation.y = turn - Math.PI;
    });
  };
};
