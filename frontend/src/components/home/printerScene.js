// Studio product shot of an open-frame desktop 3D printer for the home page
// hero (three.js), printing a twisted vase in spiral "vase mode".
//
// The machine is an original design: a graphite base with an angled touch
// screen, a smooth anodised-aluminium portal frame, an X beam with a steel
// linear rail, an enclosed print head with an orange cover and a warm LED
// ring around the nozzle, and a side-mounted spool feeding a translucent
// PTFE tube. It is lit like a product photograph: softbox reflections from a
// studio environment, a soft key-light shadow and a contact shadow under
// the base. The canvas is transparent, so the hero card's own light or dark
// background shows through; the scene follows the site theme.
//
// Loaded on demand by Printer3D.jsx, so three.js never delays the first
// paint. Rendering pauses when the hero is off-screen or the tab is hidden.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Units: 1 = 100 mm. Y is up, +Z faces the camera.
const LAYERS = 40;
const LAYER_H = 0.034;
const SEGS = 120; // path segments per layer
const RADIAL = 6; // sides of the extruded bead
const BEAD = LAYER_H * 0.56; // bead radius
const LAYER_TIME = 0.62; // seconds per layer
const HOLD_TIME = 2.8;
const RESET_TIME = 1.8;
const ORANGE = "#ff5500"; // brand orange

// Machine layout
const BASE_Y0 = 0.05; // underside of the base (on its feet)
const BASE_TOP = 0.6;
const BED_TOP = 0.86; // print surface
const FRAME_X = 1.78; // upright centres
const FRAME_Z = -0.95;
const FRAME_TOP = 4.75;
const NOZZLE_Z = 0.12; // the nozzle's fixed Z; the bed moves under it
const BEAM_DY = 0.92; // X beam centre above the nozzle tip
const SPOOL = new THREE.Vector3(2.62, 3.15, FRAME_Z);

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smoothstep = (x) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
const ease = (x) => {
  const c = clamp01(x);
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
};

// Nozzle path of the vase: a spiral that climbs one layer per turn. The
// wall bulges, narrows to a neck and flares at the lip; six soft lobes
// twist round as it rises. Coordinates are relative to the bed centre.
function vasePoint(layer, s, target) {
  const v = (layer + s) / LAYERS;
  const theta = Math.PI * 2 * s;
  const body = 0.34 + 0.17 * Math.sin(Math.PI * (0.1 + 0.75 * v));
  const lip = 0.07 * smoothstep((v - 0.8) / 0.2);
  const r = (body + lip) * (1 + 0.09 * Math.cos(6 * theta - 4.2 * v));
  return target.set(r * Math.cos(theta), BED_TOP + LAYER_H * (layer + s + 0.5), r * Math.sin(theta));
}

// One turn of the spiral, sampled evenly by turn (not by arc length) so a
// geometry segment always matches the nozzle's position on the path.
class VaseTurn extends THREE.Curve {
  constructor(layer) {
    super();
    this.layer = layer;
  }

  getPoint(t, target = new THREE.Vector3()) {
    return vasePoint(this.layer, t, target);
  }

  getUtoTmapping(u) {
    return u;
  }
}

// ---------- canvas textures ----------
const canvasTexture = (width, height, draw, srgb = true) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

// Seeded random numbers, so the textures are identical on every visit.
const random = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

// Textured PEI sheet: dark powder coat with a faint warm speckle.
const peiTexture = () =>
  canvasTexture(512, 512, (ctx, w, h) => {
    const rnd = random(11);
    ctx.fillStyle = "#1c1d20";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i += 1) {
      const v = 30 + Math.floor(rnd() * 34);
      ctx.fillStyle = `rgba(${v + 4}, ${v + 2}, ${v}, 0.6)`;
      ctx.fillRect(rnd() * w, rnd() * h, 1.4, 1.4);
    }
  });

// Matching roughness map (green channel = roughness in three.js).
const peiRoughness = () =>
  canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rnd = random(5);
      ctx.fillStyle = "rgb(0, 205, 0)";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i += 1) {
        const v = 150 + Math.floor(rnd() * 105);
        ctx.fillStyle = `rgb(0, ${v}, 0)`;
        ctx.fillRect(rnd() * w, rnd() * h, 1, 1);
      }
    },
    false,
  );

// Filament windings on the spool (bump map).
const windingTexture = () =>
  canvasTexture(
    16,
    256,
    (ctx, w, h) => {
      for (let y = 0; y < h; y += 1) {
        const v = Math.round(128 + 127 * Math.sin((y / h) * Math.PI * 2 * 56));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, w, 1);
      }
    },
    false,
  );

// Soft rounded-rectangle shadow for directly under the base.
const contactShadowTexture = () =>
  canvasTexture(256, 256, (ctx, w, h) => {
    ctx.filter = "blur(18px)";
    ctx.fillStyle = "rgba(0, 0, 0, 0.9)";
    ctx.beginPath();
    ctx.roundRect(w * 0.16, h * 0.16, w * 0.68, h * 0.68, 26);
    ctx.fill();
    ctx.filter = "none";
  });

// Wide, faint ambient shadow around the whole machine.
const ambientShadowTexture = () =>
  canvasTexture(256, 256, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "rgba(0,0,0,0.55)");
    g.addColorStop(0.55, "rgba(0,0,0,0.18)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });

// Touch screen: print status drawn with shapes (progress ring, part icon,
// temperature bars), redrawn as the print advances.
function makeScreen() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let last = -1;
  const draw = (progress, done) => {
    const key = done ? 1001 : Math.round(progress * 100);
    if (key === last) return;
    last = key;
    const bg = ctx.createLinearGradient(0, 0, 0, 320);
    bg.addColorStop(0, "#15181d");
    bg.addColorStop(1, "#0b0d10");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = "#1d2229";
    ctx.fillRect(0, 0, 512, 30);
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.arc(20, 15, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#545b66";
    ctx.fillRect(36, 11, 70, 8);
    // progress ring with the part inside
    const cx = 120;
    const cy = 172;
    ctx.lineCap = "round";
    ctx.lineWidth = 15;
    ctx.strokeStyle = "#262c35";
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = done ? "#7fd37a" : ORANGE;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.01, progress));
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 85, 0, 0.22)";
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy + 38);
    ctx.quadraticCurveTo(cx - 40, cy, cx - 18, cy - 38);
    ctx.lineTo(cx + 18, cy - 38);
    ctx.quadraticCurveTo(cx + 40, cy, cx + 22, cy + 38);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = ORANGE;
    ctx.fillRect(cx - 50, cy + 38 - 76 * progress, 100, 76 * progress);
    ctx.restore();
    // status tiles: nozzle, bed, fan
    [[0.86, ORANGE], [0.62, "#ffb37a"], [0.74, "#9aa3af"]].forEach(([f, c], i) => {
      const y = 58 + i * 66;
      ctx.fillStyle = "#1b2027";
      ctx.beginPath();
      ctx.roundRect(232, y, 256, 52, 10);
      ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(258, y + 26, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2b323c";
      ctx.beginPath();
      ctx.roundRect(282, y + 20, 186, 12, 6);
      ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(282, y + 20, 186 * f, 12, 6);
      ctx.fill();
    });
    ctx.fillStyle = "#2b323c";
    ctx.beginPath();
    ctx.roundRect(232, 262, 256, 42, 10);
    ctx.fill();
    ctx.fillStyle = done ? "#7fd37a" : ORANGE;
    ctx.beginPath();
    ctx.roundRect(232, 262, 256 * Math.max(0.03, progress), 42, 10);
    ctx.fill();
    texture.needsUpdate = true;
  };
  return { texture, draw };
}

// Studio lighting environment for reflections: a dark room with a large
// overhead softbox, two tall strip lights, a front fill card and a warm
// orange card behind on the right (it gives metal parts an orange rim).
function studioEnvironment() {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(30, 18, 30),
    new THREE.MeshBasicMaterial({ color: "#2b2d31", side: THREE.BackSide }),
  );
  room.position.y = 6;
  env.add(room);
  const panel = (w, h, color, intensity, position, lookAt) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.copy(position);
    mesh.lookAt(lookAt);
    env.add(mesh);
  };
  const centre = new THREE.Vector3(0, 2, 0);
  panel(12, 8, "#ffffff", 4.2, new THREE.Vector3(0, 13, 2), centre); // overhead softbox
  panel(2.2, 11, "#fff6ec", 5.5, new THREE.Vector3(-11, 5, 4), centre); // left strip
  panel(2.2, 11, "#f2f6ff", 4.0, new THREE.Vector3(11, 5, 6), centre); // right strip
  panel(10, 4, "#ffffff", 1.4, new THREE.Vector3(0, 3, 13), centre); // front fill
  panel(5, 6, "#ff6a1f", 3.2, new THREE.Vector3(9, 4, -10), centre); // warm rim card
  return env;
}

export function createPrinterScene(container, { reducedMotion = false, onReady } = {}) {
  const small = Math.min(container.clientWidth, container.clientHeight) < 420;
  // Phones and low-core devices: fewer pixels and 30 frames a second, which
  // looks the same for this slow scene and halves the work.
  const lowPower = small || (navigator.hardwareConcurrency || 8) <= 4;
  const minFrameMs = lowPower ? 1000 / 30 : 0;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute("aria-hidden", "true");
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = studioEnvironment();
  const envTexture = pmrem.fromScene(envScene, 0.035).texture;
  envScene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  scene.environment = envTexture;
  scene.environmentIntensity = 1.2;

  const camera = new THREE.PerspectiveCamera(26, 4 / 3, 0.1, 100);
  const target = new THREE.Vector3(0.45, 2.25, -0.2);

  // ---------- helpers ----------
  const disposables = [];
  const track = (item) => {
    disposables.push(item);
    return item;
  };
  const std = (params) => track(new THREE.MeshStandardMaterial(params));
  const phys = (params) => track(new THREE.MeshPhysicalMaterial(params));
  const geoCache = new Map();
  const cached = (name, make) => {
    if (!geoCache.has(name)) geoCache.set(name, track(make()));
    return geoCache.get(name);
  };
  const add = (geometry, material, x, y, z, parent) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const box = (w, h, d, m, x, y, z, parent) =>
    add(cached(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d)), m, x, y, z, parent);
  const rbox = (w, h, d, r, m, x, y, z, parent, seg = 4) =>
    add(cached(`r${w}|${h}|${d}|${r}|${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, r)), m, x, y, z, parent);
  const cyl = (rt, rb, h, m, x, y, z, parent, seg = 32) =>
    add(cached(`c${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), m, x, y, z, parent);
  const noShadow = new Set();

  // ---------- lights ----------
  const key = new THREE.DirectionalLight("#fff4e8", 2.5);
  key.position.set(3.5, 11, 6.5);
  key.castShadow = true;
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 6.5, bottom: -3, near: 4, far: 22 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 7;
  key.shadow.blurSamples = 16;
  scene.add(key);
  const rim = new THREE.DirectionalLight("#dfe8ff", 1.1);
  rim.position.set(-6, 6, -7);
  scene.add(rim);

  // ---------- materials ----------
  const powderCoat = phys({ color: "#383b41", metalness: 0.3, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.45 });
  const darkTrim = std({ color: "#1d1f23", metalness: 0.2, roughness: 0.6 });
  const anodisedV = phys({ color: "#727780", metalness: 0.9, roughness: 0.32, anisotropy: 0.55, anisotropyRotation: Math.PI / 2 });
  const anodisedH = phys({ color: "#727780", metalness: 0.9, roughness: 0.32, anisotropy: 0.55 });
  const railSteel = std({ color: "#d4d8dd", metalness: 1, roughness: 0.16 });
  const plateAlu = std({ color: "#b9bec6", metalness: 1, roughness: 0.3 });
  const orangeCover = phys({ color: "#ff5a1a", metalness: 0, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const headBody = phys({ color: "#2e3035", metalness: 0.25, roughness: 0.48, clearcoat: 0.2, clearcoatRoughness: 0.5 });
  const silicone = std({ color: "#33353a", metalness: 0, roughness: 0.75 });
  const brass = std({ color: "#d0a24c", metalness: 1, roughness: 0.24 });
  const rubber = std({ color: "#101113", metalness: 0, roughness: 0.88 });
  const glassBlack = phys({ color: "#050506", metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 });
  const silkPla = phys({ color: ORANGE, roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.32, sheen: 0.5, sheenColor: "#ffb380" });
  const fanBlade = std({ color: "#26282d", roughness: 0.6 });
  const cableMat = std({ color: "#18191c", roughness: 0.6, metalness: 0.05 });
  const ptfe = phys({ color: "#f4f5f7", roughness: 0.35, transmission: 0, transparent: true, opacity: 0.5, depthWrite: false });
  const ledOrange = track(new THREE.MeshBasicMaterial({ color: "#ff7a2e", toneMapped: false }));
  const pei = std({ map: track(peiTexture()), roughnessMap: track(peiRoughness()), metalness: 0.2, roughness: 1 });
  pei.roughnessMap.wrapS = pei.roughnessMap.wrapT = THREE.RepeatWrapping;
  pei.roughnessMap.repeat.set(3, 3);
  const windBump = track(windingTexture());
  windBump.wrapS = windBump.wrapT = THREE.RepeatWrapping;
  windBump.repeat.set(1, 1);
  const spoolFilament = phys({ color: ORANGE, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.3, bumpMap: windBump, bumpScale: 1.6 });
  const spoolFlange = phys({ color: "#2a2c31", roughness: 0.32, metalness: 0.1, clearcoat: 0.4 });

  const world = new THREE.Group();
  scene.add(world);

  // ---------- floor: key-light shadow catcher plus soft contact shadows ----------
  const floorMat = track(new THREE.ShadowMaterial({ opacity: 0.2 }));
  const floor = add(cached("floor", () => new THREE.PlaneGeometry(24, 24)), floorMat, 0, 0, 0, world);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  noShadow.add(floor);
  const contactMat = track(new THREE.MeshBasicMaterial({ map: track(contactShadowTexture()), transparent: true, depthWrite: false, opacity: 0.85 }));
  const contact = add(cached("contact", () => new THREE.PlaneGeometry(6.2, 5.9)), contactMat, 0, 0.003, 0.1, world);
  contact.rotation.x = -Math.PI / 2;
  noShadow.add(contact);
  const ambientMat = track(new THREE.MeshBasicMaterial({ map: track(ambientShadowTexture()), transparent: true, depthWrite: false, opacity: 0.45 }));
  const ambient = add(cached("ambient", () => new THREE.PlaneGeometry(10, 8)), ambientMat, 0.4, 0.002, 0, world);
  ambient.rotation.x = -Math.PI / 2;
  noShadow.add(ambient);

  // ---------- the printer ----------
  const printer = new THREE.Group();
  world.add(printer);

  // base housing on four rubber feet
  const baseH = BASE_TOP - BASE_Y0;
  rbox(4.05, baseH, 3.9, 0.14, powderCoat, 0, BASE_Y0 + baseH / 2, 0.1, printer, 5);
  rbox(3.95, 0.06, 3.8, 0.03, darkTrim, 0, BASE_Y0 + 0.02, 0.1, printer); // shadow line at the bottom edge
  for (const x of [-1.75, 1.75]) for (const z of [-1.55, 1.75]) cyl(0.16, 0.18, BASE_Y0, rubber, x, BASE_Y0 / 2, z, printer, 24);
  // Y track recessed in the top and the bed's linear rails
  rbox(0.7, 0.04, 3.5, 0.02, darkTrim, 0, BASE_TOP - 0.005, 0.1, printer);
  for (const x of [-0.95, 0.95]) {
    box(0.09, 0.06, 3.45, railSteel, x, BASE_TOP + 0.03, 0.1, printer);
    box(0.14, 0.02, 3.45, darkTrim, x, BASE_TOP + 0.005, 0.1, printer);
  }
  // warm status light along the front, like a glow under the bed
  const strip = box(2.2, 0.022, 0.01, ledOrange, -0.35, BASE_Y0 + 0.17, 2.051, printer);
  noShadow.add(strip);
  // side vents
  for (let i = 0; i < 9; i += 1) box(0.01, 0.2, 0.08, darkTrim, 2.026, BASE_Y0 + 0.27, -0.9 + i * 0.16, printer);

  // touch screen panel hung on the front right of the base, tilted up
  const screen = makeScreen();
  track(screen.texture);
  const pod = new THREE.Group();
  pod.position.set(1.38, BASE_Y0 + 0.36, 2.16);
  pod.rotation.set(-0.42, -0.08, 0);
  printer.add(pod);
  rbox(0.98, 0.64, 0.1, 0.05, powderCoat, 0, 0, 0, pod);
  rbox(0.9, 0.56, 0.02, 0.025, glassBlack, 0, 0, 0.045, pod);
  const screenMat = track(new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false }));
  const screenMesh = add(cached("screen", () => new THREE.PlaneGeometry(0.82, 0.5125)), screenMat, 0, 0, 0.057, pod);
  noShadow.add(screenMesh);
  rbox(0.36, 0.14, 0.2, 0.04, darkTrim, 0, -0.12, -0.1, pod); // hinge into the base

  // portal frame: two uprights and a top bar, with covers over the Z motors
  for (const x of [-FRAME_X, FRAME_X]) {
    const h = FRAME_TOP - BASE_TOP;
    rbox(0.36, h, 0.52, 0.07, anodisedV, x, BASE_TOP + h / 2, FRAME_Z, printer, 5);
    rbox(0.08, h - 0.6, 0.02, 0.01, darkTrim, x - Math.sign(x) * 0.181, BASE_TOP + h / 2, FRAME_Z, printer); // inner slot
    rbox(0.62, 0.62, 0.78, 0.1, powderCoat, x, BASE_TOP + 0.3, FRAME_Z, printer, 5); // Z motor cover
  }
  rbox(2 * FRAME_X + 0.36, 0.36, 0.52, 0.07, anodisedH, 0, FRAME_TOP + 0.18, FRAME_Z, printer, 5);
  for (const x of [-FRAME_X, FRAME_X]) rbox(0.44, 0.44, 0.6, 0.08, powderCoat, x, FRAME_TOP + 0.18, FRAME_Z, printer, 5); // corner caps

  // the bed: carriage, heated aluminium plate, magnetic PEI sheet
  const bed = new THREE.Group();
  printer.add(bed);
  box(2.7, 0.05, 2.7, darkTrim, 0, BASE_TOP + 0.09, 0, bed);
  for (const x of [-0.95, 0.95]) for (const z of [-0.8, 0.8]) rbox(0.2, 0.08, 0.32, 0.02, plateAlu, x, BASE_TOP + 0.08, z, bed);
  rbox(2.62, 0.07, 2.62, 0.02, plateAlu, 0, BED_TOP - 0.05, 0, bed);
  rbox(2.56, 0.018, 2.56, 0.012, pei, 0, BED_TOP - 0.009, 0, bed);
  for (const x of [-0.7, 0.7]) rbox(0.34, 0.012, 0.14, 0.03, pei, x, BED_TOP - 0.009, 1.33, bed); // sheet pull tabs

  // ---------- X gantry (rides up the frame with the print) ----------
  const gantry = new THREE.Group();
  printer.add(gantry);
  const beamLen = 2 * FRAME_X - 0.36;
  rbox(beamLen, 0.36, 0.4, 0.06, anodisedH, 0, BEAM_DY, FRAME_Z + 0.5, gantry, 5);
  box(beamLen - 0.2, 0.09, 0.05, railSteel, 0, BEAM_DY - 0.02, FRAME_Z + 0.725, gantry); // linear rail
  for (let i = 0; i < 13; i += 1) cyl(0.018, 0.018, 0.012, darkTrim, -1.5 + i * 0.25, BEAM_DY - 0.02, FRAME_Z + 0.755, gantry, 12).rotation.x = Math.PI / 2;
  for (const x of [-FRAME_X, FRAME_X]) {
    rbox(0.5, 0.6, 0.36, 0.06, powderCoat, x, BEAM_DY, FRAME_Z + 0.36, gantry, 5); // Z carriages
  }
  rbox(0.46, 0.46, 0.5, 0.06, powderCoat, -FRAME_X + 0.42, BEAM_DY, FRAME_Z + 0.28, gantry, 5); // X motor cover

  // print head (moves left-right on the rail). Origin = nozzle tip.
  const head = new THREE.Group();
  gantry.add(head);
  const headBack = FRAME_Z + 0.77 - NOZZLE_Z; // rail face, relative to the nozzle
  rbox(0.5, 0.42, 0.12, 0.03, plateAlu, 0, BEAM_DY - 0.02, headBack + 0.04, head); // rail carriage
  rbox(0.7, 0.92, 0.62, 0.1, headBody, 0, 0.72, headBack + 0.39, head, 5);
  const cover = rbox(0.66, 0.84, 0.06, 0.05, orangeCover, 0, 0.73, headBack + 0.71, head, 5);
  cover.name = "cover";
  // fan behind a round grille in the cover
  const fanZ = headBack + 0.745;
  cyl(0.2, 0.2, 0.03, darkTrim, 0, 0.78, fanZ - 0.01, head, 40).rotation.x = Math.PI / 2;
  const blades = new THREE.Group();
  blades.position.set(0, 0.78, fanZ + 0.006);
  head.add(blades);
  for (let i = 0; i < 9; i += 1) {
    const blade = box(0.15, 0.055, 0.008, fanBlade, 0, 0, 0, blades);
    const a = (i / 9) * Math.PI * 2;
    blade.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0);
    blade.rotation.set(0.4, 0, a);
  }
  cyl(0.055, 0.055, 0.02, fanBlade, 0, 0, 0.005, blades, 24).rotation.x = Math.PI / 2;
  for (const r of [0.08, 0.13, 0.18]) {
    add(cached(`ring${r}`, () => new THREE.TorusGeometry(r, 0.008, 8, 48)), darkTrim, 0, 0.78, fanZ + 0.025, head);
  }
  for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) box(0.38, 0.012, 0.012, darkTrim, 0, 0.78, fanZ + 0.025, head).rotation.z = a;
  add(cached("bezel", () => new THREE.TorusGeometry(0.215, 0.018, 12, 64)), headBody, 0, 0.78, fanZ + 0.012, head);
  const statusLed = box(0.1, 0.018, 0.01, ledOrange, 0, 1.08, headBack + 0.745, head);
  noShadow.add(statusLed);
  // hotend: shroud, silicone sock, brass nozzle; LED ring lights the print
  rbox(0.52, 0.12, 0.46, 0.04, headBody, 0, 0.23, headBack + 0.36, head);
  rbox(0.26, 0.1, 0.22, 0.035, silicone, 0, 0.1, 0, head);
  cyl(0.045, 0.045, 0.035, brass, 0, 0.042, 0, head, 6);
  cyl(0.03, 0.006, 0.026, brass, 0, 0.013, 0, head, 20);
  const ring = add(cached("ledring", () => new THREE.TorusGeometry(0.22, 0.012, 8, 64)), ledOrange, 0, 0.165, 0, head);
  ring.rotation.x = Math.PI / 2;
  noShadow.add(ring);
  const glow = new THREE.PointLight("#ff7a2e", 0.55, 1.6, 2);
  glow.position.set(0, 0.12, 0.05);
  head.add(glow);
  // couplings on top: PTFE inlet and the head cable
  cyl(0.06, 0.06, 0.12, plateAlu, 0.1, 1.23, headBack + 0.35, head, 24);
  rbox(0.16, 0.1, 0.14, 0.03, darkTrim, -0.14, 1.22, headBack + 0.3, head);

  // ---------- spool on the right upright ----------
  rbox(0.72, 0.16, 0.2, 0.05, powderCoat, FRAME_X + 0.45, SPOOL.y, FRAME_Z, printer); // arm
  const spoolSpin = new THREE.Group();
  spoolSpin.position.copy(SPOOL);
  spoolSpin.rotation.z = Math.PI / 2;
  printer.add(spoolSpin);
  cyl(0.12, 0.12, 0.9, plateAlu, 0, 0, 0, spoolSpin, 32); // spindle
  const spoolTurn = new THREE.Group();
  spoolSpin.add(spoolTurn);
  for (const y of [-0.32, 0.32]) cyl(0.82, 0.82, 0.035, spoolFlange, 0, y, 0, spoolTurn, 72);
  for (const y of [-0.34, 0.34]) add(cached("flangeRim", () => new THREE.TorusGeometry(0.82, 0.02, 8, 72)), spoolFlange, 0, y, 0, spoolTurn).rotation.x = Math.PI / 2;
  cyl(0.66, 0.66, 0.6, spoolFilament, 0, 0, 0, spoolTurn, 72);
  cyl(0.26, 0.26, 0.66, spoolFlange, 0, 0, 0, spoolTurn, 40); // hub

  // shadows
  world.traverse((object) => {
    if (object.isMesh && !noShadow.has(object)) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });

  // ---------- the vase being printed: one continuous spiral bead ----------
  const turns = [];
  for (let L = 0; L < LAYERS; L += 1) turns.push(new THREE.TubeGeometry(new VaseTurn(L), SEGS, BEAD, RADIAL, false));
  const vaseGeo = track(mergeGeometries(turns));
  turns.forEach((g) => g.dispose());
  const PER_SEG = RADIAL * 6;
  const PER_LAYER = SEGS * PER_SEG;
  vaseGeo.setDrawRange(0, 0);
  const vase = add(vaseGeo, silkPla, 0, 0, 0, bed);
  vase.frustumCulled = false;
  vase.castShadow = true;
  vase.receiveShadow = true;
  const bottomShape = new THREE.Shape();
  const tmp = new THREE.Vector3();
  for (let i = 0; i <= 96; i += 1) {
    vasePoint(0, i / 96, tmp);
    if (i === 0) bottomShape.moveTo(tmp.x, -tmp.z);
    else bottomShape.lineTo(tmp.x, -tmp.z);
  }
  const bottomGeo = track(new THREE.ExtrudeGeometry(bottomShape, { depth: LAYER_H, bevelEnabled: false }));
  bottomGeo.rotateX(-Math.PI / 2);
  const bottom = add(bottomGeo, silkPla, 0, BED_TOP, 0, bed);
  bottom.receiveShadow = true;

  // ---------- moving cables: PTFE tube (with filament inside), head cable, bed cable ----------
  const q = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  const scl = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const cables = [];
  const makeCable = (radius, material, segments = 32, castShadow = true) => {
    const mesh = new THREE.InstancedMesh(
      cached(`tube${radius}`, () => new THREE.CylinderGeometry(radius, radius, 1, 10, 1, true)),
      material,
      segments,
    );
    mesh.frustumCulled = false;
    mesh.castShadow = castShadow;
    printer.add(mesh);
    const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
    const update = () => {
      curve.getPoint(0, a);
      for (let i = 0; i < segments; i += 1) {
        curve.getPoint((i + 1) / segments, b);
        dir.subVectors(b, a);
        const len = dir.length();
        q.setFromUnitVectors(up, dir.normalize());
        mid.addVectors(a, b).multiplyScalar(0.5);
        m.compose(mid, q, scl.set(1, len * 1.06, 1));
        mesh.setMatrixAt(i, m);
        a.copy(b);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    cables.push(mesh);
    return { curve, update };
  };
  const filamentCore = makeCable(0.0175, std({ color: ORANGE, roughness: 0.35 }), 40, false);
  const tube = makeCable(0.045, ptfe, 40, false);
  const headCable = makeCable(0.04, cableMat, 36);
  const bedCable = makeCable(0.035, cableMat, 20);

  const headTop = FRAME_Z + 0.77 - NOZZLE_Z + 0.35;
  const updateCables = (headX, tipY, bedZ) => {
    // spool (top front of the windings) -> PTFE inlet on the head
    const fromSpool = (c) => {
      c.v0.set(SPOOL.x - 0.1, SPOOL.y + 0.62, SPOOL.z + 0.28);
      c.v1.set(SPOOL.x - 0.4, SPOOL.y + 1.7, SPOOL.z + 0.9);
      c.v2.set(headX + 0.1, tipY + 2.6, NOZZLE_Z + headTop - 0.2);
      c.v3.set(headX + 0.1, tipY + 1.29, NOZZLE_Z + headTop);
    };
    fromSpool(tube.curve);
    tube.update();
    fromSpool(filamentCore.curve);
    filamentCore.update();

    let c = headCable.curve;
    c.v0.set(headX - 0.14, tipY + 1.27, NOZZLE_Z + headTop - 0.05);
    c.v1.set(headX - 0.14, tipY + 2.3, NOZZLE_Z + headTop - 0.3);
    c.v2.set(-FRAME_X + 0.9, FRAME_TOP + 0.9, FRAME_Z + 0.2);
    c.v3.set(-FRAME_X + 0.2, FRAME_TOP + 0.36, FRAME_Z);
    headCable.update();

    c = bedCable.curve;
    c.v0.set(0.6, BASE_TOP + 0.1, bedZ - 1.3);
    c.v1.set(0.6, BASE_TOP + 0.05, bedZ - 2.0);
    c.v2.set(0.6, BASE_TOP + 0.3, -1.75);
    c.v3.set(0.6, BASE_TOP - 0.05, -1.55);
    bedCable.update();
  };

  // ---------- theme: stronger glow and shadow on the dark card ----------
  const applyTheme = () => {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    floorMat.opacity = dark ? 0.42 : 0.2;
    contactMat.opacity = dark ? 1 : 0.85;
    ambientMat.opacity = dark ? 0.7 : 0.45;
    scene.environmentIntensity = dark ? 0.75 : 0.9;
    key.intensity = dark ? 1.8 : 2.1;
    glow.intensity = dark ? 1.1 : 0.55;
    if (!running) renderer.render(scene, camera);
  };
  const themeObserver = new MutationObserver(applyTheme);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  // ---------- animation ----------
  const printTime = LAYER_TIME * LAYERS;
  const cycle = printTime + HOLD_TIME + RESET_TIME;
  let elapsed = reducedMotion ? printTime * 0.7 : 0;
  let pointerX = 0;
  let pointerY = 0;
  let viewX = 0;
  let viewY = 0;
  const start = vasePoint(0, 0, new THREE.Vector3());
  const startTip = start.y + BEAD;
  const parkX = -1.1;
  const parkZ = -0.9; // bed slides forward to present the part
  let lastX = start.x;
  let lastZ = start.z;
  let lastTip = startTip;
  const p = new THREE.Vector3();

  const update = (time, delta) => {
    const t = ((elapsed % cycle) + cycle) % cycle; // never negative
    let headX;
    let partZ;
    let tipY;
    let done = false;
    let opacity = 1;

    if (t < printTime) {
      const layer = Math.floor(t / LAYER_TIME);
      const u = (t - layer * LAYER_TIME) / LAYER_TIME;
      vasePoint(layer, u, p);
      headX = p.x;
      partZ = p.z;
      tipY = p.y + BEAD;
      lastX = headX;
      lastZ = partZ;
      lastTip = tipY;
      vaseGeo.setDrawRange(0, layer * PER_LAYER + Math.floor(u * SEGS) * PER_SEG);
    } else {
      done = true;
      vaseGeo.setDrawRange(0, LAYERS * PER_LAYER);
      const k = ease((t - printTime) / 1.2);
      headX = THREE.MathUtils.lerp(lastX, parkX, k);
      partZ = THREE.MathUtils.lerp(lastZ, parkZ, k);
      tipY = lastTip + 0.35 * k;
      if (t >= printTime + HOLD_TIME) {
        const r = (t - printTime - HOLD_TIME) / RESET_TIME;
        opacity = 1 - smoothstep(r * 2.2);
        const back = ease(r);
        headX = THREE.MathUtils.lerp(parkX, start.x, back);
        partZ = THREE.MathUtils.lerp(parkZ, start.z, back);
        tipY = THREE.MathUtils.lerp(lastTip + 0.35, startTip, back);
      }
    }

    silkPla.transparent = opacity < 1;
    silkPla.opacity = opacity;
    vase.visible = opacity > 0.01;
    bottom.visible = opacity > 0.01 && (t > LAYER_TIME * 0.4 || t >= printTime);

    gantry.position.y = tipY;
    head.position.set(headX, 0, NOZZLE_Z);
    bed.position.z = NOZZLE_Z - partZ; // the bed slings front to back
    blades.rotation.z = -time * 22;
    spoolTurn.rotation.y = elapsed * 0.3;
    // the LED ring breathes gently while printing
    glow.intensity = (document.documentElement.getAttribute("data-theme") === "dark" ? 1.1 : 0.55) * (done ? 0.6 : 0.9 + 0.1 * Math.sin(time * 3));
    updateCables(headX, tipY, bed.position.z);
    screen.draw(t < printTime ? t / printTime : 1, done);

    // slow, slight orbit with eased pointer parallax
    const follow = 1 - Math.exp(-delta * 3);
    viewX += (pointerX - viewX) * follow;
    viewY += (pointerY - viewY) * follow;
    const orbit = reducedMotion ? 0.42 : 0.42 + Math.sin(time * 0.12) * 0.12 + viewX * 0.08;
    const radius = 17.5;
    camera.position.set(target.x + Math.sin(orbit) * radius, 4.3 + viewY * 0.45, target.z + Math.cos(orbit) * radius);
    camera.lookAt(target);
  };

  // ---------- sizing ----------
  let running = false;
  const resize = () => {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width / height < 1 ? 36 : 26;
    camera.updateProjectionMatrix();
    if (!running) renderer.render(scene, camera);
  };
  update(0, 0);
  applyTheme();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  resize();

  const onPointer = (event) => {
    const rect = container.getBoundingClientRect();
    pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
  };
  if (!reducedMotion) window.addEventListener("pointermove", onPointer, { passive: true });

  // ---------- loop (paused when not visible) ----------
  const timer = new THREE.Timer();
  let frame = 0;
  let onScreen = true;
  let lastFrameAt = 0;

  const render = (timestamp) => {
    timer.update(timestamp);
    // a frame timestamp can be a hair older than the timer reset
    const delta = Math.max(0, Math.min(timer.getDelta(), 0.05));
    if (!reducedMotion) elapsed += delta;
    update(timer.getElapsed(), delta);
    renderer.render(scene, camera);
  };

  const loop = (timestamp) => {
    frame = requestAnimationFrame(loop);
    // Small tolerance so a 60 Hz screen still gets every second frame.
    if (minFrameMs && timestamp - lastFrameAt < minFrameMs - 2) return;
    lastFrameAt = timestamp;
    render(timestamp);
  };

  const setRunning = (shouldRun) => {
    if (reducedMotion) return;
    if (shouldRun && !running) {
      running = true;
      timer.reset();
      frame = requestAnimationFrame(loop);
    } else if (!shouldRun && running) {
      running = false;
      cancelAnimationFrame(frame);
    }
  };

  const intersection = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    setRunning(onScreen && !document.hidden);
  });
  intersection.observe(container);
  const onVisibility = () => setRunning(onScreen && !document.hidden);
  document.addEventListener("visibilitychange", onVisibility);

  render();
  onReady?.();
  setRunning(true);

  return {
    dispose() {
      setRunning(false);
      intersection.disconnect();
      resizeObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      scene.traverse((object) => {
        if (object.isMesh && object.material && !disposables.includes(object.material)) {
          object.material.dispose?.();
        }
      });
      disposables.forEach((item) => item.dispose());
      cables.forEach((mesh) => mesh.dispose());
      timer.dispose();
      envTexture.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
