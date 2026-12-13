import { MAX_ICON_SLOTS, regionSeedCode, type createCellMap, type DanceMode } from "./cellMap";
import { motionRange, type DanceFrame } from "./motion";

type CellMap = ReturnType<typeof createCellMap>;

type GridShader = {
  setScene(source: HTMLCanvasElement): void;
  setCellMap(map: CellMap, cssWidth: number, cssHeight: number, background: string): void;
  setOcclusion(mask: HTMLCanvasElement, shadows: HTMLCanvasElement): void;
  draw(frame: DanceFrame, inspectMask: boolean): void;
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
uniform sampler2D occlusion;
uniform sampler2D windowShadows;
uniform vec2 viewport;
uniform vec3 backdrop;
uniform vec4 lift;
uniform vec2 iconMotion[${MAX_ICON_SLOTS}];
uniform vec4 wavePhases;
uniform vec4 waveStrengths;
uniform vec4 motion;
uniform float edgeColorLimit;
uniform float body;
uniform float chroma;
uniform float time;
uniform bool inspectMask;

in vec2 uv;
out vec4 color;

vec2 membraneSlope(vec2 local, float seed) {
  vec2 slope = vec2(0.0);
  if (body > 0.0) {
    vec2 center = vec2(0.35 * sin(time * 1.6 + seed * 2.4), -0.12);
    vec2 point = local - center;
    slope -= 2.8 * point * (body * 0.47 * exp(-1.4 * dot(point, point)));
  }

  // A diagonal crest crosses the horizontal chrome as well as the contents.
  vec2 travel = normalize(vec2(1.0, mix(0.55, 0.9, seed)));
  vec2 across = vec2(-travel.y, travel.x);
  float span = dot(local, travel);
  float flank = dot(local, across) + 0.12;
  for (int i = 0; i < 4; i++) {
    if (waveStrengths[i] <= 0.0) {
      continue;
    }
    float leadingEdge = mix(-1.72, 1.72, wavePhases[i]);
    float distanceToCrest = span - leadingEdge;
    float height = waveStrengths[i] *
      exp(-7.0 * distanceToCrest * distanceToCrest - 1.25 * flank * flank);
    slope -= height * (14.0 * distanceToCrest * travel + 2.5 * flank * across);
  }
  return slope / (2.1 + length(slope));
}

vec4 maskOverlay(float covered, float shadow, float motionCoverage) {
  float visible = 1.0 - covered;
  float motionAlpha = motionCoverage * visible * 0.25;
  vec4 overlay = vec4(vec3(0.49, 0.89, 0.54) * motionAlpha, motionAlpha);

  // Hatch the shadow over motion coverage so even its faint tail cannot hide the green.
  float diagonal = dot(uv, viewport);
  float stripe = abs(mod(diagonal + 4.0, 8.0) - 4.0);
  float hatch = 1.0 - smoothstep(0.5, 1.5, stripe);
  float shadowAlpha = min(shadow * 2.4, 0.55) * visible * hatch;
  overlay = vec4(vec3(1.0, 0.67, 0.25) * shadowAlpha, shadowAlpha) +
    overlay * (1.0 - shadowAlpha);

  float edge = clamp(fwidth(covered), 0.0, 1.0);
  float protectionAlpha = max(covered * 0.30, edge * 0.95);
  return vec4(vec3(0.24, 0.83, 1.0) * protectionAlpha, protectionAlpha) +
    overlay * (1.0 - protectionAlpha);
}

void main() {
  vec4 cell = texture(cellMap, uv);
  float code = round(cell.b * 255.0);
  float covered = texture(occlusion, uv).a;
  float visible = 1.0 - covered;
  vec4 overlay = inspectMask ? maskOverlay(covered, texture(windowShadows, uv).a, cell.a) : vec4(0.0);
  color = overlay;
  if (code == 0.0 || cell.a == 0.0 || visible <= 0.0) {
    return;
  }

  bool isWindow = code >= 128.0;
  float seed;
  float rise;
  if (isWindow) {
    seed = (code - 128.0) / 126.0;
    rise = lift[min(3, int(seed * 4.0))];
  } else {
    vec2 icon = iconMotion[int(code) - 1];
    seed = icon.x;
    rise = icon.y;
  }
  float wave = dot(waveStrengths, vec4(1.0));
  if (rise + body + wave + chroma == 0.0) {
    return;
  }

  vec2 local = cell.rg * 2.0 - 1.0;
  vec2 slope = membraneSlope(local, seed);
  float flex = isWindow ? motion.w : motion.z;
  vec2 offset = slope * flex + vec2((0.5 - seed) * rise, (isWindow ? motion.y : motion.x) * rise);
  vec2 at = uv + offset * cell.a / viewport;
  vec4 sampleColor = texture(scene, at);

  if (chroma > 0.0) {
    // Refraction separates the sampled edges. Flat areas keep their color.
    vec2 fringe = vec2(1.0, mix(-0.20, 0.35, seed)) * chroma * edgeColorLimit * cell.a / viewport;
    sampleColor.r = texture(scene, at + fringe).r;
    sampleColor.b = texture(scene, at - fringe).b;
  }

  if (body + wave > 0.0) {
    vec3 surface = normalize(vec3(-slope, 1.0));
    vec3 light = normalize(vec3(-0.45, -0.55, 1.0));
    float relief = clamp(dot(surface, light) - light.z, -0.4, 0.24);
    float material = smoothstep(0.02, 0.18, distance(sampleColor.rgb, backdrop));
    // Keep relief on the surface, even where the motion map pads an overlapping window.
    float interior = 1.0 - smoothstep(0.82, 1.0, max(abs(local.x), abs(local.y)));
    // The light and the compression use the same slope.
    sampleColor.rgb = clamp(sampleColor.rgb * (1.0 + relief * material * interior * 0.36), 0.0, 1.0);
  }

  // Shadows stay in screen space while the desktop moves underneath them.
  vec4 shadow = texture(windowShadows, uv);
  sampleColor.rgb = shadow.rgb + sampleColor.rgb * (1.0 - shadow.a);
  float alpha = cell.a * sampleColor.a * visible;
  color = overlay + vec4(sampleColor.rgb * alpha, alpha) * (1.0 - overlay.a);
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
  const maskTexture = createTexture(gl, gl.TEXTURE2, gl.NEAREST);
  const shadowTexture = createTexture(gl, gl.TEXTURE3, gl.LINEAR);
  const textures = [sceneTexture, mapTexture, maskTexture, shadowTexture];
  if (textures.some((texture) => !texture)) {
    textures.forEach((texture) => gl.deleteTexture(texture));
    gl.deleteProgram(program);
    return null;
  }

  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, "scene"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "cellMap"), 1);
  gl.uniform1i(gl.getUniformLocation(program, "occlusion"), 2);
  gl.uniform1i(gl.getUniformLocation(program, "windowShadows"), 3);
  const viewportLocation = gl.getUniformLocation(program, "viewport");
  const backdropLocation = gl.getUniformLocation(program, "backdrop");
  const liftLocation = gl.getUniformLocation(program, "lift");
  const iconMotionLocation = gl.getUniformLocation(program, "iconMotion[0]");
  const phasesLocation = gl.getUniformLocation(program, "wavePhases");
  const wavesLocation = gl.getUniformLocation(program, "waveStrengths");
  const bodyLocation = gl.getUniformLocation(program, "body");
  const chromaLocation = gl.getUniformLocation(program, "chroma");
  const timeLocation = gl.getUniformLocation(program, "time");
  const inspectMaskLocation = gl.getUniformLocation(program, "inspectMask");
  gl.uniform1f(gl.getUniformLocation(program, "edgeColorLimit"), mode === "subtle" ? 0.9 : 1.8);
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
  let iconCount = 0;
  const iconMotion = new Float32Array(MAX_ICON_SLOTS * 2);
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
    setOcclusion(mask, shadows) {
      if (disposed) {
        return;
      }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
      gl.activeTexture(gl.TEXTURE3);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shadows);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    },
    setCellMap({ width, height, pixels, iconIds }, cssWidth, cssHeight, background) {
      if (disposed) {
        return;
      }
      gl.uniform2f(viewportLocation, cssWidth, cssHeight);
      const [red = 0, green = 0, blue = 0] = background.match(/[\d.]+/g) ?? [];
      gl.uniform3f(backdropLocation, Number(red) / 255, Number(green) / 255, Number(blue) / 255);
      iconCount = iconIds.length;
      for (let index = 0; index < iconCount; index += 1) {
        iconMotion[2 * index] = regionSeedCode(iconIds[index]) / 126;
      }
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
    draw(frame, inspectMask) {
      if (disposed) {
        return;
      }
      if (sceneWidth === 0 || mapWidth === 0) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        return;
      }
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      gl.viewport(0, 0, width, height);
      gl.uniform4f(liftLocation, ...frame.lift);
      if (iconCount > 0) {
        for (let index = 0; index < iconCount; index += 1) {
          iconMotion[2 * index + 1] = frame.iconLift[index];
        }
        gl.uniform2fv(iconMotionLocation, iconMotion, 0, iconCount * 2);
      }
      gl.uniform4f(phasesLocation, ...frame.wavePhases);
      gl.uniform4f(wavesLocation, ...frame.waveStrengths);
      gl.uniform1f(bodyLocation, frame.body);
      gl.uniform1f(chromaLocation, frame.color);
      gl.uniform1f(timeLocation, frame.time);
      gl.uniform1i(inspectMaskLocation, inspectMask ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(null);
      textures.forEach((texture) => gl.deleteTexture(texture));
      gl.deleteProgram(program);
    },
  };
}
