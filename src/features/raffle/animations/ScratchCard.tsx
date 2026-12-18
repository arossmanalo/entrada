import { useEffect, useRef, useState } from 'react';
import { themeColor, useLatest, type RevealProps } from './shared';

const AUTO_MS = 4200;

/** A foil panel is scratched away (automatically, or by dragging) to reveal the winner. */
export function ScratchCard({ winner, onDone }: RevealProps) {
  const done = useLatest(onDone);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const scale = window.devicePixelRatio || 1;
    canvas.width = width * scale;
    canvas.height = height * scale;
    context.scale(scale, scale);

    // Foil: accent fill with a fine diagonal hatch so it reads as a scratch panel.
    context.fillStyle = themeColor(canvas, '--ev-accent', '#d98e2b');
    context.fillRect(0, 0, width, height);
    context.strokeStyle = themeColor(canvas, '--ev-on-accent', '#111111');
    context.globalAlpha = 0.12;
    context.lineWidth = 2;
    for (let x = -height; x < width; x += 10) {
      context.beginPath();
      context.moveTo(x, height);
      context.lineTo(x + height, 0);
      context.stroke();
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'destination-out';
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = Math.max(28, height * 0.28);

    // Auto-scratch: a zig-zag sweep across the panel.
    const passes = 4;
    const points: [number, number][] = [];
    for (let p = 0; p <= passes * 2; p++) {
      const x = (p / (passes * 2)) * width;
      const y = p % 2 === 0 ? height * 0.12 : height * 0.88;
      points.push([x, y]);
    }
    let frame = 0;
    const started = performance.now();
    let lastIndex = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / AUTO_MS);
      const target = progress * (points.length - 1);
      context.beginPath();
      const from = points[lastIndex];
      if (from) context.moveTo(from[0], from[1]);
      for (let i = lastIndex + 1; i <= Math.floor(target); i++) {
        const point = points[i];
        if (point) context.lineTo(point[0], point[1]);
      }
      const base = points[Math.floor(target)];
      const next = points[Math.min(points.length - 1, Math.floor(target) + 1)];
      if (base && next) {
        const fraction = target - Math.floor(target);
        context.lineTo(base[0] + (next[0] - base[0]) * fraction, base[1] + (next[1] - base[1]) * fraction);
      }
      context.stroke();
      lastIndex = Math.floor(target);
      if (progress < 1) frame = requestAnimationFrame(step);
      else setCleared(true);
    };
    frame = requestAnimationFrame(step);

    const scratch = (event: PointerEvent) => {
      if (event.buttons !== 1) return;
      const rect = canvas.getBoundingClientRect();
      context.beginPath();
      context.arc(event.clientX - rect.left, event.clientY - rect.top, context.lineWidth / 2, 0, Math.PI * 2);
      context.fill();
    };
    canvas.addEventListener('pointermove', scratch);
    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointermove', scratch);
    };
  }, []);

  useEffect(() => {
    if (!cleared) return;
    const timer = setTimeout(() => done.current(), 1100);
    return () => clearTimeout(timer);
  }, [cleared, done]);

  return (
    <div className="scratch">
      <div className="scratch__card">
        <span className="scratch__name">{winner}</span>
        <canvas ref={canvasRef} className={`scratch__foil${cleared ? ' scratch__foil--gone' : ''}`} aria-hidden="true" />
      </div>
      <p className="scratch__hint">{cleared ? '' : 'Scratching… drag across the card to help'}</p>
    </div>
  );
}
