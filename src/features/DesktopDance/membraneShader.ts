export const membraneShader = `
uniform vec4 wavePhases;
uniform vec4 waveStrengths;
uniform float body;
uniform float time;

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
`;
