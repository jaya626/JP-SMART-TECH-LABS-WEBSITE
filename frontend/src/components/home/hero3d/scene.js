import * as THREE from "three";
import { COLOUR_STEPS, START_COLOUR, TIMELINE, clamp01, ease, lerp, printedAt, range } from "./timeline";
import { glowSprite, studioEnvironment } from "./materials";
import { LANTERN_H, createLantern, lanternRadius } from "./lantern";
import { BED_Y, createPrinter } from "./printer";

/*
 * Camera path. Angles in degrees, distances in units of 100 mm.
 * p: scroll, turn / tilt: direction, dist: distance, y: height looked at,
 * x: sideways shift of the picture on wide screens (share of the width),
 * mDist / mUp / mx: distance, upward and left shift on phones.
 */
const CAMERA = [
  { p: 0, turn: 32, tilt: 13, dist: 14.2, y: 2.15, x: 0.165, mDist: 27, mUp: 0.17, mx: 0.11 },
  { p: 0.15, turn: 12, tilt: 9, dist: 8.4, y: 1.95, x: 0.14, mDist: 10.5, mUp: -0.08, mx: 0 },
  { p: 0.3, turn: -16, tilt: 11, dist: 7, y: 2.1, x: 0.13, mDist: 8.6, mUp: -0.08, mx: 0 },
  { p: 0.44, turn: 6, tilt: 9, dist: 8, y: 2.35, x: 0.12, mDist: 9.4, mUp: -0.08, mx: 0 },
  { p: 0.55, turn: 34, tilt: 15, dist: 18.5, y: 2.5, x: 0, mDist: 27, mUp: 0, mx: 0.05 },
  { p: 0.7, turn: 62, tilt: 15, dist: 7.2, y: 1.15, x: 0.14, mDist: 9.6, mUp: -0.08, mx: 0 },
  { p: 0.85, turn: 118, tilt: 17, dist: 7, y: 1.05, x: 0.12, mDist: 9.6, mUp: -0.08, mx: 0 },
  { p: 0.95, turn: 142, tilt: 19, dist: 8.4, y: 1.0, x: 0, mDist: 13.5, mUp: 0.14, mx: 0 },
  { p: 1, turn: 146, tilt: 19, dist: 8.4, y: 1.0, x: 0, mDist: 13.5, mUp: 0.14, mx: 0 }
];
const KEYS = ["turn", "tilt", "dist", "y", "x", "mDist", "mUp", "mx"];

// Smooth curve through the camera points that never overshoots them.
const SLOPES = CAMERA.map((k, i) => {
  const out = {};
  for (const c of KEYS) {
    if (i === 0 || i === CAMERA.length - 1) {
      out[c] = 0;
      continue;
    }
    const a = CAMERA[i - 1];
    const b = CAMERA[i + 1];
    const h0 = k.p - a.p;
    const h1 = b.p - k.p;
    const d0 = (k[c] - a[c]) / h0;
    const d1 = (b[c] - k[c]) / h1;
    out[c] = d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  }
  return out;
});

function cameraAt(p) {
  let i = 0;
  while (i < CAMERA.length - 2 && p > CAMERA[i + 1].p) i++;
  const a = CAMERA[i];
  const b = CAMERA[i + 1];
  const h = b.p - a.p;
  const t = clamp01((p - a.p) / h);
  const t2 = t * t;
  const t3 = t2 * t;
  const out = {};
  for (const c of KEYS) {
    out[c] =
      (2 * t3 - 3 * t2 + 1) * a[c] +
      (t3 - 2 * t2 + t) * h * SLOPES[i][c] +
      (3 * t2 - 2 * t3) * b[c] +
      (t3 - t2) * h * SLOPES[i + 1][c];
  }
  return out;
}

function floorFade() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(256, 256, 0, 256, 256, 256);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.3, "#ddd");
  g.addColorStop(0.65, "#555");
  g.addColorStop(1, "#000");
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 512);
  return new THREE.CanvasTexture(c);
}

/** Lets the browser answer scrolls and taps between two pieces of work. */
const breathe = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Builds the scene inside `mount`. Rejects when WebGL is not available. */
export async function createHeroScene(mount) {
  const phone = mount.clientWidth < 768;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;
  mount.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const env = studioEnvironment(renderer);
  scene.environment = env.texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 80);

  // ---------- lights ----------
  const key = new THREE.DirectionalLight("#fff4e8", 2.6);
  key.position.set(5, 9, 6);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 7, bottom: -4, near: 1, far: 24 });
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight("#8fa6ff", 1.3);
  rim.position.set(-6, 5, -7);
  const headLight = new THREE.PointLight("#dfeaff", 14, 7, 1.6);
  headLight.position.set(0, 3.7, 1.1);
  const lamp = new THREE.PointLight("#ffab5c", 0, 16, 1.5);
  lamp.castShadow = true;
  lamp.shadow.mapSize.setScalar(phone ? 512 : 1024);
  lamp.shadow.camera.near = 0.1;
  lamp.shadow.camera.far = 14;
  lamp.shadow.normalBias = 0.02;
  lamp.shadow.radius = 2;
  // Each light redraws its shadows only when draw() asks for it.
  key.shadow.autoUpdate = lamp.shadow.autoUpdate = false;
  key.shadow.needsUpdate = lamp.shadow.needsUpdate = true;
  scene.add(key, rim, headLight, lamp);

  // ---------- objects ----------
  await breathe();
  const printer = createPrinter();
  scene.add(printer.root);

  await breathe();
  const lantern = createLantern(START_COLOUR.hex, !phone);
  // Hides everything above the nozzle, so the lantern appears layer by layer.
  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), BED_Y);
  lantern.plastic.clippingPlanes = [cut];
  lantern.plastic.clipShadows = true;
  lantern.diffuser.clippingPlanes = [cut];
  scene.add(lantern.group);

  const floorMat = new THREE.MeshStandardMaterial({
    color: "#46537c",
    roughness: 0.62,
    metalness: 0.1,
    envMapIntensity: 0.35,
    transparent: true,
    alphaMap: floorFade(),
    dithering: true
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(13, 96), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.renderOrder = -1;
  scene.add(floor);

  const nozzleGlow = glowSprite("#ff7a2a", 0.9);
  const lampGlow = glowSprite("#ff9a45", 6.2);
  scene.add(nozzleGlow, lampGlow);

  const steps = COLOUR_STEPS.map((c) => ({ at: c.at, color: new THREE.Color(c.hex) }));
  const startColor = new THREE.Color(START_COLOUR.hex);
  const plastic = lantern.plastic.userData.uniforms;

  let width = 1;
  let height = 1;
  let quality = 1;
  let slow = 0;
  let resting = false;
  let time = 0;
  let shadowState = "";
  let lampShadow = 0;

  const resize = () => {
    width = mount.clientWidth || 1;
    height = mount.clientHeight || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.75 : 2, 2880 / width);
    renderer.setPixelRatio(dpr * quality);
    renderer.setSize(width, height);
    camera.aspect = width / height;
  };

  const setCamera = (p, look) => {
    const c = cameraAt(p);
    const tall = clamp01((1.25 - width / height) / 0.6); // 0 = wide, 1 = phone
    const turn = THREE.MathUtils.degToRad(c.turn + look.x * 5);
    const tilt = THREE.MathUtils.degToRad(c.tilt - look.y * 2.5);
    // The header takes a larger share of short screens: step back a little.
    const short = 1 + Math.max(0, 820 - height) / 1300;
    const dist = lerp(c.dist * short, c.mDist, tall);
    camera.position.set(
      Math.sin(turn) * Math.cos(tilt) * dist,
      c.y + Math.sin(tilt) * dist,
      Math.cos(turn) * Math.cos(tilt) * dist
    );
    camera.lookAt(0, c.y, 0);
    // On wide screens the picture is centred below the fixed header.
    const down = lerp(-38, c.mUp * height, tall);
    camera.setViewOffset(width, height, lerp(-c.x, c.mx, tall) * width, down, width, height);
  };

  const setColour = (p) => {
    let from = startColor;
    for (const { at, color } of steps) {
      const t = range(p, ...at);
      if (t <= 0) break;
      if (t < 1) {
        lantern.plastic.color.copy(from);
        plastic.uNext.value.copy(color);
        plastic.uEdge.value = lerp(-0.1, LANTERN_H + 0.1, ease(t));
        return;
      }
      from = color;
    }
    lantern.plastic.color.copy(from);
    plastic.uEdge.value = -1;
  };

  const floorDay = new THREE.Color("#c3cee8");
  const floorNight = new THREE.Color("#46537c");

  /**
   * Draws scroll position p. look is the pointer position, -1..1 each way.
   * day: 1 = light theme, 0 = dark theme.
   */
  const draw = (p, dt, look, day) => {
    time += dt;
    if (resting) {
      resting = false;
      resize();
    }
    // If this device cannot keep up, lower the resolution a little.
    slow = dt > 0.028 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 30 && quality > 0.65) {
      quality -= 0.15;
      slow = 0;
      resize();
    }
    setCamera(p, look);

    const done = printedAt(p);
    const apart = ease(range(p, ...TIMELINE.explode));
    const leave = range(p, ...TIMELINE.leave);
    const settle = ease(range(p, ...TIMELINE.settle));
    const on = ease(range(p, ...TIMELINE.lampOn));
    const printing = 1 - range(p, TIMELINE.print[1] - 0.01, TIMELINE.print[1]);

    // machine
    const travel = apart * 1.35 + leave * leave * 13;
    printer.root.visible = leave < 1;
    for (const { group, away } of Object.values(printer.parts)) group.position.copy(away).multiplyScalar(travel);
    const nozzleY = BED_Y + done * LANTERN_H;
    let slide = 0;
    printer.setScreen(done);
    if (printer.root.visible) {
      // the nozzle follows the wall of the lantern at the current layer
      // the head moves sideways, the bed moves front to back
      const a = time * 1.3 + p * 60;
      const r = lanternRadius(done) * printing;
      const hx = Math.cos(a) * r;
      slide = -Math.sin(a) * r;
      printer.table.position.z = slide;
      printer.setHead(hx, nozzleY + (1 - printing) * 0.12, 1 - range(apart, 0, 0.6));
      printer.fan.rotation.z = -time * 14;
      printer.spools[0].rotation.x = time * 0.25 + p * 12;
      nozzleGlow.position.set(hx, nozzleY, 0);
    }
    nozzleGlow.material.opacity = 0.85 * printing;

    // lantern
    const size = lerp(1, 1.12, settle);
    lantern.group.position.set(0, lerp(BED_Y + apart * 0.25, 0, settle), slide);
    lantern.group.scale.setScalar(size);
    cut.constant = apart > 0 || printing <= 0 ? 100 : nozzleY;
    plastic.uHot.value = done * LANTERN_H;
    plastic.uHeat.value = printing;
    setColour(p);
    lantern.diffuser.emissiveIntensity = on * 1.3;
    plastic.uLit.value = on;

    // light: the studio dims when the lantern comes on
    const dim = 1 - on;
    key.intensity = lerp(lerp(0.55, 0.9, day), 2.6, dim);
    rim.intensity = lerp(0.8, 1.3, dim);
    scene.environmentIntensity = lerp(lerp(0.42, 0.6, day), lerp(0.85, 1.05, day), dim);
    headLight.position.y = nozzleY + 0.6;
    headLight.intensity = 4 * (1 - apart);
    // Off while the printer is there: a hidden light costs nothing to draw.
    lamp.visible = !printer.root.visible;
    lamp.intensity = on * 26;
    lamp.position.set(0, lantern.group.position.y + 1.0 * size, 0);
    lampGlow.position.set(0, lamp.position.y, 0);
    lampGlow.material.opacity = on * 0.5;
    const floorIn = Math.max(1 - range(p, 0.46, 0.51), ease(range(p, 0.64, 0.72)));
    floorMat.color.lerpColors(floorNight, floorDay, day);
    floorMat.opacity = floorIn;
    floor.visible = floorIn > 0.002;

    // Shadows are redrawn only when something that casts them has moved.
    const state = printer.root.visible ? `${time}|${p}` : `${settle}`;
    if (state !== shadowState) key.shadow.needsUpdate = true;
    shadowState = state;
    // The lamp moves with the lantern, so its six-sided shadow stays the same:
    // draw it once when the machine is gone and once more at the final size.
    const lampState = printer.root.visible ? 0 : settle < 1 ? 1 : 2;
    if (lampState && lampState !== lampShadow) lamp.shadow.needsUpdate = true;
    lampShadow = lampState;
    renderer.render(scene, camera);
  };

  /** One full-resolution picture, for when the scene has come to rest. */
  const rest = (p, look, day) => {
    if (quality === 1) return;
    const moving = quality;
    quality = 1;
    resize();
    draw(p, 0, look, day);
    quality = moving;
    resting = true;
  };

  const dispose = () => {
    scene.traverse((o) => {
      o.geometry?.dispose();
      const m = o.material;
      if (!m) return;
      m.map?.dispose();
      m.alphaMap?.dispose();
      m.dispose();
    });
    key.shadow.dispose();
    lamp.shadow.dispose();
    env.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };

  resize();
  // Only what the first picture needs: the lamp is off while the printer shows.
  lamp.visible = false;
  await breathe();
  await renderer.compileAsync(scene, camera);

  /** Prepares the materials for the lamp, so it switches on smoothly later. */
  const prepareLamp = () => {
    const before = lamp.visible;
    lamp.visible = true;
    const ready = renderer.compileAsync(scene, camera);
    lamp.visible = before;
    return ready;
  };
  return { draw, rest, resize, dispose, prepareLamp };
}
