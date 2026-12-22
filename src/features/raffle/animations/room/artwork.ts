import { range } from './motion';

/** Fills a field of this size, around the pen's origin, with the design's own pattern. */
export type Emblem = (pen: CanvasRenderingContext2D, width: number, height: number, rays?: number) => void;

/** The stage's sunburst as a flat emblem: rays fanned out from low in the middle, and a sun over them. */
export const drawSunburst: Emblem = (pen, width, height, rays = 22) => {
  const reach = Math.hypot(width, height);
  const sector = (Math.PI * 2) / rays;
  pen.save();
  pen.beginPath();
  pen.rect(-width / 2, -height / 2, width, height);
  pen.clip();
  pen.translate(0, height * 0.12);
  const sun = Math.min(width, height) * 0.24;
  range(rays).forEach((index) => {
    const from = index * sector;
    pen.beginPath();
    pen.arc(0, 0, reach, from, from + sector * 0.46);
    pen.arc(0, 0, sun * 1.18, from + sector * 0.46, from, true);
    pen.closePath();
    pen.fill();
  });
  pen.beginPath();
  pen.arc(0, 0, sun, 0, Math.PI * 2);
  pen.fill();
  pen.restore();
};

/** Beads strung in rings around a larger one, finer the further out they are. */
export const drawBeads: Emblem = (pen, width, height, rays = 22) => {
  const reach = Math.hypot(width, height) / 2;
  const middle = Math.min(width, height) * 0.13;
  const bead = (x: number, y: number, radius: number) => {
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fill();
  };
  pen.save();
  pen.beginPath();
  pen.rect(-width / 2, -height / 2, width, height);
  pen.clip();
  bead(0, 0, middle);
  for (let ring = 1, radius = middle * 1.75; radius < reach; ring += 1, radius *= 1.24) {
    const size = ((radius * Math.PI) / rays) * 0.62 * (1 - 0.55 * (radius / reach));
    range(rays).forEach((index) => {
      // Every other ring sits in the gaps of the one before.
      const around = ((index + (ring % 2) / 2) / rays) * Math.PI * 2;
      bead(Math.cos(around) * radius, Math.sin(around) * radius, size);
    });
  }
  pen.restore();
};
