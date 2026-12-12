type CellMap = { width: number; height: number; pixels: Uint8Array };

type GridFrame = {
  bands: readonly [number, number, number];
  // Beat age and animation time are both in seconds. A negative beat age is idle.
  beat: number;
  intensity: number;
  time: number;
};

type GridShader = {
  setScene(source: HTMLCanvasElement): void;
  setCellMap(map: CellMap): void;
  draw(frame: GridFrame): void;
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
uniform float beat;
uniform float intensity;
uniform float time;

in vec2 uv;
out vec4 color;

void main() {
  vec4 cell = texture(cellMap, uv);
  int band = int(round(cell.r * 255.0));
  int effect = int(round(cell.b * 255.0));
  color = vec4(0.0);
  if (band < 1 || band > 3 || effect < 1 || effect > 6) {
    return;
  }

  float seed = cell.a;
  float breathing = 0.86 + 0.14 * cos(time * 1.9 + seed * 6.283185);
  float level = smoothstep(0.04, 0.85, bands[band - 1]) * breathing;
  float age = beat - mix(0.0, 0.055, seed);
  float envelope = smoothstep(0.0, 0.050, age) *
    (1.0 - smoothstep(0.050, mix(0.23, 0.36, seed), age));
  float amount = clamp(intensity * cell.g * (0.50 * level + 0.75 * envelope), 0.0, 1.0);
  if (amount < 0.001) {
    return;
  }

  vec2 pixel = uv * viewport;
  vec2 position = uv;
  float angle = seed * 6.283185;
  vec2 direction = vec2(cos(angle), sin(angle));

  if (effect == 1) {
    position += direction * (7.0 * amount) / viewport;
  } else if (effect == 2) {
    position = mix(uv, vec2(0.5), 10.0 * amount / max(viewport.x, viewport.y));
  } else if (effect == 5) {
    float row = floor(pixel.y / mix(7.0, 13.0, seed));
    float offset = fract(row * 0.618034 + seed * 9.0) * 2.0 - 1.0;
    position.x += offset * (9.0 * amount) / viewport.x;
  }

  vec4 sampleColor = texture(scene, position);
  if (effect == 3) {
    vec2 separation = direction * (4.0 * amount) / viewport;
    vec4 red = texture(scene, uv + separation);
    vec4 blue = texture(scene, uv - separation);
    sampleColor.r = mix(sampleColor.r, red.r, red.a);
    sampleColor.b = mix(sampleColor.b, blue.b, blue.a);
  } else if (effect == 4) {
    sampleColor.rgb = mix(sampleColor.rgb, vec3(0.78, 0.94, 1.0), 0.26);
  } else if (effect == 6) {
    sampleColor.rgb = mix(sampleColor.rgb, 1.0 - sampleColor.rgb, 0.20 * amount);
  }

  float alpha = min(0.9, amount * 3.0) * sampleColor.a;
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

export function createGridShader(canvas: HTMLCanvasElement): GridShader | null {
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
  const beatLocation = gl.getUniformLocation(program, "beat");
  const intensityLocation = gl.getUniformLocation(program, "intensity");
  const timeLocation = gl.getUniformLocation(program, "time");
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
    setCellMap({ width, height, pixels }) {
      if (disposed) {
        return;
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
      gl.uniform2f(viewportLocation, width, height);
      gl.uniform3f(bandsLocation, ...frame.bands);
      gl.uniform1f(beatLocation, frame.beat);
      gl.uniform1f(intensityLocation, Math.min(1, frame.intensity));
      gl.uniform1f(timeLocation, frame.time);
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
