import { useEffect, useRef, useState } from 'react';
import { themeColor, useLatest, type RevealProps } from './shared';

const MAX_BALLS = 20;
const MIX_MS = 3400;

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  n: number;
}

/** Numbered balls bounce in a chamber; one rolls out and its number is matched to the winner. */
export function LottoBalls({ winner, names, onDone }: RevealProps) {
  const done = useLatest(onDone);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'mixing' | 'number' | 'name'>('mixing');
  const count = Math.min(MAX_BALLS, names.length + 1);
  // Random layout is fixed for the life of one reveal (each draw mounts a fresh animation).
  const [winningNumber] = useState(() => 1 + Math.floor(Math.random() * count));

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const size = canvas.clientWidth;
    const scale = window.devicePixelRatio || 1;
    canvas.width = size * scale;
    canvas.height = size * scale;
    context.scale(scale, scale);

    const primary = themeColor(canvas, '--ev-primary', '#1f5c4a');
    const onPrimary = themeColor(canvas, '--ev-on-primary', '#ffffff');
    const accent = themeColor(canvas, '--ev-accent', '#d98e2b');
    const onAccent = themeColor(canvas, '--ev-on-accent', '#111111');
    const border = themeColor(canvas, '--ev-border-strong', '#999999');
    const font = getComputedStyle(canvas).fontFamily || 'sans-serif';
    const center = size / 2;
    const chamber = size / 2 - 6;
    const radius = Math.max(14, size / (count > 12 ? 15 : 12));
    const balls: Ball[] = Array.from({ length: count }, (_, index) => ({
      x: center + (Math.random() - 0.5) * chamber,
      y: center + chamber * 0.4 * Math.random(),
      vx: (Math.random() - 0.5) * 6,
      vy: (Math.random() - 0.5) * 6,
      n: index + 1,
    }));

    let frame = 0;
    const started = performance.now();
    const step = (now: number) => {
      const t = now - started;
      context.clearRect(0, 0, size, size);
      // The glass chamber: a faint fill, a rim, and a highlight across the top left.
      context.fillStyle = 'rgb(255 255 255 / 0.04)';
      context.beginPath();
      context.arc(center, center, chamber, 0, Math.PI * 2);
      context.fill();
      context.lineWidth = 4;
      context.strokeStyle = border;
      context.stroke();
      context.lineWidth = 6;
      context.strokeStyle = 'rgb(255 255 255 / 0.12)';
      context.beginPath();
      context.arc(center, center, chamber - 14, Math.PI * 1.1, Math.PI * 1.45);
      context.stroke();

      for (const ball of balls) {
        // Gravity, and a jet of air through the floor that throws balls up into the dome and
        // dies away as the mix ends, so they settle before one rolls out.
        const jet = t < MIX_MS ? 1 - (t / MIX_MS) ** 2 : 0;
        ball.vy += 0.45;
        if (ball.y > center + chamber * 0.35 && Math.random() < 0.35 * jet) {
          ball.vy -= 6 + Math.random() * 7 * jet;
          ball.vx += (Math.random() - 0.5) * 8 * jet;
        }
        ball.x += ball.vx;
        ball.y += ball.vy;
        const dx = ball.x - center;
        const dy = ball.y - center;
        const distance = Math.hypot(dx, dy);
        const limit = chamber - radius - 2;
        if (distance > limit) {
          const nx = dx / distance;
          const ny = dy / distance;
          ball.x = center + nx * limit;
          ball.y = center + ny * limit;
          const dot = ball.vx * nx + ball.vy * ny;
          ball.vx = (ball.vx - 2 * dot * nx) * 0.86;
          ball.vy = (ball.vy - 2 * dot * ny) * 0.86;
        }
        const isWinner = ball.n === winningNumber;
        context.fillStyle = isWinner && t > MIX_MS ? accent : primary;
        context.beginPath();
        context.arc(ball.x, ball.y, radius, 0, Math.PI * 2);
        context.fill();
        // Shading so each ball reads as a sphere: a light top left, a shadowed bottom right.
        const shade = context.createRadialGradient(
          ball.x - radius * 0.4,
          ball.y - radius * 0.45,
          radius * 0.1,
          ball.x,
          ball.y,
          radius,
        );
        shade.addColorStop(0, 'rgb(255 255 255 / 0.55)');
        shade.addColorStop(0.45, 'rgb(255 255 255 / 0)');
        shade.addColorStop(1, 'rgb(0 0 0 / 0.35)');
        context.fillStyle = shade;
        context.fill();
        context.fillStyle = isWinner && t > MIX_MS ? onAccent : onPrimary;
        context.font = `700 ${Math.round(radius * 0.95)}px ${font}`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(String(ball.n), ball.x, ball.y + 1);
      }
      if (t < MIX_MS + 600) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);

    const toNumber = setTimeout(() => setPhase('number'), MIX_MS + 700);
    const toName = setTimeout(() => setPhase('name'), MIX_MS + 1900);
    const finish = setTimeout(() => done.current(), MIX_MS + 3200);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(toNumber);
      clearTimeout(toName);
      clearTimeout(finish);
    };
  }, [count, winningNumber, done]);

  return (
    <div className="lotto" aria-hidden="true">
      <canvas ref={canvasRef} className={`lotto__chamber${phase !== 'mixing' ? ' lotto__chamber--done' : ''}`} />
      {phase !== 'mixing' ? (
        <div className="lotto__result">
          <span className="lotto__ball">{winningNumber}</span>
          {phase === 'name' ? <span className="lotto__name">{winner}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
