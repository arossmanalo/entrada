import {
  AmbientLight,
  CustomToneMapping,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderChunk,
  SpotLight,
  Vector2,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { StageDesign } from '../../../../lib/theme/eventTheme';
import type { LinearRgb } from '../../../../lib/theme/metal';
import { CAMERA } from '../../../stage/sunburst/views';
import type { AddCue, Cue } from '../../audio/cues';
import { studioReflections } from './light';
import { LOOKS } from './looks';
import type { Random } from './motion';
import { createSurfaces, type Surfaces } from './surfaces';

/** What a draw is given to play with. */
export interface Draw {
  /** Already chosen by the server; the draw only leads up to it. */
  winner: string;
  /** Other names in the draw, all different, without the winner. May be empty. */
  others: readonly string[];
  /**
   * The draw's full length. The winner should be plain to read about a second before the end; the
   * picture there stays up as the result, so it holds no other name and suits only this draw.
   */
  seconds: number;
  random: Random;
}

/** The clear space for a winner, between the top of the picture and the prize below it. */
const RESULT_MIDDLE = 0.0436;

/** How high a winner should stand at this depth, seen from the stage's own camera. */
export function resultHeight(z: number): number {
  return CAMERA.y + (CAMERA.z - z) * RESULT_MIDDLE;
}

/** The main screen a draw plays on. */
export interface StageStyle {
  design: StageDesign;
  /** The event's colour as the stage's metal. */
  metal: LinearRgb;
}

/** Sets up a draw on the stage and returns what moves it to a given second. */
export type DrawBuilder = (room: Room, draw: Draw) => (time: number) => void;

/** Where a name's plate stands on the stage, and its size. */
export interface Place {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
}

export interface Room {
  /** What the draw's own parts go on. */
  scene: Object3D;
  /** Starts where the stage's own camera stands, so the draw and the sunburst line up. */
  camera: PerspectiveCamera;
  surfaces: Surfaces;
  /** Adds a part to the stage, or to another part, casting and catching shadows. */
  add: (geometry: BufferGeometry, material: Material | Material[], parent?: Object3D) => Mesh;
  group: (parent?: Object3D) => Group;
  /** A softly rounded slab with its own material on the front, and perhaps on the back. */
  slab: (size: { width: number; height: number; depth: number; round?: number }, sides: SlabSides) => Mesh;
  /** Lays the stage's polished floor, so what stands on the stage is mirrored below. */
  floor: () => Object3D;
  /** Brightens or dims everything, 1 being the usual light. */
  dim: (level: number) => void;
  /** Writes down a sound for a second of the draw. Only while the draw is being set up. */
  cue: AddCue;
  /** Says where a name starts out, for the roll call to set it down there. */
  land: (name: string, place: Place) => void;
}

export interface SlabSides {
  edge: Material;
  front: Material;
  back?: Material;
  parent?: Object3D;
}

export interface Theatre {
  room: Room;
  /** Every sound the draw wrote down. */
  cues: readonly Cue[];
  resize: (width: number, height: number, sharpness: number) => void;
  paint: () => void;
  /** Gets the graphics card ready, so the first moving frame doesn't stumble. */
  warmUp: () => void;
  dispose: () => void;
}

/** About as many pixels as the stage itself works out; bigger screens scale up from it. */
const MOST_PIXELS = 1920 * 1080;

/** The stage's own film-like response, so gold here is the same gold as the number's. */
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    color *= .92 * toneMappingExposure;
    float peak = max( max( color.r, color.g ), max( color.b, 1e-5 ) );
    return mix( 1. - exp( -color ), color / peak * ( 1. - exp( -peak ) ), .55 );
  }`,
);

/** The mirror below the stage: soft, faint, and gone towards the front as on the stage. */
const MIRROR = {
  name: 'StageFloor',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 seenAt;
    varying vec3 place;
    void main() {
      seenAt = textureMatrix * vec4( position, 1.0 );
      place = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float strength;
    varying vec4 seenAt;
    varying vec3 place;
    void main() {
      vec2 at = seenAt.xy / seenAt.w;
      vec4 sum = vec4( 0. );
      for ( int i = -2; i <= 2; i ++ ) {
        for ( int j = -2; j <= 2; j ++ ) {
          sum += texture2D( tDiffuse, at + vec2( float( i ) * .0016, float( j ) * .0034 ) );
        }
      }
      sum *= .04 * strength * smoothstep( 5.5, 1.5, place.z );
      gl_FragColor = vec4( CustomToneMapping( sum.rgb ), sum.a );
      #include <colorspace_fragment>
    }`,
};

/** Throws where there is no graphics card to draw with, so a plainer reveal can take over. */
export function openTheatre(canvas: HTMLCanvasElement, { metal, design }: StageStyle): Theatre {
  const look = LOOKS[design];
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: true,
  });
  if (!context) throw new Error('No graphics card to draw with.');
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = CustomToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const studio = studioReflections(renderer, metal, look.dusk);
  const camera = new PerspectiveCamera(34, 16 / 9, 0.1, 80);
  camera.position.set(0, CAMERA.y, CAMERA.z);
  camera.lookAt(0, CAMERA.lookY, 0);

  const surfaces = createSurfaces(metal, look, studio, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  // One big lamp high on the left: it falls away towards the edges, as a follow spot does.
  const key = new SpotLight(surfaces.tint(look.lamp), 3.9, 0, 0.44, 1, 0);
  key.position.set(-4.5, 9, 10.5);
  key.target.position.set(0, 0.9, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 30;
  // The low light behind draws a line along the edges of whatever stands before it.
  const sun = new DirectionalLight(look.rim, 1);
  sun.position.set(0, 1.2, -6);
  const fill = new AmbientLight(surfaces.tint(0.5), 0.12);
  scene.add(key, key.target, sun, fill);

  const cues: Cue[] = [];
  let mirror: Reflector | null = null;
  const size = new Vector2();

  const add: Room['add'] = (geometry, material, parent = scene) => {
    const part = new Mesh(geometry, material);
    part.castShadow = true;
    part.receiveShadow = true;
    parent.add(part);
    return part;
  };

  const room: Room = {
    scene,
    camera,
    surfaces,
    add,
    group: (parent = scene) => {
      const group = new Group();
      parent.add(group);
      return group;
    },
    slab: ({ width, height, depth, round = 0.03 }, { edge, front, back = edge, parent }) => {
      const corner = Math.min(round, depth / 2.01, width / 2.01, height / 2.01);
      const geometry = new RoundedBoxGeometry(width, height, depth, 3, corner);
      return add(geometry, [edge, edge, edge, edge, front, back], parent);
    },
    floor: () => {
      const shader = { ...MIRROR, uniforms: { ...MIRROR.uniforms, strength: { value: look.mirror } } };
      mirror = new Reflector(new PlaneGeometry(40, 16), { shader, multisample: 0, clipBias: 0.002 });
      mirror.rotation.x = -Math.PI / 2;
      mirror.renderOrder = -1;
      if (!Array.isArray(mirror.material)) {
        mirror.material.transparent = true;
        mirror.material.premultipliedAlpha = true;
        mirror.material.depthWrite = false;
      }
      scene.add(mirror);
      return mirror;
    },
    dim: (level) => {
      renderer.toneMappingExposure = level;
    },
    cue: (time, sound, options) => {
      cues.push({ time, sound, ...options });
    },
    // Without a roll call the draw brings its names on by itself.
    land: () => {},
  };

  return {
    room,
    cues,
    resize: (width, height, sharpness) => {
      if (width === 0 || height === 0) return;
      const screen = Math.min(window.devicePixelRatio, 2);
      const most = Math.sqrt(MOST_PIXELS / (width * height));
      renderer.setPixelRatio(Math.min(screen, most) * sharpness);
      renderer.setSize(width, height, false);
      // The composition is the largest 16:9 picture that fits, as on the stage behind.
      const unit = Math.min(height, width * 0.5625);
      camera.aspect = width / height;
      camera.fov = (2 * Math.atan((0.5 * height) / unit / CAMERA.focal) * 180) / Math.PI;
      camera.updateProjectionMatrix();
      renderer.getDrawingBufferSize(size);
      mirror?.getRenderTarget().setSize(Math.round(size.x / 2), Math.round(size.y / 2));
    },
    paint: () => renderer.render(scene, camera),
    warmUp: () => {
      renderer.compile(scene, camera);
      // Pictures that only come on later would otherwise be sent over in the middle of the draw.
      scene.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        for (const material of [part.material].flat()) {
          if (!(material instanceof MeshStandardMaterial)) continue;
          for (const picture of [material.map, material.metalnessMap, material.alphaMap]) {
            if (picture) renderer.initTexture(picture);
          }
        }
      });
      renderer.render(scene, camera);
    },
    dispose: () => {
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
