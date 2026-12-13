import { createProgram, createTexture } from "@/utils/webgl";

import type { createCellMap, DanceMode } from "./cellMap";
import type { IconAtlas } from "./iconAtlas";
import { createIconShader } from "./iconShader";
import { membraneShader } from "./membraneShader";
import { motionRange, type DanceFrame } from "./motion";

type CellMap = ReturnType<typeof createCellMap>;

type GridShader = {
  setScene(source: HTMLCanvasElement): void;
  setIconAtlas(source: HTMLCanvasElement, atlas: IconAtlas): void;
  setCellMap(map: CellMap, cssWidth: number, cssHeight: number, background: string): void;
  setOcclusion(mask: HTMLCanvasElement, shadows: HTMLCanvasElement): void;
  draw(frame: DanceFrame, inspectMask: boolean): boolean;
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
uniform sampler2D iconLayer;
uniform vec2 viewport;
uniform vec3 backdrop;
uniform vec4 lift;
uniform vec2 windowMotion;
uniform float edgeColorLimit;
uniform float chroma;
uniform bool inspectMask;
uniform bool composeIcons;

in vec2 uv;
out vec4 color;

${membraneShader}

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
  vec4 shadow = texture(windowShadows, uv);
  vec4 icons = composeIcons ? texture(iconLayer, vec2(uv.x, 1.0 - uv.y)) : vec4(0.0);
  vec4 overlay = inspectMask ? maskOverlay(covered, shadow.a, max(cell.a, icons.a)) : vec4(0.0);
  color = overlay;
  if (visible <= 0.0) {
    return;
  }

  // Where no warped window is drawn, the live window still sits in front of the icons.
  vec4 exposedIcons = vec4(0.0);
  if (icons.a > 0.0) {
    float exposed = (1.0 - texture(scene, uv).a) * visible;
    exposedIcons = vec4(shadow.rgb * icons.a + icons.rgb * (1.0 - shadow.a), icons.a) * exposed;
  }
  color = overlay + exposedIcons * (1.0 - overlay.a);
  if (code < 128.0 || cell.a == 0.0) {
    return;
  }

  float seed = (code - 128.0) / 126.0;
  float rise = lift[min(3, int(seed * 4.0))];
  float wave = dot(waveStrengths, vec4(1.0));
  if (rise + body + wave + chroma == 0.0) {
    return;
  }

  vec2 local = cell.rg * 2.0 - 1.0;
  vec2 slope = membraneSlope(local, seed);
  vec2 offset = slope * windowMotion.y + vec2((0.5 - seed) * rise, windowMotion.x * rise);
  vec2 at = uv + offset * cell.a / viewport;
  vec4 sampleColor = texture(scene, at);

  if (chroma > 0.0) {
    // Refraction separates the sampled edges. Flat areas keep their color.
    vec2 fringe = vec2(1.0, mix(-0.20, 0.35, seed)) * chroma * edgeColorLimit * cell.a / viewport;
    vec4 red = texture(scene, at + fringe);
    vec4 blue = texture(scene, at - fringe);
    sampleColor = vec4(red.r, sampleColor.g, blue.b, max(sampleColor.a, max(red.a, blue.a)));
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

  if (composeIcons) {
    // The pair of transparent captures lets a moving window reveal the icon underneath.
    vec3 desktop = icons.rgb + backdrop * (1.0 - icons.a);
    sampleColor = vec4(sampleColor.rgb + desktop * (1.0 - sampleColor.a), 1.0);
  }
  sampleColor.rgb = shadow.rgb + sampleColor.rgb * (1.0 - shadow.a);
  float alpha = cell.a * sampleColor.a * visible;
  color = overlay + (vec4(sampleColor.rgb * alpha, alpha) + exposedIcons * (1.0 - cell.a)) *
    (1.0 - overlay.a);
}`;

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

  const program = createProgram(gl, vertexSource, fragmentSource);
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
  const icons = mode === "windows" ? null : createIconShader(gl, mode);
  if (mode !== "windows" && !icons) {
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
  const iconLayerLocation = gl.getUniformLocation(program, "iconLayer");
  const composeLocation = gl.getUniformLocation(program, "composeIcons");
  const phasesLocation = gl.getUniformLocation(program, "wavePhases");
  const wavesLocation = gl.getUniformLocation(program, "waveStrengths");
  const bodyLocation = gl.getUniformLocation(program, "body");
  const chromaLocation = gl.getUniformLocation(program, "chroma");
  const timeLocation = gl.getUniformLocation(program, "time");
  const inspectMaskLocation = gl.getUniformLocation(program, "inspectMask");
  gl.uniform1f(gl.getUniformLocation(program, "edgeColorLimit"), mode === "subtle" ? 0.9 : 1.8);
  const range = motionRange(mode);
  gl.uniform2f(gl.getUniformLocation(program, "windowMotion"), range.windowLift, range.windowBend);
  gl.clearColor(0, 0, 0, 0);

  let sceneWidth = 0;
  let sceneHeight = 0;
  let mapWidth = 0;
  let mapHeight = 0;
  let stageWidth = 0;
  let stageHeight = 0;
  let disposed = false;

  return {
    setScene(source) {
      if (disposed) {
        return;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      if (sceneWidth === source.width && sceneHeight === source.height) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        sceneWidth = source.width;
        sceneHeight = source.height;
      }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    },
    setIconAtlas(source, atlas) {
      if (!disposed) {
        icons?.setAtlas(source, atlas);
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
    setCellMap({ width, height, pixels }, cssWidth, cssHeight, background) {
      if (disposed) {
        return;
      }
      gl.uniform2f(viewportLocation, cssWidth, cssHeight);
      stageWidth = cssWidth;
      stageHeight = cssHeight;
      const [red = 0, green = 0, blue = 0] = background.match(/[\d.]+/g) ?? [];
      gl.uniform3f(backdropLocation, Number(red) / 255, Number(green) / 255, Number(blue) / 255);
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
        return false;
      }
      if (sceneWidth === 0 || mapWidth === 0) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        return false;
      }
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      const active =
        frame.body > 0 ||
        frame.color > 0 ||
        frame.depth.approach > 0.008 ||
        frame.depth.retreat > 0.008 ||
        frame.waveStrengths.some((value) => value > 0) ||
        frame.iconLift.some((value) => value > 0) ||
        frame.lift.some((value) => value > 0);
      const compose = !!(active && icons?.draw(frame, width, height, stageWidth, stageHeight));
      gl.useProgram(program);
      gl.viewport(0, 0, width, height);
      gl.uniform1i(iconLayerLocation, compose ? 4 : 0);
      gl.uniform1i(composeLocation, compose ? 1 : 0);
      gl.uniform4f(liftLocation, ...frame.lift);
      gl.uniform4f(phasesLocation, ...frame.wavePhases);
      gl.uniform4f(wavesLocation, ...frame.waveStrengths);
      gl.uniform1f(bodyLocation, frame.body);
      gl.uniform1f(chromaLocation, frame.color);
      gl.uniform1f(timeLocation, frame.time);
      gl.uniform1i(inspectMaskLocation, inspectMask ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return compose;
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(null);
      icons?.dispose();
      textures.forEach((texture) => gl.deleteTexture(texture));
      gl.deleteProgram(program);
    },
  };
}
