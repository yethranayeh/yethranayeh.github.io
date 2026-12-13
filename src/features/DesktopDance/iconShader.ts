import { createProgram, createTexture } from "@/utils/webgl";

import { regionSeedCode, type DanceMode } from "./cellMap";
import type { IconAtlas } from "./iconAtlas";
import { membraneShader } from "./membraneShader";
import { iconDepthScale, motionRange, type DanceFrame } from "./motion";

const vertexSource = `#version 300 es
uniform vec2 viewport;
uniform vec4 sprite;
uniform vec2 shift;
uniform float scale;
uniform float padding;
out vec2 local;

void main() {
  vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) - 0.5;
  vec2 size = sprite.zw * scale;
  vec2 offset = corner * (size + padding * 2.0);
  vec2 screen = sprite.xy + sprite.zw * 0.5 + shift + offset;
  local = offset / size + 0.5;
  gl_Position = vec4(screen / viewport * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;
uniform sampler2D atlas;
uniform vec4 tile;
uniform vec2 spriteSize;
uniform float seed;
uniform float flex;
uniform float chroma;
uniform float edgeColorLimit;
in vec2 local;
out vec4 color;

${membraneShader}

vec4 sampleTile(vec2 point) {
  if (any(lessThan(point, vec2(0.0))) || any(greaterThan(point, vec2(1.0)))) {
    return vec4(0.0);
  }
  return texture(atlas, tile.xy + point * tile.zw);
}

void main() {
  vec2 surfacePoint = clamp(local, vec2(0.0), vec2(1.0)) * 2.0 - 1.0;
  vec2 slope = membraneSlope(surfacePoint, seed);
  vec2 at = local + slope * flex / spriteSize;
  color = sampleTile(at);
  if (chroma > 0.0) {
    vec2 fringe = vec2(1.0, mix(-0.2, 0.35, seed)) * chroma * edgeColorLimit / spriteSize;
    vec4 red = sampleTile(at + fringe);
    vec4 blue = sampleTile(at - fringe);
    color = vec4(red.r, color.g, blue.b, max(color.a, max(red.a, blue.a)));
  }
  vec3 light = normalize(vec3(-0.45, -0.55, 1.0));
  float relief = clamp(dot(normalize(vec3(-slope, 1.0)), light) - light.z, -0.4, 0.24);
  color.rgb = min(vec3(color.a), color.rgb * (1.0 + relief * 0.36));
}`;

export function createIconShader(gl: WebGL2RenderingContext, mode: DanceMode) {
  const program = createProgram(gl, vertexSource, fragmentSource);
  const atlasTexture = createTexture(gl, gl.TEXTURE5, gl.LINEAR);
  const layerTexture = createTexture(gl, gl.TEXTURE4, gl.NEAREST);
  const framebuffer = gl.createFramebuffer();
  if (!program || !atlasTexture || !layerTexture || !framebuffer) {
    gl.deleteProgram(program);
    gl.deleteTexture(atlasTexture);
    gl.deleteTexture(layerTexture);
    gl.deleteFramebuffer(framebuffer);
    return null;
  }

  gl.useProgram(program);
  const range = motionRange(mode);
  const colorLimit = mode === "subtle" ? 0.9 : 1.8;
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const viewport = uniform("viewport");
  const sprite = uniform("sprite");
  const tile = uniform("tile");
  const shift = uniform("shift");
  const scale = uniform("scale");
  const spriteSize = uniform("spriteSize");
  const seed = uniform("seed");
  const wavePhases = uniform("wavePhases");
  const waveStrengths = uniform("waveStrengths");
  const body = uniform("body");
  const chroma = uniform("chroma");
  const time = uniform("time");
  gl.uniform1i(uniform("atlas"), 5);
  gl.uniform1f(uniform("flex"), range.iconBend);
  gl.uniform1f(uniform("padding"), range.iconBend + colorLimit + 1);
  gl.uniform1f(uniform("edgeColorLimit"), colorLimit);

  let width = 0;
  let height = 0;
  let entries: {
    bounds: IconAtlas["tiles"][number]["bounds"];
    uv: [number, number, number, number];
    seed: number;
  }[] = [];

  return {
    setAtlas(canvas: HTMLCanvasElement, { width, height, tiles }: IconAtlas) {
      entries = tiles.map(({ bounds, source }) => ({
        bounds,
        uv: [source.x / width, source.y / height, source.width / width, source.height / height],
        seed: regionSeedCode(bounds.element.dataset.desktopIcon ?? "") / 126,
      }));
      gl.activeTexture(gl.TEXTURE5);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    },
    draw(
      frame: DanceFrame,
      pixelWidth: number,
      pixelHeight: number,
      cssWidth: number,
      cssHeight: number,
    ) {
      if (entries.length === 0) {
        return false;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      if (width !== pixelWidth || height !== pixelHeight) {
        width = pixelWidth;
        height = pixelHeight;
        gl.activeTexture(gl.TEXTURE4);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA8,
          width,
          height,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null,
        );
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          gl.TEXTURE_2D,
          layerTexture,
          0,
        );
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          throw new Error("AVS icon layer is incomplete");
        }
      }
      gl.useProgram(program);
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(viewport, cssWidth, cssHeight);
      gl.uniform4f(wavePhases, ...frame.wavePhases);
      gl.uniform4f(waveStrengths, ...frame.waveStrengths);
      gl.uniform1f(body, frame.body);
      gl.uniform1f(chroma, frame.color);
      gl.uniform1f(time, frame.time);
      for (let index = 0; index < entries.length; index += 1) {
        const { bounds, uv, seed: value } = entries[index];
        const depth = iconDepthScale(index, frame.depth, range.iconDepth);
        const lift = frame.iconLift[index];
        gl.uniform4f(sprite, bounds.x, bounds.y, bounds.width, bounds.height);
        gl.uniform4f(tile, ...uv);
        gl.uniform2f(shift, (value - 0.5) * lift, -range.iconLift * lift);
        gl.uniform1f(scale, depth);
        gl.uniform2f(spriteSize, bounds.width * depth, bounds.height * depth);
        gl.uniform1f(seed, value);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return true;
    },
    dispose() {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteTexture(atlasTexture);
      gl.deleteTexture(layerTexture);
      gl.deleteProgram(program);
    },
  };
}
