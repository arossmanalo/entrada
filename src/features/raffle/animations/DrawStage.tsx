import { useContext, useEffect, useRef } from 'react';
import { useLatest } from '../../../hooks/useLatest';
import type { AnimationId } from '../../../lib/raffle/animationChoice';
import { StageMetalContext, useStageDesign } from '../../stage/stageLight';
import { playCues } from '../audio/stageAudio';
import { LOOKS, type RoomLook } from './room/looks';
import { REST_SECONDS, settled } from './room/motion';
import type { StageStyle } from './room/room';

/** Waiting longer than this for a font would hold up the show; the fallback letters do. */
const FONT_WAIT_MS = 1500;
/** Frames this slow, on average, mean the laptop needs an easier picture. */
const SLOW_FRAME_MS = 24;
const FRAMES_TO_JUDGE = 40;
const SHARPNESS_STEPS = [1, 0.75, 0.55] as const;

/** The 3D draws load on their own, so the admin and the guests' phones never fetch them. */
export const loadDraws = () => import('./draws');

interface Props {
  animation: AnimationId;
  winner: string;
  names: readonly string[];
  seconds: number;
  /** When the draw began, on the page's clock; null while the prize is still being announced. */
  startedAt: number | null;
  /** The draw is set up and will play from the moment it gets its cue. */
  onReady: () => void;
  /** The graphics card can't draw it, or has just stopped: something plainer must take over. */
  onFail: () => void;
}

async function loadLettering({ lettering, weight }: RoomLook): Promise<void> {
  const font = document.fonts.load(`${weight} 100px ${lettering}`).catch(() => []);
  await Promise.race([font, new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS))]);
}

/**
 * Plays one 3D draw over the stage. It gets everything ready first, then waits for its cue. The
 * last picture comes to rest and stays up for as long as this is mounted.
 */
export function DrawStage(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const latest = useLatest(props);
  const metal = useContext(StageMetalContext);
  const design = useStageDesign();
  const style = useLatest<StageStyle>({ design, metal });
  const { animation } = props;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let ended = false;
    let frame = 0;
    let close = () => {};

    const play = async () => {
      const [{ openDraw }] = await Promise.all([
        loadDraws(),
        loadLettering(LOOKS[style.current.design]),
      ]);
      if (ended) return;
      const canvas = document.createElement('canvas');
      canvas.className = 'draw__canvas';
      const { winner, names, seconds } = latest.current;
      const theatre = openDraw(canvas, style.current, animation, { winner, names, seconds, seed: Date.now() });

      let sharpness = 0;
      let judged = 0;
      let judgedFrom = 0;
      // At rest nothing moves again, so the picture only needs painting anew when it is resized.
      let atRest = false;
      let hush: (() => void) | null = null;
      const fit = () => {
        theatre.resize(host.clientWidth, host.clientHeight, SHARPNESS_STEPS[sharpness] ?? 1);
        if (atRest) theatre.at(settled(Infinity, seconds));
      };
      const observer = new ResizeObserver(fit);
      const lost = () => latest.current.onFail();
      canvas.addEventListener('webglcontextlost', lost);
      close = () => {
        canvas.removeEventListener('webglcontextlost', lost);
        observer.disconnect();
        hush?.();
        theatre.dispose();
        canvas.remove();
      };
      host.append(canvas);
      fit();
      observer.observe(host);
      theatre.at(0);
      latest.current.onReady();

      const step = (now: number) => {
        const { startedAt } = latest.current;
        const time = startedAt === null ? 0 : Math.max(0, (now - startedAt) / 1000);
        atRest = time >= seconds + REST_SECONDS;
        if (!atRest) frame = requestAnimationFrame(step);
        if (startedAt === null) return;
        host.dataset.playing = '';
        hush ??= playCues(theatre.cues, startedAt);
        theatre.at(settled(time, seconds));
        judged += 1;
        if (judged === 1) judgedFrom = now;
        if (judged <= FRAMES_TO_JUDGE) return;
        const slow = (now - judgedFrom) / FRAMES_TO_JUDGE > SLOW_FRAME_MS;
        judged = 0;
        if (slow && sharpness < SHARPNESS_STEPS.length - 1) {
          sharpness += 1;
          fit();
        }
      };
      frame = requestAnimationFrame(step);
    };

    play().catch((error: unknown) => {
      if (ended) return;
      console.error('The 3D draw could not play, so the plain one takes over.', error);
      close();
      close = () => {};
      cancelAnimationFrame(frame);
      latest.current.onFail();
    });
    return () => {
      ended = true;
      cancelAnimationFrame(frame);
      close();
    };
  }, [animation, latest, style]);

  return <div ref={hostRef} className="draw" aria-hidden="true" />;
}
