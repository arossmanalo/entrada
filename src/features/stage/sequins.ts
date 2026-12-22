import { parseHex } from '../../lib/theme/color';

/** The sequins' tones, darkest to brightest, as hex colours. */
export interface SequinTones {
  deep: string;
  mid: string;
  light: string;
  hot: string;
}

/** Sequins across the width of the screen: large enough to read as sequins from the back of a hall. */
const ACROSS = 76;
/** How long a ripple takes to cross the wall, in seconds. */
const RIPPLE_SECONDS = 2.6;

const VERTEX = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;

/*
 * Each sequin is a disc hanging from a pin in staggered rows. A slow draught passes over the
 * wall and tips the discs, and the angle each one hangs at picks its tone. A ripple is one
 * stronger gust running out from the middle.
 */
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float cell;
uniform float time;
uniform float ripple;
uniform vec3 deep;
uniform vec3 mid;
uniform vec3 light;
uniform vec3 hot;

float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1103));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  float rowHeight = cell * 0.9;
  float row = floor(px.y / rowHeight);
  float shift = mod(row, 2.0) * 0.5;
  float column = floor(px.x / cell - shift);
  vec2 id = vec2(column, row);
  vec2 local = vec2(px.x / cell - shift - column - 0.5, (px.y / rowHeight - row - 0.5) * 0.9);
  float own = hash(id);

  vec2 at = vec2((column + shift) * cell, row * rowHeight) / size.x;
  float draught = sin(at.x * 7.0 + at.y * 4.0 - time * 0.55)
    + 0.7 * sin(at.x * -5.0 + at.y * 11.0 + time * 0.38)
    + 0.5 * sin(at.x * 17.0 - at.y * 9.0 - time * 0.8);
  float reach = length(at - vec2(0.5, 0.5 * size.y / size.x));
  float gust = ripple < 0.0 ? 0.0 : exp(-pow((reach - ripple * 0.75) * 9.0, 2.0)) * (1.0 - ripple);
  float tilt = draught * 0.95 + (own - 0.5) * 1.9 + sin(time * (0.5 + own) + own * 40.0) * 0.35 + gust * 3.0;

  float lit = 0.5 + 0.5 * sin(tilt);
  vec3 tone = mix(deep, mid, smoothstep(0.08, 0.62, lit));
  tone = mix(tone, light, smoothstep(0.66, 0.93, lit));
  tone = mix(tone, hot, smoothstep(0.94, 1.0, lit) + gust * 0.5);
  /* A tipped disc catches the light along one side only. */
  tone *= 0.86 + 0.34 * clamp(0.5 + local.y * cos(tilt) + local.x * 0.5, 0.0, 1.0);

  float squash = 0.80 + 0.20 * abs(cos(tilt * 0.6));
  float radius = length(vec2(local.x, local.y / squash));
  float edge = 1.2 / cell;
  float disc = 1.0 - smoothstep(0.47 - edge, 0.47 + edge, radius);
  float pin = 1.0 - smoothstep(0.05, 0.05 + edge * 1.5, length(local + vec2(0.0, 0.3)));
  vec3 backing = deep * 0.28;
  gl_FragColor = vec4(mix(backing, mix(tone, backing, pin * 0.7), disc), 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

function buildProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Where the card stands, in the canvas's pixels from its top left. */
export interface CardBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface SequinPainter {
  setTones(tones: SequinTones): void;
  /**
   * Paints one frame around `card`, which hides the wall behind it. `now` and `rippledAt` are
   * in milliseconds on the same clock.
   */
  paint(now: number, rippledAt: number | null, card: CardBox): void;
}

/** Sets up the wall on a canvas, or returns null where the browser can't draw it. */
export function createSequinPainter(canvas: HTMLCanvasElement): SequinPainter | null {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = buildProgram(gl);
  if (!program) return null;
  gl.useProgram(program);
  gl.enable(gl.SCISSOR_TEST);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const toneUniforms = (['deep', 'mid', 'light', 'hot'] as const).map((name) => ({ name, at: uniform(name) }));
  const size = uniform('size');
  const cell = uniform('cell');
  const time = uniform('time');
  const ripple = uniform('ripple');

  return {
    setTones(tones) {
      for (const { name, at } of toneUniforms) {
        const { r, g, b } = parseHex(tones[name]) ?? { r: 0, g: 0, b: 0 };
        gl.uniform3f(at, r / 255, g / 255, b / 255);
      }
    },
    paint(now, rippledAt, card) {
      const { width, height } = canvas;
      const gust = rippledAt === null ? -1 : (now - rippledAt) / 1000 / RIPPLE_SECONDS;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(size, width, height);
      gl.uniform1f(cell, width / ACROSS);
      gl.uniform1f(time, now / 1000);
      gl.uniform1f(ripple, gust > 1 ? -1 : gust);
      // Only the four strips that show are painted, well under half of the screen.
      const right = card.left + card.width;
      const bottom = card.top + card.height;
      const strips = [
        [0, 0, width, card.top],
        [0, bottom, width, height - bottom],
        [0, card.top, card.left, card.height],
        [right, card.top, width - right, card.height],
      ] as const;
      for (const [x, y, w, h] of strips) {
        if (w <= 0 || h <= 0) continue;
        gl.scissor(x, height - y - h, w, h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    },
  };
}
