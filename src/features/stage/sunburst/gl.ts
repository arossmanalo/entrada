/** The few WebGL2 steps the sunburst repeats, with every failure turned into null. */

export interface Shader {
  use: () => void;
  /** Whether the graphics card has finished preparing it; asking never holds up the page. */
  ready: () => boolean;
  uniform: (name: string) => WebGLUniformLocation | null;
  dispose: () => void;
}

const CORNER = 0;

export function createShader(gl: WebGL2RenderingContext, vertex: string, fragment: string): Shader | null {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.bindAttribLocation(program, CORNER, 'corner');
  gl.linkProgram(program);

  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  let linked: boolean | null = null;
  const locations = new Map<string, WebGLUniformLocation | null>();
  return {
    use: () => gl.useProgram(program),
    ready: () => {
      if (linked !== null) return linked;
      if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return false;
      linked = Boolean(gl.getProgramParameter(program, gl.LINK_STATUS));
      if (!linked && !gl.isContextLost()) {
        console.error('The sunburst could not be prepared:', gl.getProgramInfoLog(program));
      }
      return linked;
    },
    uniform: (name) => {
      const known = locations.get(name);
      if (known !== undefined) return known;
      const location = gl.getUniformLocation(program, name);
      locations.set(name, location);
      return location;
    },
    dispose: () => gl.deleteProgram(program),
  };
}

/** One triangle that covers the screen; every pass draws it. */
export function createScreen(gl: WebGL2RenderingContext): () => void {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(CORNER);
  gl.vertexAttribPointer(CORNER, 2, gl.FLOAT, false, 0, 0);
  return () => gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function plainTexture(gl: WebGL2RenderingContext, filter: number): WebGLTexture | null {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

/** A pair of textures drawn to together. */
export interface Target {
  width: number;
  height: number;
  first: WebGLTexture;
  second: WebGLTexture;
  bind: () => void;
  dispose: () => void;
}

export function createTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  precision: 'full' | 'half',
): Target | null {
  const format = precision === 'full' ? gl.RGBA32F : gl.RGBA16F;
  const frame = gl.createFramebuffer();
  const make = (attachment: number) => {
    const texture = plainTexture(gl, precision === 'full' ? gl.NEAREST : gl.LINEAR);
    if (!texture) return null;
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, texture, 0);
    return texture;
  };
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  const first = make(gl.COLOR_ATTACHMENT0);
  const second = make(gl.COLOR_ATTACHMENT1);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  const dispose = () => {
    gl.deleteFramebuffer(frame);
    gl.deleteTexture(first);
    gl.deleteTexture(second);
  };
  if (!first || !second || !complete) {
    dispose();
    return null;
  }
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return {
    width,
    height,
    first,
    second,
    bind: () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.viewport(0, 0, width, height);
    },
    dispose,
  };
}

/** A square four-channel texture of plain numbers, read between its points. */
export function createField(gl: WebGL2RenderingContext, size: number, data: Float32Array): WebGLTexture | null {
  const texture = plainTexture(gl, gl.LINEAR);
  // Without the extension only half precision can be read between points.
  const format = gl.getExtension('OES_texture_float_linear') ? gl.RGBA32F : gl.RGBA16F;
  gl.texImage2D(gl.TEXTURE_2D, 0, format, size, size, 0, gl.RGBA, gl.FLOAT, data);
  return texture;
}

export function bindTexture(
  gl: WebGL2RenderingContext,
  shader: Shader,
  name: string,
  unit: number,
  texture: WebGLTexture | null,
): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.uniform1i(shader.uniform(name), unit);
}
