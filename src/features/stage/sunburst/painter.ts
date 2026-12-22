import type { LinearRgb } from '../../../lib/theme/metal';
import { bindTexture, createField, createScreen, createShader, createTarget, type Shader, type Target } from './gl';
import { glyphField } from './glyphField';
import { standNumerals, type NumeralRow } from './numerals';
import { MAX_DIGITS, PICTURE, SETTLE, TRACE, VERTEX } from './shaders';
import { GLIDE_MS, poseBetween, POSES, type Pose, type StageView } from './views';

/** Samples before the numerals are clean enough to show, between touch-ups, and in all. */
const PASSES_TO_SHOW = 24;
const PASSES_TO_REFRESH = 48;
const PASSES_TO_FINISH = 288;
/** Each pass is worked out in strips, so a slow graphics card is never held for long at once. */
const STRIPS = 12;
const MOST_STRIPS = STRIPS * 8;
/** A batch of strips should take about one frame. */
const QUICK_MS = 24;
const SLOW_MS = 40;

const NUMBER_FADE_MS = 900;
/** One slow turn of the rays in about nine minutes. */
const TURN_PER_MS = (2 * Math.PI) / 540_000;
/** The highlight crosses the numerals, then rests out of sight for the remainder. */
const SWEEP_MS = 9000;
const FLARE_MS = 6000;
/** How quickly the lit rays follow the time left. */
const LIT_PER_MS = 1 / 900;

/** The largest picture worked out in full; anything bigger is scaled up from it. */
const MOST_PIXELS = 1920 * 1200;

export interface SunburstPainter {
  setMetal: (metal: LinearRgb) => void;
  /** The digits to stand in front of the sun, in a font that has already loaded. */
  setNumber: (digits: string | null, family: string) => void;
  setView: (view: StageView, now: number, instantly: boolean) => void;
  /** The share of rays left lit, for a countdown. */
  setLit: (share: number, instantly: boolean) => void;
  flare: (now: number) => void;
  resize: (width: number, height: number) => void;
  /** Works on the numerals for about a frame's time. Returns false once there is nothing to do. */
  refine: (now: number) => boolean;
  /** Draws the picture; false until the graphics card is ready for it. */
  paint: (now: number, still: boolean) => boolean;
  /** Whether something is moving that deserves every frame. */
  busy: (now: number) => boolean;
  dispose: () => void;
}

/** The numerals being worked out, and how far along they are. */
interface Trace {
  /** Finished passes are read from the first while the next is added into the second. */
  totals: [Target, Target];
  passes: number;
  strip: number;
}

/** The numerals as last settled, with the part of the picture they cover. */
interface Settled {
  target: Target;
  region: Region;
  shownAt: number | null;
}

interface Region {
  left: number;
  bottom: number;
  width: number;
  height: number;
}

/** The part of the picture the numerals and their reflection reach, in picture heights. */
function regionFor(row: NumeralRow, width: number, height: number): Region {
  const unit = Math.min(height, width * 0.5625);
  // Nearest digits stand about 9.5 away under a focal length of 1.62; the margin holds shadows.
  const half = Math.min(row.reach * 0.176 + 0.13, width / unit / 2);
  const bottom = -height / unit / 2;
  const top = Math.min(0.16 + (row.size - 1.35) * 0.18, height / unit / 2);
  return { left: -half, bottom, width: half * 2, height: top - bottom };
}

/** Returns null where WebGL2 is missing or would run without a graphics card. */
export function createSunburstPainter(canvas: HTMLCanvasElement): SunburstPainter | null {
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: true,
  });
  if (!context) return null;
  const gl: WebGL2RenderingContext = context;
  const canTrace = gl.getExtension('EXT_color_buffer_float') !== null;
  const picture = createShader(gl, VERTEX, PICTURE);
  const tracer = canTrace ? createShader(gl, VERTEX, TRACE) : null;
  const settler = canTrace ? createShader(gl, VERTEX, SETTLE) : null;
  if (!picture) return null;
  const drawScreen = createScreen(gl);

  let metal: LinearRgb = [1, 1, 1];
  let digits: string | null = null;
  let family = '';
  let row: NumeralRow | null = null;
  let glyphs: WebGLTexture | null = null;
  let trace: Trace | null = null;
  let settled: Settled | null = null;
  let stale = false;

  let from: Pose = POSES.title;
  let to: Pose = POSES.title;
  let glideStart = -Infinity;
  let flaredAt = -Infinity;
  let lit = 1;
  let litGoal = 1;
  let paintedAt = 0;

  let fence: WebGLSync | null = null;
  let fenceAt = 0;
  let batch = 2;

  const poseAt = (now: number) => poseBetween(from, to, (now - glideStart) / GLIDE_MS);

  function dropTrace() {
    trace?.totals.forEach((target) => target.dispose());
    trace = null;
  }

  function dropSettled() {
    settled?.target.dispose();
    settled = null;
  }

  function lightSet(shader: Shader, pose: Pose, turn: number, share: number, flare: number) {
    gl.uniform3f(shader.uniform('uMetal'), ...metal);
    gl.uniform4f(shader.uniform('uSun'), pose.x, pose.y, pose.radius, pose.reach);
    gl.uniform2f(shader.uniform('uLevels'), pose.room, pose.sun);
    gl.uniform1f(shader.uniform('uTurn'), turn);
    gl.uniform1f(shader.uniform('uLit'), share);
    gl.uniform1f(shader.uniform('uFlare'), flare);
  }

  function beginTrace() {
    dropTrace();
    stale = false;
    if (!row || !tracer) return;
    const region = regionFor(row, canvas.width, canvas.height);
    const unit = Math.min(canvas.height, canvas.width * 0.5625);
    const width = Math.max(1, Math.round(region.width * unit));
    const height = Math.max(1, Math.round(region.height * unit));
    const first = createTarget(gl, width, height, 'full');
    const second = createTarget(gl, width, height, 'full');
    if (!first || !second) {
      first?.dispose();
      second?.dispose();
      return;
    }
    trace = { totals: [first, second], passes: 0, strip: 0 };
  }

  function traceStrips(current: Trace, shader: Shader, standing: NumeralRow, count: number) {
    const region = regionFor(standing, canvas.width, canvas.height);
    shader.use();
    lightSet(shader, POSES.title, 0, 1, 1000);
    gl.uniform4f(shader.uniform('uRegion'), region.left, region.bottom, region.width, region.height);
    gl.uniform1i(shader.uniform('uDigits'), standing.digits.length);
    gl.uniform1f(shader.uniform('uTall'), standing.size);
    const stand = new Float32Array(MAX_DIGITS * 3);
    standing.digits.forEach(({ x, z, turn }, index) => stand.set([x, z, turn], index * 3));
    gl.uniform3fv(shader.uniform('uStand'), stand);
    bindTexture(gl, shader, 'uGlyphs', 0, glyphs);
    gl.enable(gl.SCISSOR_TEST);
    for (let i = 0; i < count && current.passes < PASSES_TO_FINISH; i++) {
      const [done, next] = current.totals;
      bindTexture(gl, shader, 'uTotal', 1, done.first);
      bindTexture(gl, shader, 'uTotalShine', 2, done.second);
      gl.uniform2f(shader.uniform('uSize'), done.width, done.height);
      gl.uniform1i(shader.uniform('uPass'), current.passes);
      next.bind();
      const start = Math.floor((current.strip * done.height) / STRIPS);
      const end = Math.floor(((current.strip + 1) * done.height) / STRIPS);
      gl.scissor(0, start, done.width, end - start);
      drawScreen();
      current.strip += 1;
      if (current.strip === STRIPS) {
        current.strip = 0;
        current.passes += 1;
        current.totals = [next, done];
      }
    }
    gl.disable(gl.SCISSOR_TEST);
  }

  function settle(current: Trace, shader: Shader, standing: NumeralRow, now: number) {
    const [done] = current.totals;
    if (settled && (settled.target.width !== done.width || settled.target.height !== done.height)) {
      dropSettled();
    }
    const target = settled?.target ?? createTarget(gl, done.width, done.height, 'half');
    if (!target) return;
    shader.use();
    bindTexture(gl, shader, 'uTotal', 0, done.first);
    bindTexture(gl, shader, 'uTotalShine', 1, done.second);
    gl.uniform1f(shader.uniform('uPasses'), current.passes);
    target.bind();
    drawScreen();
    settled = {
      target,
      region: regionFor(standing, canvas.width, canvas.height),
      shownAt: settled?.shownAt ?? now,
    };
  }

  return {
    setMetal: (next) => {
      if (next.every((value, index) => value === metal[index])) return;
      metal = next;
      stale = true;
    },
    setNumber: (nextDigits, nextFamily) => {
      if (nextDigits === digits && nextFamily === family) return;
      digits = nextDigits;
      family = nextFamily;
      row = null;
      gl.deleteTexture(glyphs);
      glyphs = null;
      dropSettled();
      const field = digits ? glyphField(digits, family) : null;
      if (field) {
        glyphs = createField(gl, field.size, field.data);
        row = standNumerals(field.widths);
      }
      stale = true;
    },
    setView: (view, now, instantly) => {
      if (to === POSES[view]) return;
      from = poseAt(now);
      to = POSES[view];
      glideStart = instantly ? -Infinity : now;
    },
    setLit: (share, instantly) => {
      litGoal = Math.min(1, Math.max(0, share));
      if (instantly) lit = litGoal;
    },
    flare: (now) => {
      flaredAt = now;
    },
    resize: (width, height) => {
      const scale = Math.min(1, Math.sqrt(MOST_PIXELS / Math.max(1, width * height)));
      const nextWidth = Math.max(1, Math.round(width * scale));
      const nextHeight = Math.max(1, Math.round(height * scale));
      if (canvas.width === nextWidth && canvas.height === nextHeight) return;
      canvas.width = nextWidth;
      canvas.height = nextHeight;
      stale = true;
    },
    refine: (now) => {
      if (!row || !tracer || !settler || gl.isContextLost()) return false;
      if (!tracer.ready() || !settler.ready()) return true;
      if (fence) {
        const state = gl.clientWaitSync(fence, 0, 0);
        if (state === gl.TIMEOUT_EXPIRED) return true;
        gl.deleteSync(fence);
        fence = null;
        const took = now - fenceAt;
        if (took < QUICK_MS) batch = Math.min(MOST_STRIPS, Math.ceil(batch * 1.5));
        else if (took > SLOW_MS) batch = Math.max(1, Math.floor(batch / 2));
      }
      if (stale) beginTrace();
      if (!trace) return false;
      const before = trace.passes;
      traceStrips(trace, tracer, row, batch);
      const passed = (mark: number) => before < mark && trace !== null && trace.passes >= mark;
      const nextRefresh = (Math.floor(before / PASSES_TO_REFRESH) + 1) * PASSES_TO_REFRESH;
      if (passed(PASSES_TO_SHOW) || passed(nextRefresh)) settle(trace, settler, row, now);
      if (trace.passes >= PASSES_TO_FINISH) {
        dropTrace();
        return false;
      }
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      fenceAt = now;
      gl.flush();
      return true;
    },
    paint: (now, still) => {
      if (gl.isContextLost() || !picture.ready()) return false;
      const elapsed = Math.min(100, now - paintedAt);
      paintedAt = now;
      const step = elapsed * LIT_PER_MS;
      lit += Math.max(-step, Math.min(step, litGoal - lit));
      const pose = poseAt(now);
      const faded = settled?.shownAt == null ? 0 : still ? 1 : (now - settled.shownAt) / NUMBER_FADE_MS;
      const present = settled ? pose.number * Math.min(1, Math.max(0, faded)) : 0;

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      picture.use();
      const flare = still ? 1000 : Math.min(1000, (now - flaredAt) / 1000);
      lightSet(picture, pose, still ? 0 : (now * TURN_PER_MS) % (2 * Math.PI), lit, flare);
      gl.uniform2f(picture.uniform('uResolution'), canvas.width, canvas.height);
      gl.uniform1f(picture.uniform('uNumber'), present);
      gl.uniform1f(picture.uniform('uSweep'), still ? 9 : -0.7 + ((now % SWEEP_MS) / SWEEP_MS) * 3);
      const region = settled?.region ?? { left: 0, bottom: 0, width: 1, height: 1 };
      gl.uniform4f(picture.uniform('uRegion'), region.left, region.bottom, region.width, region.height);
      bindTexture(gl, picture, 'uNumerals', 0, settled?.target.first ?? null);
      bindTexture(gl, picture, 'uShine', 1, settled?.target.second ?? null);
      drawScreen();
      return true;
    },
    busy: (now) => now - glideStart < GLIDE_MS + 100 || now - flaredAt < FLARE_MS / 2,
    dispose: () => {
      dropTrace();
      dropSettled();
      if (fence) gl.deleteSync(fence);
      gl.deleteTexture(glyphs);
      picture.dispose();
      tracer?.dispose();
      settler?.dispose();
    },
  };
}
