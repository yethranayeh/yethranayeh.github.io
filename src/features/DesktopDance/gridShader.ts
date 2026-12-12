import type { DanceMode } from "./cellMap";
import { attack, motionRange, release, stagger, type DanceFrame } from "./motion";

type CellMap = { width: number; height: number; pixels: Uint8Array };

type GridShader = {
  setScene(source: HTMLCanvasElement): void;
  setCellMap(map: CellMap, cssWidth: number, cssHeight: number): void;
  draw(frame: DanceFrame): void;
  dispose(): void;
};

const vertexSource = `#version 300 es
out vec2 uv;

void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
  uv = vec2(corner.x, 1.0 - corner.y);
}`;

const fragmentSource = `#version 300 es
precision highp float;

uniform sampler2D scene;
uniform sampler2D cellMap;
uniform vec2 viewport;
uniform vec3 bands;
uniform vec2 beats;
uniform vec4 motion;
uniform float intensity;

in vec2 uv;
out vec4 color;

float pulse(float beat, float delay) {
  float age = beat - delay;
  return smoothstep(0.0, ${attack}, age) *
    (1.0 - smoothstep(${attack}, ${release}, age));
}

void main() {
  vec4 cell = texture(cellMap, uv);
  float code = round(cell.b * 255.0);
  color = vec4(0.0);
  if (code == 0.0 || cell.a == 0.0) {
    return;
  }

  bool isWindow = code >= 128.0;
  float seed = (code - (isWindow ? 128.0 : 1.0)) / 126.0;
  float delay = seed * ${stagger};
  float body = isWindow ? dot(bands, vec3(0.72, 0.28, 0.0)) : dot(bands, vec3(0.45, 0.4, 0.15));
  float lift = max(pulse(beats.x, delay), pulse(beats.y, delay));
  float amount = intensity * min(1.0, smoothstep(0.08, 0.75, body) * 0.32 + lift * 0.82);
  if (amount < 0.008) {
    return;
  }

  vec2 local = cell.rg * 2.0 - 1.0;
  float flex = isWindow ? motion.w : motion.z;
  float crest = 1.0 - local.x * local.x;
  vec2 offset = vec2(
    (0.5 - seed) * (1.0 + local.y * flex * 0.4),
    (isWindow ? motion.y : motion.x) + flex * (crest * 0.45 - local.y * 0.25)
  );
  vec4 sampleColor = texture(scene, uv + (offset * amount * cell.a) / viewport);
  float alpha = cell.a * sampleColor.a;
  color = vec4(sampleColor.rgb * alpha, alpha);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) {
    return null;
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = vertex && fragment ? gl.createProgram() : null;
  if (program && vertex && fragment) {
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.detachShader(program, vertex);
    gl.detachShader(program, fragment);
  }
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (program && !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function createTexture(gl: WebGL2RenderingContext, unit: number, filter: number) {
  const texture = gl.createTexture();
  if (!texture) {
    return null;
  }
  gl.activeTexture(unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

export function createGridShader(canvas: HTMLCanvasElement, mode: DanceMode): GridShader | null {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
  });
  if (!gl || gl.isContextLost()) {
    return null;
  }

  const program = createProgram(gl);
  if (!program) {
    return null;
  }
  const sceneTexture = createTexture(gl, gl.TEXTURE0, gl.LINEAR);
  const mapTexture = createTexture(gl, gl.TEXTURE1, gl.NEAREST);
  if (!sceneTexture || !mapTexture) {
    gl.deleteTexture(sceneTexture);
    gl.deleteTexture(mapTexture);
    gl.deleteProgram(program);
    return null;
  }

  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, "scene"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "cellMap"), 1);
  const viewportLocation = gl.getUniformLocation(program, "viewport");
  const bandsLocation = gl.getUniformLocation(program, "bands");
  const beatsLocation = gl.getUniformLocation(program, "beats");
  const intensityLocation = gl.getUniformLocation(program, "intensity");
  const range = motionRange(mode);
  gl.uniform4f(
    gl.getUniformLocation(program, "motion"),
    range.iconLift,
    range.windowLift,
    range.iconBend,
    range.windowBend,
  );
  gl.clearColor(0, 0, 0, 0);

  let sceneWidth = 0;
  let sceneHeight = 0;
  let mapWidth = 0;
  let mapHeight = 0;
  let disposed = false;

  return {
    setScene(source) {
      if (disposed) {
        return;
      }
      gl.activeTexture(gl.TEXTURE0);
      if (sceneWidth === source.width && sceneHeight === source.height) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        sceneWidth = source.width;
        sceneHeight = source.height;
      }
    },
    setCellMap({ width, height, pixels }, cssWidth, cssHeight) {
      if (disposed) {
        return;
      }
      gl.uniform2f(viewportLocation, cssWidth, cssHeight);
      gl.activeTexture(gl.TEXTURE1);
      if (mapWidth === width && mapHeight === height) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      } else {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          width,
          height,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixels,
        );
        mapWidth = width;
        mapHeight = height;
      }
    },
    draw(frame) {
      if (disposed) {
        return;
      }
      if (sceneWidth === 0 || mapWidth === 0 || frame.intensity <= 0) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        return;
      }
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      gl.viewport(0, 0, width, height);
      gl.uniform3f(bandsLocation, ...frame.bands);
      gl.uniform2f(beatsLocation, ...frame.beats);
      gl.uniform1f(intensityLocation, Math.min(1, frame.intensity));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(null);
      gl.deleteTexture(sceneTexture);
      gl.deleteTexture(mapTexture);
      gl.deleteProgram(program);
    },
  };
}
