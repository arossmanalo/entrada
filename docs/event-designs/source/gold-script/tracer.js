// Renders one solid piece of the Gold script design with real light: a white shape standing off a
// charcoal wall, a gold word floating in front of it, a pearl or a balloon. Loaded by page.html.
// Everything is in pixels of the finished picture; y runs down, z towards the viewer.

const LIGHT = { key: 5.4, fill: 1.25, exposure: 1.07 };

/** Exact distance transform along one line (Felzenszwalb and Huttenlocher). */
function lineDistance(line) {
  const n = line.length;
  const out = new Float32Array(n);
  const roots = new Int32Array(n);
  const bounds = new Float32Array(n + 1);
  let k = 0;
  bounds[0] = -1e20;
  bounds[1] = 1e20;
  for (let i = 1; i < n; i++) {
    let meet;
    do {
      const root = roots[k];
      meet = (line[i] + i * i - line[root] - root * root) / (2 * i - 2 * root);
    } while (meet <= bounds[k] && --k > -1);
    k += 1;
    roots[k] = i;
    bounds[k] = meet;
    bounds[k + 1] = 1e20;
  }
  for (let i = 0, j = 0; i < n; i++) {
    while (bounds[j + 1] < i) j += 1;
    out[i] = (i - roots[j]) ** 2 + line[roots[j]];
  }
  return out;
}

/** Signed distance in pixels to what was drawn, minus inside. */
function distanceField(pen) {
  const { width, height } = pen.canvas;
  const pixels = pen.getImageData(0, 0, width, height).data;
  const outside = new Float32Array(width * height);
  const inside = new Float32Array(width * height);
  for (let i = 0; i < outside.length; i++) {
    const cover = pixels[i * 4 + 3] / 255;
    outside[i] = cover >= 1 ? 0 : cover <= 0 ? 1e20 : Math.max(0, 0.5 - cover) ** 2;
    inside[i] = cover <= 0 ? 0 : cover >= 1 ? 1e20 : Math.max(0, cover - 0.5) ** 2;
  }
  for (const grid of [outside, inside]) {
    for (let x = 0; x < width; x++) {
      const column = Float32Array.from({ length: height }, (_, y) => grid[y * width + x]);
      lineDistance(column).forEach((value, y) => (grid[y * width + x] = value));
    }
    for (let y = 0; y < height; y++) {
      grid.set(lineDistance(grid.slice(y * width, (y + 1) * width)), y * width);
    }
  }
  const near = (value) => Math.min(Math.sqrt(value), 3000);
  return outside.map((value, i) => near(value) - near(inside[i]));
}

/** Takes the ridges out of a ribbon's rounded top; `grow` thickens hairlines so they catch light. */
function soften(field, width, grow) {
  let from = field;
  for (let pass = 0; pass < 3; pass++) {
    for (const step of [1, width]) {
      const to = new Float32Array(from);
      for (let i = 2 * step; i < from.length - 2 * step; i++) {
        if (from[i] >= 6) continue;
        to[i] = (from[i - 2 * step] + from[i - step] + from[i] + from[i + step] + from[i + 2 * step]) / 5;
      }
      from = to;
    }
  }
  return from.map((distance) => distance - grow);
}

const TRACE = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D shape, total, totalWall;
uniform vec2 size; uniform vec3 eye; uniform int pass, kind; uniform bool bare;
uniform float deep, bevel, round_, lift, radius, key, fill;
layout(location = 0) out vec4 body; layout(location = 1) out vec4 wall;
uint seed;
float random() {
  seed = seed * 747796405u + 2891336453u;
  uint word = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u;
  return float((word >> 22u) ^ word) / 4294967295.;
}
vec3 onBall() {
  float a = 6.2831853 * random(), z = 2. * random() - 1.;
  return vec3(sqrt(1. - z * z) * vec2(cos(a), sin(a)), z);
}
float outline(vec2 p) {
  vec2 c = clamp(p, vec2(1.), size - 1.);
  return texture(shape, c / size).r + length(p - c);
}
/* The ribbon rises and falls as it goes. */
float ride(vec2 p) { return lift + lift * .55 * sin(p.y * .0085 + p.x * .0052 + .6); }
/* A balloon, drawn out towards its knot; in balloon radii. */
float skin(vec3 s) {
  float low = max(0., s.y), pinch = 1. - .16 * low - .10 * low * low;
  return length(vec3(s.xz / pinch, s.y / mix(1.04, 1.24, smoothstep(-.7, .7, s.y)))) - 1.;
}
float thing(vec3 p) {
  if (kind == 0 || kind == 6) {
    vec2 w = vec2(outline(p.xy) + bevel, abs(p.z + deep * .5) - deep * .5 + bevel);
    return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - bevel;
  }
  if (kind == 1) {
    return (length(vec2(max(outline(p.xy) + round_, 0.), p.z - ride(p.xy))) - round_) * .8;
  }
  vec3 s = (p - vec3(size.x * .5, size.y * .5 - (kind > 3 ? radius * .1 : 0.), lift)) / radius;
  if (kind < 4) return (length(s) - 1.) * radius;
  float knot = max(length(s.xz) - .03 - .30 * (s.y - 1.21), abs(s.y - 1.25) - .05) * .8;
  return min(skin(s) * .55, knot) * radius;
}
vec2 near(vec3 p) {
  float floor_ = p.z + deep, solid = bare ? 1e9 : thing(p);
  return solid < floor_ ? vec2(solid, 1.) : vec2(floor_, 0.);
}
vec3 facing(vec3 p) {
  vec2 e = vec2(.9, 0.);
  return normalize(vec3(near(p + e.xyy).x - near(p - e.xyy).x,
    near(p + e.yxy).x - near(p - e.yxy).x, near(p + e.yyx).x - near(p - e.yyx).x));
}
float box(float v, float a, float b, float s) { return smoothstep(a - s, a + s, v) * smoothstep(b + s, b - s, v); }
/* A wide softbox above on the left, a strip on the right, a low bounce, and a dim room. */
vec3 room(vec3 d) {
  float up = -d.y, front = step(0., d.z);
  vec3 c = vec3(.30, .29, .28) * fill * (1. + .5 * d.z);
  c += front * key * vec3(1., .965, .91) * box(d.x, -.86, -.28, .05) * box(up, .22, .80, .05);
  c += front * key * .42 * vec3(1., .95, .88) * box(d.x, .62, .80, .03) * box(up, -.35, .6, .05);
  c += front * key * .30 * vec3(1., .9, .78) * box(up, -.72, -.55, .04) * box(d.x, -.5, .5, .06);
  return c;
}
void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  seed = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 9277u + uint(pass) * 26699u + 1u;
  random(); random();
  vec3 p = eye, d = normalize(vec3(at + vec2(random(), random()) - .5, 0.) - eye);
  vec3 colour = vec3(0.), through = vec3(1.);
  bool metal = kind == 1 || kind == 2 || kind == 4 || kind == 6, solidFirst = false;
  float top = kind < 2 ? lift * 1.6 + round_ + 4. : lift + radius * 1.3 + 4.;
  for (int bounce = 0; bounce < 6; bounce++) {
    float t = .6; bool hit = false; vec2 found = vec2(0.);
    if (p.z > top) t = d.z < 0. ? (top - p.z) / d.z : 1e9;
    for (int i = 0; i < 170 && t < 9000.; i++) {
      vec3 s = p + d * t;
      if (d.z > 0. && s.z > top) break;
      found = near(s);
      if (found.x < .22) { hit = true; break; }
      t += found.x * .92;
    }
    if (!hit) { colour += through * room(d); break; }
    bool solid = found.y > .5;
    if (bounce == 0) solidFirst = solid;
    p += d * t;
    vec3 n = facing(p);
    p += n * .7;
    float edge = pow(1. - max(dot(-d, n), 0.), 5.);
    if (solid && metal) { // Left untinted: the app gives the light each event's own gold.
      float rough = kind == 1 ? .20 : kind == 4 ? .24 : kind == 6 ? .30 : .13;
      if (kind == 4) { float rim = 1. - max(dot(-d, n), 0.); colour += through * .4 * rim * rim * (1. - rim * .5); }
      d = normalize(reflect(d, n) + rough * onBall() * sqrt(random()));
      if (dot(d, n) < 0.) d = reflect(d, n);
    } else {
      vec3 paint = !solid ? vec3(.0385, .0357, .0333) : kind == 0 ? vec3(.86, .85, .835) : vec3(.83, .79, .73);
      float coat = !solid ? 0. : kind == 0 ? .03 : .05;
      if (random() < coat + (solid ? .75 : 0.) * edge) d = normalize(reflect(d, n) + (kind == 0 ? .22 : .05) * onBall());
      else { through *= paint; d = normalize(n * 1.001 + onBall()); }
    }
  }
  colour = min(colour, vec3(9.));
  vec4 b = texelFetch(total, ivec2(gl_FragCoord.xy), 0), w = texelFetch(totalWall, ivec2(gl_FragCoord.xy), 0);
  body = b + (solidFirst ? vec4(colour, 1.) : vec4(0.));
  wall = w + (solidFirst ? vec4(0.) : vec4(colour, 1.));
}`;

/** Shares the light of every pass: the thing itself, and the wall around it. */
function accumulate(gl, program, passes, width, height) {
  const target = () => {
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    const textures = [0, 1].map((slot) => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + slot, gl.TEXTURE_2D, texture, 0);
      return texture;
    });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    return { frame, textures };
  };
  gl.activeTexture(gl.TEXTURE1);
  let done = target();
  let next = target();
  gl.viewport(0, 0, width, height);
  for (let pass = 0; pass < passes; pass++) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, next.frame);
    done.textures.forEach((texture, slot) => {
      gl.activeTexture(gl.TEXTURE1 + slot);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    gl.uniform1i(gl.getUniformLocation(program, 'pass'), pass);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    [done, next] = [next, done];
    // Waiting now and then keeps the queue short, so the desktop stays usable.
    if (pass % 16 === 15) gl.finish();
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, done.frame);
  const read = [0, 1].map((slot) => {
    const data = new Float32Array(width * height * 4);
    gl.readBuffer(gl.COLOR_ATTACHMENT0 + slot);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, data);
    return data;
  });
  for (const { frame, textures } of [done, next]) {
    gl.deleteFramebuffer(frame);
    textures.forEach((texture) => gl.deleteTexture(texture));
  }
  return { body: read[0], wall: read[1] };
}

let gpu = null;
function startGpu() {
  if (gpu) return gpu;
  const gl = new OffscreenCanvas(8, 8).getContext('webgl2', { powerPreference: 'high-performance' });
  gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('OES_texture_float_linear');
  const program = gl.createProgram();
  const vertex = '#version 300 es\nin vec2 corner; void main() { gl_Position = vec4(corner, 0., 1.); }';
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, TRACE]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, 'corner');
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gpu = { gl, program };
  return gpu;
}

const KINDS = { solid: 0, ribbon: 1, 'gold bead': 2, pearl: 3, 'gold balloon': 4, balloon: 5, 'gold solid': 6 };

/** Traces a piece and returns its summed light. `pen` holds the outline of a solid or a ribbon. */
function tracePiece({ kind, pen, width, height, eye, passes, deep = 150, bevel = 5, round = 11, lift = 46, radius = 0, grow = 2 }) {
  const { gl, program } = startGpu();
  const at = (name) => gl.getUniformLocation(program, name);
  const field = pen ? distanceField(pen) : new Float32Array(width * height);
  // Polished edges show every step in the outline; painted ones don't.
  const outline = kind === 'ribbon' ? soften(field, width, grow) : kind === 'gold solid' ? soften(field, width, 0) : field;
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, width, height, 0, gl.RED, gl.FLOAT, outline);
  for (const name of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], gl.LINEAR);
  for (const name of ['WRAP_S', 'WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], gl.CLAMP_TO_EDGE);
  ['shape', 'total', 'totalWall'].forEach((name, unit) => gl.uniform1i(at(name), unit));
  gl.uniform2f(at('size'), width, height);
  gl.uniform3f(at('eye'), ...eye);
  gl.uniform1i(at('kind'), KINDS[kind]);
  const numbers = { deep, bevel, round_: round, lift, radius, key: LIGHT.key, fill: LIGHT.fill };
  for (const [name, value] of Object.entries(numbers)) gl.uniform1f(at(name), value);
  gl.uniform1i(at('bare'), 0);
  const light = accumulate(gl, program, passes, width, height);
  gl.deleteTexture(texture);
  return light;
}

/** The wall's light where nothing stands near it, to measure shadows against. */
let openWall = null;
function wallLevel() {
  if (openWall !== null) return openWall;
  const { gl, program } = startGpu();
  const at = (name) => gl.getUniformLocation(program, name);
  gl.uniform2f(at('size'), 32, 32);
  gl.uniform3f(at('eye'), 16, 16, 2700);
  for (const [name, value] of Object.entries({ deep: 150, lift: 0, round_: 0, radius: 0, key: LIGHT.key, fill: LIGHT.fill })) {
    gl.uniform1f(at(name), value);
  }
  gl.uniform1i(at('kind'), 0);
  gl.uniform1i(at('bare'), 1);
  const { wall } = accumulate(gl, program, 1500, 32, 32);
  let light = 0;
  let count = 0;
  for (let i = 0; i < wall.length; i += 4) {
    light += wall[i];
    count += wall[i + 3];
  }
  openWall = light / count;
  return openWall;
}

const shoulder = (c) => (c < 0.6 ? c : 0.6 + 0.4 * (1 - Math.exp(-(c - 0.6) / 0.4)));
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** Shadows fade out over this many pixels, so no piece ends in a visible edge. */
const SHADOW_FADE = 56;

/** Shadows are soft, so their grain can go; what the thing itself hides (-1) takes its neighbours'. */
function smoothShade(shades, width) {
  let from = shades;
  for (const step of [1, width, 1, width]) {
    const to = new Float32Array(from.length);
    for (let i = 0; i < from.length; i++) {
      let sum = 0;
      let count = 0;
      for (let k = -4; k <= 4; k++) {
        const value = from[i + k * step];
        if (value === undefined || value < 0) continue;
        sum += value;
        count += 1;
      }
      to[i] = count > 0 ? sum / count : -1;
    }
    from = to;
  }
  return from.map((value) => (value < 0 ? 0.7 : value));
}

/**
 * Turns summed light into a picture that can lie on the plain wall. White things come out as a
 * normal see-through picture. Gold ones come out as three grey pictures stacked in one (how bright,
 * how solid, how shaded), so the app can give them each event's own gold.
 */
function develop({ body, wall }, width, height, passes, gold) {
  const open = wallLevel();
  const out = new OffscreenCanvas(width, gold ? height * 3 : height);
  const pen = out.getContext('2d');
  const image = pen.createImageData(out.width, out.height);
  const shades = smoothShade(
    Float32Array.from({ length: width * height }, (_, pixel) => {
      const i = pixel * 4;
      if (wall[i + 3] < 1) return -1;
      const ratio = Math.min(1, wall[i] / wall[i + 3] / open);
      return 1 - toSrgb(ratio * 0.05) / toSrgb(0.05);
    }),
    width,
  );
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = ((height - 1 - y) * width + x) * 4;
      const cover = body[i + 3] / passes;
      // Below this it is only the tracer's own unevenness, and the wall counts as open.
      const edge = Math.min(1, Math.min(x, y, width - 1 - x, height - 1 - y) / SHADOW_FADE);
      const shade = (Math.max(0, shades[i / 4] - 0.02) / 0.98) * edge * edge * (3 - 2 * edge);
      const lit = [0, 1, 2].map((c) => (body[i + 3] > 0 ? body[i + c] / body[i + 3] : 0) * LIGHT.exposure);
      const to = (y * width + x) * 4;
      if (gold) {
        const level = lit[0] * 0.33 + lit[1] * 0.34 + lit[2] * 0.33;
        [Math.sqrt(Math.min(level, 4) / 4), cover, shade].forEach((value, plane) => {
          const p = to + plane * width * height * 4;
          image.data.fill(Math.round(value * 255), p, p + 3);
          image.data[p + 3] = 255;
        });
        continue;
      }
      const alpha = cover + (1 - cover) * shade;
      lit.forEach((value, c) => (image.data[to + c] = alpha > 0 ? (toSrgb(shoulder(value)) * 255 * cover) / alpha : 0));
      image.data[to + 3] = Math.round(alpha * 85) * 3;
    }
  }
  pen.putImageData(image, 0, 0);
  return out;
}
