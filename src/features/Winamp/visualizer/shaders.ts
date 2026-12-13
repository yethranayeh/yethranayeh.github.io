export const vertex = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform float time;
uniform float aspect;
`;

export const plasma = `${fragment}
void main() {
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float drift = time * 0.35;
  vec2 source = vec2(cos(drift * 0.74), sin(drift * 0.91)) * vec2(0.55, 0.22);
  float field = sin(p.x * 4.1 + p.y * 3.2 + drift) * 0.48;
  field += sin(length((p - source) * vec2(1.0, 1.3)) * 8.3 - drift * 1.15) * 0.36;
  field += sin(p.y * 8.0 - p.x * 1.2 + drift * 0.77) * 0.16;
  float fold = field * 0.5 + 0.5;
  vec3 ink = vec3(0.045, 0.042, 0.14);
  vec3 cobalt = vec3(0.20, 0.30, 0.77);
  vec3 orchid = vec3(0.54, 0.24, 0.66);
  vec3 ember = vec3(1.0, 0.64, 0.32);
  vec3 dye = mix(cobalt, orchid, 0.5 + 0.5 * sin(p.x * 1.2 + drift * 0.6));
  vec3 light = mix(ink, dye, smoothstep(0.03, 0.68, fold));
  light = mix(light, ember, pow(fold, 4.4));
  light += vec3(0.085, 0.085, 0.12) * pow(1.0 - abs(fract(fold * 5.0) * 2.0 - 1.0), 9.0);
  color = vec4(light * (1.0 - 0.46 * dot(uv - 0.5, uv - 0.5)), 1.0);
}`;

export const maze = `${fragment}
uniform sampler2D walls;
uniform vec2 camera;
uniform vec2 look;

void main() {
  vec2 p = uv * 2.0 - 1.0;
  vec2 right = vec2(-look.y, look.x);
  vec2 ray = look + right * p.x * clamp(aspect * 0.43, 0.56, 1.08);
  vec2 cell = floor(camera);
  vec2 stepCell = sign(ray);
  vec2 delta = 1.0 / max(abs(ray), vec2(0.0001));
  vec2 side = (0.5 + stepCell * (cell + 0.5 - camera)) * delta;
  float wallDepth = 0.1;
  float shade = 1.0;
  for (int step = 0; step < 32; ++step) {
    if (side.x < side.y) {
      wallDepth = side.x;
      side.x += delta.x;
      cell.x += stepCell.x;
      shade = 0.76;
    } else {
      wallDepth = side.y;
      side.y += delta.y;
      cell.y += stepCell.y;
      shade = 1.0;
    }
    if (texelFetch(walls, ivec2(cell), 0).r > 0.5) break;
  }
  float wallHeight = p.y * wallDepth;
  vec3 light;
  if (abs(wallHeight) < 0.63) {
    vec2 hit = camera + wallDepth * ray;
    float axis = shade < 0.9 ? hit.y : hit.x;
    vec2 tile = vec2(axis * 2.0, (wallHeight + 0.63) * 3.7);
    tile.x += mod(floor(tile.y), 2.0) * 0.5;
    vec2 edge = min(fract(tile), 1.0 - fract(tile));
    float mortar = smoothstep(0.018, 0.076, min(edge.x, edge.y));
    float tileLight = fract(sin(dot(floor(tile), vec2(19.2, 43.9))) * 932.7);
    float stripe = 1.0 - smoothstep(0.012, 0.032, abs(wallHeight + 0.42));
    float lamp = pow(1.0 - abs(fract(axis + 0.5) * 2.0 - 1.0), 16.0);
    light = mix(vec3(0.09, 0.13, 0.23), vec3(0.26, 0.38, 0.53) * (0.81 + 0.26 * tileLight), mortar);
    light += stripe * mix(vec3(0.08, 0.15, 0.22), vec3(0.75, 0.42, 0.14), lamp);
    light *= shade * exp(-wallDepth * 0.17);
  } else {
    float surfaceDepth = 0.63 / max(0.001, abs(p.y));
    vec2 hit = camera + ray * surfaceDepth;
    vec2 tile = floor(hit * vec2(2.0, 2.0));
    float tileLight = mod(tile.x + tile.y, 2.0);
    vec3 surface = p.y < 0.0 ? vec3(0.25, 0.23, 0.33) : vec3(0.18, 0.24, 0.30);
    light = surface * (0.72 + 0.28 * tileLight) * exp(-surfaceDepth * 0.28);
  }
  color = vec4(light + vec3(0.027, 0.039, 0.074), 1.0);
}`;

export const feedback = `${fragment}
uniform sampler2D trail;
uniform vec3 reaction;
uniform float dt;
uniform bool reacting;

void main() {
  vec2 domain = vec2(pow(aspect, 0.6), 1.0);
  vec2 p = (uv - 0.5) * domain;
  float radius = length(p);
  float angle = atan(p.y, p.x);
  float kick = reaction.x, wave = reaction.y, energy = reaction.z;
  float turn = dt * (0.19 + wave * 0.8 + kick * 0.46);
  mat2 rotate = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  vec2 echo = rotate * p * exp(-dt * (0.22 + 1.72 * kick));
  echo += dt * 0.028 * wave * vec2(sin(p.y * 11.0), cos(p.x * 13.0));
  vec3 history = texture(trail, echo / domain + 0.5).rgb;

  // Two ribbons seed a trail. Bass attacks expand it while midrange hits turn it.
  float sweep = time * 0.82;
  float petals = sin(angle * 3.0 - sweep) * 0.087 + cos(angle * 2.0 + sweep * 0.61) * 0.042;
  float shell = abs(radius - (0.29 + kick * 0.10 + petals + wave * 0.032));
  float inner = abs(radius - (0.17 + petals * 0.55 - wave * 0.024));
  float core = exp(-shell * 76.0);
  float glow = exp(-shell * 19.0);
  float second = exp(-inner * 81.0);
  vec3 palette = 0.53 + 0.47 * cos(vec3(0.0, 2.0, 3.9) + time * 0.37 + angle * 0.7);
  vec3 brush = palette * (core * 0.52 + glow * 0.065);
  brush += mix(palette.bgr, vec3(0.75, 0.87, 1.0), 0.53) * second * 0.26;
  brush *= (reacting ? 0.43 + energy * 0.7 + kick * 0.37 : 0.36);
  float vignette = 1.0 - smoothstep(0.38, 0.73, length(uv - 0.5));
  vec3 base = vec3(0.025, 0.034, 0.085) + vec3(0.03, 0.01, 0.045) * exp(-radius * 4.0);
  color = vec4(max(base, max(history * exp(-dt * 2.8), brush) * vignette), 1.0);
}`;

export const present = `${fragment}
uniform sampler2D trail;
void main() {
  color = texture(trail, uv);
}`;
