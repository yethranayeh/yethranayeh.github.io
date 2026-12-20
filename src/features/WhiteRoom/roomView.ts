// The white room (PORT-79) in Three.js: the room file from ../white-room, with its light baked into pictures.
// Each frame draws the room and the screen's text separately, then a screen pass puts them together with the tube's
// look (bow, bloom, scan lines, the lit raster), as on the shutdown test page the owner approved.
import {
  AnimationMixer,
  Box3,
  CubeCamera,
  DoubleSide,
  GLSL3,
  HalfFloatType,
  LinearToneMapping,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NormalBlending,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLCubeRenderTarget,
  WebGLRenderTarget,
  WebGLRenderer,
  type Material,
  type Object3D,
  type PerspectiveCamera,
  type Texture,
} from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

import { STAND_UP, startZoom, zoomAt, type Look, type Moment } from "./timeline";

/** Horizontal view in degrees, kept whatever the screen's shape (owner's picks: 72 on desktop, 70 on phones). */
export const HFOV = { desktop: 72, phone: 70 };
const EXPOSURE = 2 ** 0.5;
/** The screen text is drawn on its own layer, so the screen pass can treat it as the tube's picture. */
const TEXT_LAYER = 1;
/** The computer (monitor and tower) in the room, as a box in glTF coordinates: what the visitor clicks to go back. */
const COMPUTER = new Box3(new Vector3(-0.16, 0.74, -1.95), new Vector3(0.66, 1.23, -1.25));

// GLTFLoader turns spaces in names into underscores.
const named = (o: Object3D, name: string) =>
  o.name === name || o.name === name.replaceAll(" ", "_");

/** Hollow objects show their inside through gaps; a browser would skip those back sides and show what is behind. */
function darkInside(material: Material) {
  material.side = DoubleSide;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <dithering_fragment>",
      "#include <dithering_fragment>\n  if (!gl_FrontFacing) gl_FragColor.rgb = vec3(0.01);",
    );
  };
}

const SCREEN_VERTEX = `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// The room and the text arrive in linear light; toScreen() applies the renderer's own tone mapping and sRGB
// encoding, so the flat page here matches the shutdown picture. The rest follows the test page's shader.
const SCREEN_FRAGMENT = `
precision highp float;
uniform sampler2D uText, uRoom;
uniform vec2 uCanvas;
uniform float uPx, uExposure, uAlpha;
uniform float uBow, uGlow, uGlowR, uScan, uVign, uLift, uRaster, uRoll, uRoomShown;
in vec2 vUv;
out vec4 o;
vec3 toScreen(vec3 c) {
  c = clamp(c * uExposure, 0.0, 1.0);
  return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}
vec3 tex(sampler2D s, vec2 uv) {
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(0.0);
  return toScreen(texture(s, uv).rgb);
}
void main() {
  vec2 q = vec2(vUv.x, 1.0 - vUv.y);
  float aspect = uCanvas.x / uCanvas.y;
  vec2 c = (q - 0.5) * (aspect > 1.0 ? vec2(1.0, 1.0 / aspect) : vec2(aspect, 1.0));
  vec2 qb = 0.5 + (q - 0.5) * (1.0 + uBow * (dot(c, c) - 0.08));
  vec2 uvb = vec2(qb.x, 1.0 - qb.y);
  vec3 text = tex(uText, uvb);
  vec3 glow = vec3(0.0);
  if (uGlow > 0.0) {
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5236;
      vec2 d = vec2(cos(a), sin(a)) * uPx * uGlowR;
      glow += tex(uText, uvb + d * 2.0) * 0.6 + tex(uText, uvb + d * 6.0) * 0.4;
    }
    glow /= 12.0;
  }
  vec2 e = abs(qb - 0.5) * 2.0;
  float r = 0.14;
  vec2 k = max(e - (1.0 - r), 0.0) / r;
  float raster = 1.0 - smoothstep(0.75, 1.0, length(k));
  raster *= 1.0 - smoothstep(0.985, 1.0, max(e.x, e.y));
  raster = mix(1.0, raster, uRaster);
  float s = 0.5 + 0.5 * cos(6.28318 * qb.y * min(300.0, uCanvas.y / 3.0));
  float scan = 1.0 - uScan * 0.3 * (1.0 - s);
  float vign = mix(1.0, 1.0 - 0.5 * smoothstep(0.25, 0.75, length(c)), uVign);
  vec3 lift = vec3(0.040, 0.046, 0.044) * uLift;
  float rollY = mix(-0.25, 1.25, uRoll);
  float roll = (uRoll > 0.0 && uRoll < 1.0) ? 0.05 * exp(-pow((qb.y - rollY) / 0.07, 2.0)) : 0.0;
  vec3 picture = (text + glow * uGlow * 0.8 + lift + roll) * scan * vign * raster;
  // The room is not part of the tube's picture: it neither bows nor scans.
  o = vec4(picture + tex(uRoom, vUv) * uRoomShown, uAlpha);
}`;

export type RoomView = {
  draw(moment: Moment): void;
  /** Where the computer is on screen at the desk view, in CSS pixels from the top left. */
  computerRect(): { left: number; top: number; width: number; height: number } | null;
  dispose(): void;
};

/**
 * Draws the room in a canvas of its own inside `container`. Each view owns its canvas and WebGL context: two
 * renderers on one context (React's strict mode mounts twice) each cache GL state the other changes.
 */
export async function createRoomView(
  container: HTMLElement,
  roomFile: ArrayBuffer,
  isPhone: () => boolean,
): Promise<RoomView> {
  const canvas = document.createElement("canvas");
  canvas.className = container.dataset.canvasClass ?? "";
  container.append(canvas);
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false });
  } catch (error) {
    // No WebGL: nothing of the room is left behind, and the shutdown text stays.
    canvas.remove();
    throw error;
  }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = LinearToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  renderer.autoClear = false;

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let gltf: GLTF;
  try {
    gltf = await loader.parseAsync(roomFile, "");
  } catch (error) {
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    throw error;
  }
  const scene = gltf.scene;
  const camera = gltf.cameras[0] as PerspectiveCamera;
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(gltf.animations[0]).play();

  let glass: Mesh | null = null;
  let text: Mesh | null = null;
  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as MeshBasicMaterial;
    if (named(mesh, "Monitor glass")) glass = mesh;
    if (named(mesh, "Screen text")) text = mesh;
    if (/^Baked /.test(material.name)) {
      const map = material.map as Texture;
      map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      mesh.material = new MeshBasicMaterial({ map });
    }
    // The mouse cable is too thin for its baked picture: one flat grey instead.
    if (/^Flat /.test(material.name))
      mesh.material = new MeshBasicMaterial({ color: material.color });
    if (!named(mesh, "Monitor glass") && !named(mesh, "Screen text"))
      darkInside(mesh.material as Material);
  });
  if (text) (text as Mesh).layers.set(TEXT_LAYER);

  // The glass reflects the room: one snapshot from the glass's position, without the glass (the text is on its
  // own layer, which the snapshot does not see).
  const reflection = new WebGLCubeRenderTarget(1024);
  if (glass) {
    const g = glass as Mesh;
    const cube = new CubeCamera(0.01, 20, reflection);
    g.getWorldPosition(cube.position);
    g.visible = false;
    scene.updateMatrixWorld(true);
    cube.update(renderer, scene);
    g.visible = true;
    g.material = new MeshPhysicalMaterial({
      color: 0x0b0b0b,
      roughness: 0.06,
      metalness: 0,
      clearcoat: 1,
      envMap: reflection.texture,
      envMapIntensity: 0.9,
    });
  }

  // Two layers per moment drawn (two moments while a reduced-motion cross-fade runs).
  const layerTarget = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
  const targets = [
    { room: layerTarget(), text: layerTarget() },
    { room: layerTarget(), text: layerTarget() },
  ];
  const screen = new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: SCREEN_VERTEX,
    fragmentShader: SCREEN_FRAGMENT,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: NormalBlending,
    toneMapped: false,
    uniforms: Object.fromEntries(
      [
        "uText",
        "uRoom",
        "uCanvas",
        "uPx",
        "uExposure",
        "uAlpha",
        "uBow",
        "uGlow",
        "uGlowR",
        "uScan",
        "uVign",
        "uLift",
        "uRaster",
        "uRoll",
        "uRoomShown",
      ].map((name) => [name, { value: name === "uCanvas" ? new Vector2() : null }]),
    ),
  });
  const screenScene = new Scene();
  const screenQuad = new Mesh(new PlaneGeometry(2, 2), screen);
  screenQuad.frustumCulled = false;
  screenScene.add(screenQuad);
  const screenCamera = new OrthographicCamera();

  let size = { width: 0, height: 0, pixels: [0, 0] };
  function fit() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return false;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    const pixels = [Math.round(width * ratio), Math.round(height * ratio)];
    if (pixels[0] !== size.pixels[0] || pixels[1] !== size.pixels[1]) {
      for (const t of targets)
        for (const target of [t.room, t.text]) target.setSize(pixels[0], pixels[1]);
    }
    size = { width, height, pixels };
    camera.aspect = width / height;
    const hfov = (isPhone() ? HFOV.phone : HFOV.desktop) * (Math.PI / 180);
    camera.fov = (2 * Math.atan(Math.tan(hfov / 2) / camera.aspect) * 180) / Math.PI;
    measureStart();
    return true;
  }

  // On a phone the first moments start with a narrower view that the glass fills (startZoom in timeline.ts). The
  // outline comes from the glass's own vertices; the shutdown picture measures it the same way for its placement.
  const glassMesh = glass as Mesh | null;
  let firstZoom = 1;
  function measureStart() {
    firstZoom = 1;
    if (!glassMesh || !isPhone()) return;
    mixer.setTime(0);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    scene.updateMatrixWorld(true);
    const position = glassMesh.geometry.attributes.position;
    const p = new Vector3();
    let top = Infinity;
    let bottom = -Infinity;
    for (let i = 0; i < position.count; i += 1) {
      // From the screen's centre, in screen heights, down positive.
      const y =
        -p.fromBufferAttribute(position, i).applyMatrix4(glassMesh.matrixWorld).project(camera).y /
        2;
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    firstZoom = startZoom(top, bottom);
  }

  function pose(standUp: number) {
    mixer.setTime(Math.min(Math.max(standUp, 0), STAND_UP - 1e-4));
    camera.zoom = zoomAt(standUp, firstZoom);
    camera.updateProjectionMatrix();
    scene.updateMatrixWorld(true);
  }

  function drawLayers(standUp: number, into: (typeof targets)[number]) {
    pose(standUp);
    camera.layers.set(0);
    renderer.setRenderTarget(into.room);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(scene, camera);
    camera.layers.set(TEXT_LAYER);
    renderer.setRenderTarget(into.text);
    renderer.clear();
    renderer.render(scene, camera);
    camera.layers.set(0);
  }

  function composite(look: Look, from: (typeof targets)[number], alpha: number) {
    const u = screen.uniforms;
    u.uText.value = from.text.texture;
    u.uRoom.value = from.room.texture;
    (u.uCanvas.value as Vector2).set(size.pixels[0], size.pixels[1]);
    // The test page's bloom spread was set in CSS pixels on a 960 x 540 (or 540 x 960) stage.
    u.uPx.value = 1 / (size.width >= size.height ? 960 : 540);
    u.uExposure.value = EXPOSURE;
    u.uAlpha.value = alpha;
    u.uBow.value = look.bow;
    u.uGlow.value = look.glow;
    u.uGlowR.value = look.glowRadius;
    u.uScan.value = look.scan;
    u.uVign.value = look.vignette;
    u.uLift.value = look.lift;
    u.uRaster.value = look.raster;
    u.uRoll.value = look.roll;
    u.uRoomShown.value = look.room;
    renderer.render(screenScene, screenCamera);
  }

  return {
    draw(moment) {
      if (!fit()) return;
      drawLayers(moment.standUp, targets[0]);
      if (moment.fade) drawLayers(moment.fade.to, targets[1]);
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      composite(moment.look, targets[0], 1);
      if (moment.fade && moment.fade.amount > 0) {
        // Reduced motion: the desk view fades in over the screen instead of the camera moving.
        const desk = {
          ...moment.look,
          bow: 0,
          scan: 0,
          vignette: 0,
          lift: 0,
          raster: 0,
          roll: 0,
          glowRadius: 0.3,
        };
        composite(desk, targets[1], moment.fade.amount);
      }
    },
    computerRect() {
      if (!fit()) return null;
      pose(STAND_UP);
      camera.updateMatrixWorld(true);
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      const p = new Vector3();
      for (let i = 0; i < 8; i += 1) {
        p.set(
          i & 1 ? COMPUTER.max.x : COMPUTER.min.x,
          i & 2 ? COMPUTER.max.y : COMPUTER.min.y,
          i & 4 ? COMPUTER.max.z : COMPUTER.min.z,
        );
        p.project(camera);
        const x = ((p.x + 1) / 2) * size.width;
        const y = ((1 - p.y) / 2) * size.height;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
    },
    dispose() {
      scene.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const material = mesh.material as MeshBasicMaterial;
        material.map?.dispose();
        material.dispose();
      });
      for (const t of targets) {
        t.room.dispose();
        t.text.dispose();
      }
      screenQuad.geometry.dispose();
      screen.dispose();
      reflection.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
