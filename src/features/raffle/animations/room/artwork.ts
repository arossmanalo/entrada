import { range } from './motion';

/** The stage's sunburst as a flat emblem: rays fanned out from low in the middle, and a sun over them. */
export function drawSunburst(pen: CanvasRenderingContext2D, width: number, height: number, rays = 22): void {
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
}
