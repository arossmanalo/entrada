import { CAMERA, SUN_Z } from './views';
import { CAP_SHARE } from './glyphField';

const float = (value: number) => value.toFixed(4);

export const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`;

/**
 * The set itself, worked out directly rather than traced: a sun disc, gold rays standing just
 * off the back wall, the studio lights in front that the metal mirrors, and a polished floor.
 * The live picture and the numerals' reflections both read it, so they always agree.
 */
const SET = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 uMetal;
uniform vec4 uSun;      // centre x, y, radius, and how far the rays reach
uniform vec2 uLevels;   // the room and its rays, then the sun
uniform float uTurn;    // how far the rays have turned
uniform float uLit;     // the share of rays still lit, from the left-hand horizon round
uniform float uFlare;   // seconds since the last flare
const vec3 EYE = vec3(0., ${float(CAMERA.y)}, ${float(CAMERA.z)});
const float RAY_Z = -2.8;
const float WALL_Z = -3.6;
const float RAYS = 28.;
const float TAU = 6.2831853;

vec3 metal(float power) { return pow(uMetal, vec3(power)); }

vec3 lookAlong(vec2 uv) {
  vec3 f = normalize(vec3(0., ${float(CAMERA.lookY - CAMERA.y)}, ${float(-CAMERA.z)}));
  vec3 right = normalize(cross(f, vec3(0., 1., 0.)));
  return normalize(f * ${float(CAMERA.focal)} + right * uv.x + cross(right, f) * uv.y);
}

vec3 studio(vec3 d) {
  vec3 light = .12 * metal(.75) * mix(.45, 1., smoothstep(-.2, .9, d.y));
  light += smoothstep(.80, .93, d.y) * smoothstep(.2, -.6, abs(d.x) - .55) * vec3(2.6, 2.1, 1.5);
  float front = smoothstep(.05, .40, d.z) * mix(.55, 1.25, smoothstep(-.25, .45, d.y))
    * smoothstep(1., .6, d.y);
  light += front * 2.1 * mix(metal(.7), metal(.25), smoothstep(-.6, .5, d.x));
  light += smoothstep(.62, .80, abs(d.x)) * smoothstep(-.12, .2, d.y) * 2.1 * metal(.75);
  return light;
}

// A flare runs outwards along the rays as one bright ring.
float flareAt(float r) {
  float ring = (r - uSun.z - uFlare * 8.) / 1.1;
  return 2.2 * exp(-ring * ring) * exp(-uFlare * .55);
}

// The rays at a point on their plane, with soft being how far a rough mirror smears them.
float rays(vec2 c, float soft, out float lit) {
  float r = length(c);
  float sector = TAU / RAYS;
  float angle = atan(c.x, c.y) + uTurn;
  float id = floor(angle / sector + .5);
  float off = angle - id * sector;
  float inside = .231 * sector * cos(off) * r - abs(sin(off)) * r;
  float mask = smoothstep(-soft, soft, inside);
  mask = mix(mask, .462, smoothstep(.25, .6, soft / (sector * r)));
  mask *= smoothstep(-soft, soft, r - uSun.z - .12) * smoothstep(-soft, soft, uSun.w - r);
  // Each ray goes out whole. The arc above the floor is a little more than half the circle.
  float around = mod(id * sector - uTurn + TAU * .5, TAU) - TAU * .5;
  float share = clamp((around + 1.95) / 3.9, 0., 1.);
  lit = mix(.13, 1., smoothstep(-.02, .02, uLit * 1.04 - share));
  return mask;
}

vec3 rayMetal(vec3 d, float r, float lit) {
  vec3 mirrored = reflect(d, vec3(0., 0., 1.));
  vec3 seen = mix(.10 * metal(1.), studio(mirrored), smoothstep(-.20, .13, mirrored.y));
  return .56 * metal(1.2) * seen * lit * (1. + flareAt(r)) * uLevels.x;
}

vec3 sunLight(float y) {
  float h = (y - uSun.y) / uSun.z * .5 + .5;
  // Turned down, it reddens like a sunset rather than greying.
  vec3 low = mix(vec3(1., .13, .004), vec3(1., .45, .08), uLevels.y);
  vec3 high = mix(vec3(1., .27, .02), vec3(1., .80, .42), uLevels.y);
  return mix(low, high, smoothstep(0., .9, h)) * 3. * uLevels.y
    * (1. + .5 * exp(-uFlare * 1.6));
}

vec3 wallAt(vec2 p) {
  float away = length((p - vec2(uSun.x, uSun.y * .72)) * vec2(.62, .9));
  vec3 glow = mix(.05 * metal(2.2), .16 * metal(2.), exp(-away * away * .085));
  return (glow * mix(.55, 1., smoothstep(0., .5, p.y)) + .004 * metal(1.)) * uLevels.x;
}

// Everything behind the numerals, for a line of sight heading to the back of the stage.
vec3 backdrop(vec3 from, vec3 d, float soft) {
  vec3 wall = from + d * ((WALL_Z - from.z) / d.z);
  vec3 colour = wallAt(wall.xy);
  float lit;

  vec3 disc = from + d * ((${float(SUN_Z)} - from.z) / d.z);
  float sun = smoothstep(-soft, soft, uSun.z - length(disc.xy - uSun.xy));

  // The rays are boards: their sides show, unlit, wherever they are seen at an angle.
  float side = 0.;
  for (int i = 1; i <= 3; i++) {
    vec3 deep = from + d * ((RAY_Z - .06 * float(i) - from.z) / d.z);
    side = max(side, rays(deep.xy - uSun.xy, soft, lit));
  }
  colour = mix(colour, .035 * metal(1.6) * uLevels.x, side);
  colour = mix(colour, sunLight(disc.y), sun);

  vec3 face = from + d * ((RAY_Z - from.z) / d.z);
  float ray = rays(face.xy - uSun.xy, soft, lit);
  return mix(colour, rayMetal(d, length(face.xy - uSun.xy), lit), ray);
}

float mirrorShare(vec3 d) { return .7 * mix(.10, .9, pow(1. - clamp(-d.y, 0., 1.), 4.)); }

vec3 floorMatte() { return .006 * metal(1.) * uLevels.x; }

// What the polished floor shows at p, looking along d, when no numeral is in the way.
vec3 floorMirror(vec3 p, vec3 d) {
  vec3 up = vec3(d.x, -d.y, d.z);
  if (up.z > -.02) return studio(up) * uLevels.x;
  float far = (RAY_Z - p.z) / up.z;
  return backdrop(p, up, .006 + .045 * max(far, 0.));
}

// The whole set as seen from anywhere on it.
vec3 surroundings(vec3 from, vec3 d) {
  if (d.y < -.001) {
    vec3 p = from + d * (from.y / -d.y);
    if (p.z > RAY_Z) {
      return mirrorShare(d) * metal(.5) * floorMirror(p, d) + floorMatte();
    }
  }
  if (d.z > -.02) return studio(d) * uLevels.x;
  return backdrop(from, d, .008);
}
`;

/** The most digits the numerals can have: one per channel of the outline texture. */
export const MAX_DIGITS = 4;

/**
 * Traces light through the solid numerals and adds one sample per pixel to the running total.
 * Odd passes follow the floor's mirror and even ones its matte side, so the live picture can
 * put its own moving reflections back wherever the numerals leave the floor clear.
 */
export const TRACE = `${SET}
uniform sampler2D uGlyphs, uTotal, uTotalShine;
uniform vec4 uRegion;             // the part of the picture traced: left, bottom, width, height
uniform vec2 uSize;
uniform int uPass;
uniform int uDigits;
uniform vec3 uStand[${MAX_DIGITS}];  // each digit's x, z and turn
uniform float uTall;
layout(location = 0) out vec4 total;
layout(location = 1) out vec4 totalShine;

const float HALF_DEPTH = .34;
uint seed;
float random() {
  seed = seed * 747796405u + 2891336453u;
  uint word = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u;
  return float((word >> 22u) ^ word) / 4294967295.;
}
vec3 scatter(vec3 n) {
  float a = TAU * random();
  float z = 2. * random() - 1.;
  return normalize(n * 1.001 + vec3(sqrt(1. - z * z) * vec2(cos(a), sin(a)), z));
}

// Distance to one digit, and whether the nearest part of it is polished or the black inlay.
vec2 digit(vec3 p, int index) {
  vec3 stand = uStand[index];
  p -= vec3(stand.x, 0., stand.y);
  float c = cos(stand.z);
  float s = sin(stand.z);
  p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z) / uTall;
  p.y = p.y / uTall - .5;
  vec2 uv = p.xy * ${float(CAP_SHARE)} + .5;
  vec2 near = clamp(uv, .02, .98);
  float d = texture(uGlyphs, near)[index] + length(uv - near) / ${float(CAP_SHARE)};
  // One groove follows the outline, a little way in from the edge, on the front face only.
  float raised = p.z > 0. ? smoothstep(.0095, .0175, abs(-d - .041)) : 1.;
  const float ROUND = .018;
  vec2 w = vec2(d + ROUND, abs(p.z) - HALF_DEPTH / uTall + ROUND - .014 * raised);
  return vec2((min(max(w.x, w.y), 0.) + length(max(w, 0.)) - ROUND) * uTall, raised);
}
vec2 numerals(vec3 p) {
  vec2 nearest = vec2(1e3, 1.);
  for (int i = 0; i < uDigits; i++) {
    vec2 hit = digit(p, i);
    if (hit.x < nearest.x) nearest = hit;
  }
  return nearest;
}
vec3 facing(vec3 p) {
  vec2 e = vec2(.006, 0.);
  return normalize(vec3(
    numerals(p + e.xyy).x - numerals(p - e.xyy).x,
    numerals(p + e.yxy).x - numerals(p - e.yxy).x,
    numerals(p + e.yyx).x - numerals(p - e.yyx).x));
}
// Steps through the slab the numerals stand in; returns -1 when the line misses them all.
float march(vec3 from, vec3 d, out float raised) {
  vec2 span = (vec2(1.1, -1.4) - from.z) / d.z;
  float t = max(.004, min(span.x, span.y));
  float end = min(max(span.x, span.y), 24.);
  for (int i = 0; i < 90 && t < end; i++) {
    vec2 hit = numerals(from + d * t);
    if (hit.x < .001) { raised = hit.y; return t; }
    t += hit.x * .8;
  }
  return -1.;
}

void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  seed = uint(pixel.x) * 1973u + uint(pixel.y) * 9277u + uint(uPass) * 26699u + 1u;
  random(); random();
  bool mirrorPass = (uPass & 1) == 1;
  vec2 uv = uRegion.xy + (gl_FragCoord.xy + vec2(random(), random()) - .5) / uSize * uRegion.zw;
  vec3 from = EYE;
  vec3 d = lookAlong(uv);
  vec3 colour = vec3(0.);
  vec3 through = vec3(1.);
  float hidden = 0.;
  vec3 shine = vec3(0.);

  float raised;
  float t = march(from, d, raised);
  bool direct = t > 0.;
  if (t < 0. && d.y < 0.) {
    vec3 p = from + d * (from.y / -d.y);
    float share = mirrorShare(d);
    from = p + vec3(0., .003, 0.);
    if (mirrorPass) {
      through = 2. * share * metal(.5);
      d = normalize(vec3(d.x, -d.y, d.z) + .11 * scatter(vec3(0., 1., 0.)) * random());
    } else {
      through = 2. * .035 * metal(1.);
      d = scatter(vec3(0., 1., 0.));
    }
    t = march(from, d, raised);
  }

  if (t > 0.) {
    hidden = 1.;
    for (int bounce = 0; bounce < 5; bounce++) {
      vec3 p = from + d * t;
      vec3 n = facing(p);
      float edge = 1. - clamp(dot(-d, n), 0., 1.);
      if (raised > .5) {
        if (direct && bounce == 0) shine = vec3(n.xy, 1.);
        through *= mix(uMetal, vec3(1.), pow(edge, 5.));
        d = normalize(reflect(d, n) + .16 * scatter(n) * random());
      } else {
        // Black lacquer: a faint mirror, stronger towards its edges.
        colour += through * .0012 * metal(.5);
        through *= .9 * mix(.012, 1., pow(edge, 4.));
        d = normalize(reflect(d, n) + .05 * scatter(n) * random());
      }
      from = p + n * .005;
      t = march(from, d, raised);
      if (t < 0.) {
        colour += through * surroundings(from, d);
        break;
      }
    }
  }
  total = texelFetch(uTotal, pixel, 0) + vec4(min(colour, vec3(12.)), mirrorPass ? hidden : 0.);
  totalShine = texelFetch(uTotalShine, pixel, 0) + vec4(shine, mirrorPass ? 0. : hidden);
}`;

/** Averages the samples so far into the textures the live picture reads. */
export const SETTLE = `#version 300 es
precision highp float;
uniform sampler2D uTotal, uTotalShine;
uniform float uPasses;
layout(location = 0) out vec4 numerals;
layout(location = 1) out vec4 shine;
void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  vec4 weight = vec4(vec3(1.), 2.) / uPasses;
  numerals = texelFetch(uTotal, pixel, 0) * weight;
  shine = texelFetch(uTotalShine, pixel, 0) * weight;
}`;

/** The live picture: the set as it stands this moment, with the finished numerals set into it. */
export const PICTURE = `${SET}
uniform sampler2D uNumerals, uShine;
uniform vec4 uRegion;
uniform vec2 uResolution;
uniform float uNumber;   // how present the numerals are
uniform float uSweep;    // where the travelling highlight stands, left to right
out vec4 picture;

void main() {
  // The composition is a 16:9 picture as large as the screen holds; the set runs on past it.
  float unit = min(uResolution.y, uResolution.x * .5625);
  vec2 uv = (gl_FragCoord.xy - .5 * uResolution) / unit;
  vec3 d = lookAlong(uv);

  vec4 numerals = vec4(0.);
  vec4 shine = vec4(0.);
  vec2 at = (uv - uRegion.xy) / uRegion.zw;
  if (uNumber > 0. && at == clamp(at, 0., 1.)) {
    vec2 rim = smoothstep(vec2(0.), vec2(.06), at) * smoothstep(vec2(0.), vec2(.06), 1. - at);
    float here = uNumber * rim.x * mix(1., rim.y, step(.5, at.y));
    numerals = texture(uNumerals, at) * here;
    shine = texture(uShine, at) * here;
  }

  vec3 colour;
  vec3 p = EYE + d * (EYE.y / max(-d.y, 1e-4));
  if (d.y < 0. && p.z > RAY_Z) {
    colour = mirrorShare(d) * metal(.5) * floorMirror(p, d) * (1. - numerals.a)
      + floorMatte() * (1. - shine.a);
    d.y = -d.y;
  } else {
    colour = backdrop(EYE, d, unit > 0. ? 7.7 / unit : .008) * (1. - numerals.a);
  }
  colour += numerals.rgb;
  // The floor falls into shade towards the front, where the words along the foot are read.
  colour *= mix(1., .34, smoothstep(-.13, -.40, uv.y));

  if (shine.z > .001) {
    vec3 n = vec3(shine.xy / shine.z, 0.);
    n.z = sqrt(max(0., 1. - dot(n.xy, n.xy)));
    vec3 mirrored = reflect(d, n);
    float band = (mirrored.x + mirrored.y * .35 - uSweep) / .07;
    colour += shine.z * uMetal * (1.5 * exp(-band * band) + .8 * exp(-uFlare * 1.8));
  }

  // Film-like: bright light rolls off towards white but keeps most of its hue.
  colour *= .92;
  float peak = max(max(colour.r, colour.g), max(colour.b, 1e-5));
  colour = mix(1. - exp(-colour), colour / peak * (1. - exp(-peak)), .55);
  colour = pow(colour, vec3(1. / 2.2));
  vec2 fromMiddle = gl_FragCoord.xy / uResolution - .5;
  colour *= 1. - .2 * dot(fromMiddle, fromMiddle);
  // A grain finer than one step of brightness, so a projector shows no bands.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9, 78.2))) * 43758.5) - .5;
  picture = vec4(colour + grain / 255., 1.);
}`;
