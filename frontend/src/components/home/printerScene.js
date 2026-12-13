// Realistic desktop 3D printer animation for the home page hero (three.js).
//
// An open-frame "bed-slinger" printer stands on a wooden workshop desk.
// The bed moves front-to-back (Y), the print head moves left-to-right (X)
// and the whole gantry climbs one layer at a time (Z) on two lead screws,
// exactly like a real machine. It prints a lattice cube: magenta outer
// walls, then cyan cross-hatched infill that changes direction every layer.
// Spare spools and a finished vase sit on the desk. Nothing is downloaded:
// every part is generated here.
//
// Loaded on demand by Printer3D.jsx, so three.js never delays the first
// paint. Rendering pauses when the hero is off-screen or the tab is hidden.

import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// Units: 1 = 100 mm.
const LAYERS = 24;
const LAYER_H = 0.042;
const PART = 1.05; // lattice cube size
const INFILL = 5; // infill lines per layer
const LAYER_TIME = 0.95; // seconds per layer
const HOLD_TIME = 2.6;
const RESET_TIME = 1.6;
const BED_TOP = 0.62; // world height of the print surface
const MAGENTA = "#e11d48";
const CYAN = "#06b6d4";

// ---------- canvas textures ----------
const canvasTexture = (width, height, draw, srgb = true) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

// Oak desk top with long grain.
const woodTexture = () =>
  canvasTexture(1024, 512, (ctx, w, h) => {
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, "#b88b5c");
    base.addColorStop(1, "#a97c4f");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i += 1) {
      const y = Math.random() * h;
      const tone = Math.random() > 0.5 ? "rgba(90, 55, 25, 0.16)" : "rgba(240, 205, 160, 0.14)";
      ctx.strokeStyle = tone;
      ctx.lineWidth = 0.6 + Math.random() * 2.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) {
        ctx.lineTo(x, y + Math.sin(x / 140 + i) * 3 + Math.sin(x / 37) * 0.8);
      }
      ctx.stroke();
    }
    // planks
    ctx.fillStyle = "rgba(60, 35, 15, 0.22)";
    ctx.fillRect(0, h * 0.33, w, 2);
    ctx.fillRect(0, h * 0.67, w, 2);
  });

// Textured black PEI build sheet with a faint grid.
const peiTexture = () =>
  canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#1c1d22";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 18000; i += 1) {
      const v = 30 + Math.floor(Math.random() * 40);
      ctx.fillStyle = `rgba(${v}, ${v}, ${v + 4}, 0.6)`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.3, 1.3);
    }
    ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
    ctx.lineWidth = 1;
    for (let i = 32; i < w; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }
  });

// Filament windings on a spool (bump map).
const windingTexture = () =>
  canvasTexture(
    16,
    256,
    (ctx, w, h) => {
      for (let y = 0; y < h; y += 1) {
        const v = Math.round(128 + 127 * Math.sin((y / h) * Math.PI * 2 * 48));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, w, 1);
      }
    },
    false,
  );

const softShadowTexture = () =>
  canvasTexture(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "rgba(40,25,10,0.45)");
    g.addColorStop(0.6, "rgba(40,25,10,0.15)");
    g.addColorStop(1, "rgba(40,25,10,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });

function makeScreen() {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 200;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  let last = "";
  const draw = (progress, layer, state) => {
    const pct = Math.round(progress * 100);
    const key = `${state}|${pct}|${layer}`;
    if (key === last) return;
    last = key;
    ctx.fillStyle = "#0d1020";
    ctx.fillRect(0, 0, 320, 200);
    ctx.fillStyle = "#1e1b4b";
    ctx.fillRect(0, 0, 320, 34);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 16px Arial, sans-serif";
    ctx.fillText("lattice_cube.gcode", 12, 23);
    ctx.fillStyle = state === "COMPLETE" ? "#84cc16" : "#f43f5e";
    ctx.font = "700 18px Arial, sans-serif";
    ctx.fillText(state, 14, 68);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 54px Arial, sans-serif";
    ctx.fillText(`${pct}%`, 14, 128);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 15px Arial, sans-serif";
    ctx.fillText(`Layer ${layer}/${LAYERS}   215°C / 60°C`, 14, 160);
    ctx.fillStyle = "#26304a";
    ctx.fillRect(14, 174, 292, 10);
    ctx.fillStyle = "#06b6d4";
    ctx.fillRect(14, 174, 292 * progress, 10);
    texture.needsUpdate = true;
  };
  return { texture, draw };
}

// 2020 aluminium extrusion profile with four T-slots.
function extrusionShape(size = 0.2) {
  const s = size / 2;
  const w = size * 0.15;
  const d = size * 0.22;
  const pts = [
    [-s, -s], [-w, -s], [-w, -s + d], [w, -s + d], [w, -s], [s, -s],
    [s, -w], [s - d, -w], [s - d, w], [s, w], [s, s],
    [w, s], [w, s - d], [-w, s - d], [-w, s], [-s, s],
    [-s, w], [-s + d, w], [-s + d, -w], [-s, -w],
  ];
  return new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
}

// Nozzle path for one layer: perimeter first, then zig-zag infill.
// u in [0, 1). Returns the nozzle position on the part and how many
// perimeter / infill lines of this layer have been started.
function layerPath(layer, u) {
  const h = PART / 2 - 0.03;
  if (u < 0.45) {
    const s = (u / 0.45) * 4;
    const k = Math.max(0, Math.min(3, Math.floor(s)));
    const f = s - k;
    const corners = [[-h, -h], [h, -h], [h, h], [-h, h], [-h, -h]];
    const [x0, z0] = corners[k];
    const [x1, z1] = corners[k + 1];
    return { x: x0 + (x1 - x0) * f, z: z0 + (z1 - z0) * f, perim: k + 1, infill: 0 };
  }
  const v = ((u - 0.45) / 0.55) * INFILL;
  const j = Math.max(0, Math.min(INFILL - 1, Math.floor(v)));
  const f = v - j;
  const offset = -h + ((j + 1) * (2 * h)) / (INFILL + 1);
  const along = (j % 2 === 0 ? -h + 2 * h * f : h - 2 * h * f);
  return layer % 2 === 0
    ? { x: along, z: offset, perim: 4, infill: j + 1 }
    : { x: offset, z: along, perim: 4, infill: j + 1 };
}

export function createPrinterScene(container, { reducedMotion = false, onReady } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "default" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;
  scene.environmentIntensity = 0.8;

  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 100);
  const target = new THREE.Vector3(0.2, 2.55, 0);

  // ---------- lights: warm workshop key light, cool fill ----------
  scene.add(new THREE.HemisphereLight("#fff6ea", "#3b2a1a", 0.65));
  const key = new THREE.DirectionalLight("#fff1dc", 2.2);
  key.position.set(4, 10, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -6;
  key.shadow.camera.right = 6;
  key.shadow.camera.top = 6;
  key.shadow.camera.bottom = -6;
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 30;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight("#c7d7ff", 0.8);
  fill.position.set(-7, 5, 2);
  scene.add(fill);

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
  const rbox = (w, h, d, r, m, x, y, z, parent) =>
    add(cached(`r${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 3, r)), m, x, y, z, parent);
  const cyl = (rt, rb, h, m, x, y, z, parent, seg = 24) =>
    add(cached(`c${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), m, x, y, z, parent);

  // ---------- materials ----------
  const blackAlu = std({ color: "#202228", metalness: 0.7, roughness: 0.38 });
  const steel = std({ color: "#dfe3e8", metalness: 1, roughness: 0.16 });
  const chrome = std({ color: "#f4f6f8", metalness: 1, roughness: 0.06 });
  const plateAlu = std({ color: "#b9bfc8", metalness: 0.9, roughness: 0.32 });
  const printedPart = std({ color: MAGENTA, metalness: 0.05, roughness: 0.45 }); // printer's own printed parts
  const darkPlastic = std({ color: "#25272d", metalness: 0.05, roughness: 0.55 });
  const brass = std({ color: "#c9973a", metalness: 1, roughness: 0.28 });
  const pcb = std({ color: "#111216", metalness: 0.2, roughness: 0.5 });
  const peiMap = track(peiTexture());
  const pei = std({ map: peiMap, metalness: 0.1, roughness: 0.75 });
  const motorMat = std({ color: "#15161a", metalness: 0.5, roughness: 0.45 });
  const windBump = track(windingTexture());
  windBump.wrapS = THREE.RepeatWrapping;
  windBump.wrapT = THREE.RepeatWrapping;
  const woodMap = track(woodTexture());
  const wood = std({ map: woodMap, roughness: 0.62, metalness: 0 });
  const wallMagenta = phys({ color: MAGENTA, roughness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const infillCyan = phys({ color: CYAN, roughness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const fanBlade = std({ color: "#30333a", roughness: 0.6 });
  const ledBlue = track(new THREE.MeshBasicMaterial({ color: "#7dd3fc", toneMapped: false }));

  const world = new THREE.Group();
  scene.add(world);

  // ---------- desk ----------
  const desk = box(14, 0.3, 9, wood, 0, -0.15, 0, world);
  desk.receiveShadow = true;
  const contactTex = track(softShadowTexture());
  const contactMat = track(new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false }));
  const contact = add(cached("contact", () => new THREE.PlaneGeometry(6.5, 6.5)), contactMat, 0, 0.004, 0, world);
  contact.rotation.x = -Math.PI / 2;

  // ---------- printer ----------
  const printer = new THREE.Group();
  world.add(printer);

  const profile = extrusionShape(0.2);
  const extrusion = (length, axis, x, y, z) => {
    const g = cached(`e${length}`, () => {
      const geo = new THREE.ExtrudeGeometry(profile, { depth: length, bevelEnabled: false, curveSegments: 8 });
      geo.translate(0, 0, -length / 2);
      return geo;
    });
    const mesh = add(g, blackAlu, x, y, z, printer);
    if (axis === "x") mesh.rotation.y = Math.PI / 2;
    if (axis === "y") mesh.rotation.x = Math.PI / 2;
    return mesh;
  };

  // base frame: two long rails front-to-back, joined by front and back plates
  for (const x of [-1.45, 1.45]) extrusion(4.6, "z", x, 0.12, 0);
  box(3.4, 0.42, 0.08, blackAlu, 0, 0.21, 2.32, printer);
  box(3.4, 0.42, 0.08, blackAlu, 0, 0.21, -2.32, printer);
  for (const x of [-1.6, 1.6]) for (const z of [-2.2, 2.2]) cyl(0.12, 0.14, 0.04, darkPlastic, x, 0.02, z, printer, 16);

  // vertical frame (inverted U)
  const frameH = 4.5;
  for (const x of [-2.05, 2.05]) extrusion(frameH, "y", x, frameH / 2 + 0.02, -0.3);
  extrusion(4.3, "x", 0, frameH + 0.02, -0.3);
  for (const x of [-2.05, 2.05]) box(0.5, 0.5, 0.06, blackAlu, x * 0.88, 0.45, -0.3 + 0.13, printer); // brackets

  // Y axis: smooth rods and the moving bed
  for (const x of [-0.85, 0.85]) {
    const rod = cyl(0.04, 0.04, 4.4, chrome, x, 0.36, 0, printer, 16);
    rod.rotation.x = Math.PI / 2;
    for (const z of [-2.2, 2.2]) rbox(0.2, 0.18, 0.12, 0.03, printedPart, x, 0.33, z, printer);
  }
  motorCube(0, 0.33, -2.55, printer); // Y motor at the back

  const bed = new THREE.Group();
  printer.add(bed);
  box(2.4, 0.06, 2.4, plateAlu, 0, 0.47, 0, bed); // bed carriage
  for (const x of [-0.85, 0.85]) for (const z of [-0.7, 0.7]) cyl(0.07, 0.07, 0.2, steel, x, 0.4, z, bed, 16).rotation.x = Math.PI / 2;
  box(2.95, 0.05, 2.95, pcb, 0, 0.555, 0, bed); // heated bed
  box(2.85, 0.012, 2.85, pei, 0, BED_TOP - 0.006, 0, bed); // PEI sheet
  box(0.08, 0.03, 0.04, ledBlue, 1.3, 0.56, 1.48, bed); // heater LED

  // Z axis: two motors with lead screws, two vertical rods
  for (const x of [-1.72, 1.72]) {
    motorCube(x, 0.42, -0.3, printer);
    cyl(0.04, 0.04, 3.9, steel, x, 2.6, -0.3, printer, 12); // lead screw
    cyl(0.035, 0.035, 3.9, chrome, x, 2.6, -0.62, printer, 12); // smooth rod
  }

  // X gantry (moves up a layer at a time)
  const gantry = new THREE.Group();
  printer.add(gantry);
  for (const x of [-1.72, 1.72]) rbox(0.42, 0.85, 0.62, 0.05, printedPart, x, 1.08, -0.45, gantry); // X ends
  motorCube(-2.05, 1.08, -0.1, gantry); // X motor
  for (const y of [0.88, 1.3]) {
    const rod = cyl(0.035, 0.035, 3.6, chrome, 0, y, -0.25, gantry, 16);
    rod.rotation.z = Math.PI / 2;
  }
  box(3.3, 0.04, 0.01, motorMat, 0, 1.09, -0.18, gantry); // belt

  // print head (moves left-right on the gantry)
  const head = new THREE.Group();
  gantry.add(head);
  rbox(0.55, 0.62, 0.42, 0.06, printedPart, 0, 1.0, 0.02, head); // carriage + extruder body
  cyl(0.035, 0.035, 0.3, steel, 0, 0.55, 0, head, 12); // heat break
  rbox(0.42, 0.42, 0.42, 0.03, motorMat, 0, 1.52, -0.05, head); // extruder motor
  box(0.44, 0.06, 0.44, plateAlu, 0, 1.75, -0.05, head);
  // hotend fan
  const fanZ = 0.25;
  rbox(0.4, 0.4, 0.06, 0.03, darkPlastic, 0, 0.98, fanZ, head);
  const blades = new THREE.Group();
  blades.position.set(0, 0.98, fanZ + 0.035);
  head.add(blades);
  for (let i = 0; i < 7; i += 1) {
    const blade = box(0.15, 0.05, 0.01, fanBlade, 0, 0, 0, blades);
    const a = (i / 7) * Math.PI * 2;
    blade.position.set(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0);
    blade.rotation.set(0.35, 0, a);
  }
  // heatsink, heater block, silicone sock and brass nozzle (tip at y = 0)
  for (let i = 0; i < 7; i += 1) cyl(0.11, 0.11, 0.012, plateAlu, 0, 0.26 + i * 0.028, 0, head, 20);
  box(0.24, 0.1, 0.18, plateAlu, 0, 0.14, 0, head);
  rbox(0.27, 0.11, 0.21, 0.03, std({ color: "#3a3d45", roughness: 0.9 }), 0, 0.14, 0, head);
  cyl(0.05, 0.05, 0.04, brass, 0, 0.07, 0, head, 6);
  cyl(0.033, 0.006, 0.055, brass, 0, 0.028, 0, head, 16);
  // part-cooling duct
  rbox(0.12, 0.26, 0.22, 0.03, darkPlastic, 0.27, 0.22, 0.02, head).rotation.z = 0.35;

  // spool on top of the frame, feeding the extruder
  const spool = new THREE.Group();
  spool.position.set(0.55, frameH + 0.82, -0.3);
  printer.add(spool);
  box(0.16, 0.7, 0.16, printedPart, -0.55, -0.42, 0, spool); // holder arm
  const spoolSpin = new THREE.Group();
  spoolSpin.rotation.z = Math.PI / 2;
  spool.add(spoolSpin);
  const spoolTurn = new THREE.Group();
  spoolSpin.add(spoolTurn);
  const spoolFilament = std({ color: MAGENTA, roughness: 0.35, bumpMap: windBump, bumpScale: 1.4 });
  for (const y of [-0.24, 0.24]) cyl(0.72, 0.72, 0.03, darkPlastic, 0, y, 0, spoolTurn, 40);
  cyl(0.58, 0.58, 0.45, spoolFilament, 0, 0, 0, spoolTurn, 48);
  cyl(0.18, 0.18, 0.5, plateAlu, 0, 0, 0, spoolTurn, 24);

  // control screen on the front plate
  const screen = makeScreen();
  track(screen.texture);
  const screenGroup = new THREE.Group();
  screenGroup.position.set(1.05, 0.33, 2.42);
  screenGroup.rotation.x = -0.35;
  printer.add(screenGroup);
  rbox(1.0, 0.62, 0.12, 0.04, darkPlastic, 0, 0, 0, screenGroup);
  const screenMat = track(new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false }));
  add(cached("screen", () => new THREE.PlaneGeometry(0.84, 0.525)), screenMat, 0, 0, 0.062, screenGroup);
  cyl(0.07, 0.07, 0.06, plateAlu, 0.62, 0.34, 2.43, printer, 20).rotation.x = Math.PI / 2; // knob

  // power supply behind the right upright
  rbox(0.5, 1.4, 0.9, 0.03, std({ color: "#2b2e35", metalness: 0.6, roughness: 0.4 }), 2.45, 1.2, -0.3, printer);

  function motorCube(x, y, z, parent) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    box(0.42, 0.07, 0.42, plateAlu, 0, 0.18, 0, group);
    box(0.4, 0.3, 0.4, motorMat, 0, 0, 0, group);
    box(0.42, 0.07, 0.42, plateAlu, 0, -0.18, 0, group);
    return group;
  }

  // ---------- the part being printed (instanced lines) ----------
  const lineGeo = cached("line", () => new THREE.BoxGeometry(1, 1, 1));
  const walls = new THREE.InstancedMesh(lineGeo, wallMagenta, LAYERS * 4);
  const infill = new THREE.InstancedMesh(lineGeo, infillCyan, LAYERS * INFILL);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const h = PART / 2 - 0.03;
  const lineW = 0.06;
  for (let L = 0; L < LAYERS; L += 1) {
    const y = BED_TOP + LAYER_H * (L + 0.5);
    const edges = [
      [0, -h, PART, lineW], // along X, front
      [h, 0, lineW, PART], // along Z, right
      [0, h, PART, lineW], // along X, back
      [-h, 0, lineW, PART], // along Z, left
    ];
    edges.forEach(([x, z, sx, sz], k) => {
      m.compose(pos.set(x, y, z), q, scl.set(sx, LAYER_H * 0.94, sz));
      walls.setMatrixAt(L * 4 + k, m);
    });
    for (let j = 0; j < INFILL; j += 1) {
      const offset = -h + ((j + 1) * (2 * h)) / (INFILL + 1);
      if (L % 2 === 0) m.compose(pos.set(0, y, offset), q, scl.set(2 * h, LAYER_H * 0.9, lineW * 0.8));
      else m.compose(pos.set(offset, y, 0), q, scl.set(lineW * 0.8, LAYER_H * 0.9, 2 * h));
      infill.setMatrixAt(L * INFILL + j, m);
    }
  }
  walls.count = 0;
  infill.count = 0;
  bed.add(walls, infill);

  // ---------- desk props ----------
  const prop = (spoolColor, x, z, rotY) => {
    const g = new THREE.Group();
    g.position.set(x, 0.6, z);
    g.rotation.set(0, rotY, Math.PI / 2);
    world.add(g);
    const mat = std({ color: spoolColor, roughness: 0.35, bumpMap: windBump, bumpScale: 1.2 });
    for (const y of [-0.22, 0.22]) cyl(0.6, 0.6, 0.03, darkPlastic, 0, y, 0, g, 40);
    cyl(0.48, 0.48, 0.42, mat, 0, 0, 0, g, 40);
    cyl(0.15, 0.15, 0.46, plateAlu, 0, 0, 0, g, 20);
    return g;
  };
  prop(MAGENTA, -4.1, -1.2, 0.3);
  prop("#e2e8f0", -3.3, -2.4, -0.2);
  prop(CYAN, 4.4, -1.9, 0.5);

  // a finished twisted vase on the desk
  const vasePts = [];
  for (let i = 0; i <= 24; i += 1) {
    const t = i / 24;
    vasePts.push(new THREE.Vector2(0.28 + 0.16 * Math.sin(Math.PI * (0.15 + 0.8 * t)) - 0.08 * t, t * 1.2));
  }
  const vaseGeo = track(new THREE.LatheGeometry(vasePts, 48));
  const vase = add(vaseGeo, phys({ color: CYAN, roughness: 0.3, clearcoat: 0.4, side: THREE.DoubleSide }), 3.6, 0, 1.7, world);
  vase.rotation.y = 0.4;

  // shadows
  world.traverse((object) => {
    if (object.isMesh && object !== contact) {
      object.castShadow = object !== desk;
      object.receiveShadow = true;
    }
  });

  // ---------- filament from the spool into the extruder ----------
  const segments = 24;
  const tube = new THREE.InstancedMesh(
    cached("tube", () => new THREE.CylinderGeometry(0.018, 0.018, 1, 8, 1, true)),
    std({ color: MAGENTA, roughness: 0.4 }),
    segments,
  );
  tube.frustumCulled = false;
  printer.add(tube);
  const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const updateTube = (headX, gantryY) => {
    curve.v0.set(0.55, frameH + 0.82 - 0.58, -0.3);
    curve.v1.set(0.55, frameH + 0.1, 0.3);
    curve.v2.set(headX, gantryY + 2.6, 0.3);
    curve.v3.set(headX, gantryY + 1.78, -0.05);
    curve.getPoint(0, a);
    for (let i = 0; i < segments; i += 1) {
      curve.getPoint((i + 1) / segments, b);
      dir.subVectors(b, a);
      const len = dir.length();
      q.setFromUnitVectors(up, dir.normalize());
      mid.addVectors(a, b).multiplyScalar(0.5);
      m.compose(mid, q, scl.set(1, len * 1.05, 1));
      tube.setMatrixAt(i, m);
      a.copy(b);
    }
    tube.instanceMatrix.needsUpdate = true;
  };

  // ---------- animation ----------
  let elapsed = reducedMotion ? LAYER_TIME * LAYERS * 0.68 : 0;
  let pointerX = 0;
  let pointerY = 0;
  const printTime = LAYER_TIME * LAYERS;
  const cycle = printTime + HOLD_TIME + RESET_TIME;
  const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
  let lastX = 0;
  let lastZ = 0;

  const update = (time) => {
    const t = ((elapsed % cycle) + cycle) % cycle; // never negative
    let layer;
    let headX;
    let partZ;
    let state = "PRINTING";
    let opacity = 1;

    if (t < printTime) {
      layer = Math.floor(t / LAYER_TIME);
      const u = (t % LAYER_TIME) / LAYER_TIME;
      const p = layerPath(layer, u);
      headX = p.x;
      partZ = p.z;
      lastX = headX;
      lastZ = partZ;
      walls.count = layer * 4 + p.perim;
      infill.count = layer * INFILL + p.infill;
    } else {
      layer = LAYERS;
      walls.count = LAYERS * 4;
      infill.count = LAYERS * INFILL;
      const k = ease(Math.min(1, (t - printTime) / 1));
      headX = THREE.MathUtils.lerp(lastX, -1.2, k); // park
      partZ = THREE.MathUtils.lerp(lastZ, -1.1, k); // present the part to the front
      if (t < printTime + HOLD_TIME) {
        state = "COMPLETE";
      } else {
        state = "NEXT JOB";
        const r = (t - printTime - HOLD_TIME) / RESET_TIME;
        opacity = Math.max(0, 1 - r * 2.2);
      }
    }

    wallMagenta.transparent = opacity < 1;
    infillCyan.transparent = opacity < 1;
    wallMagenta.opacity = opacity;
    infillCyan.opacity = opacity;
    walls.visible = opacity > 0.01;
    infill.visible = opacity > 0.01;

    // gantry climbs: nozzle tip sits on top of the current layer
    const layersDone = Math.min(layer + 1, LAYERS);
    const resetting = t >= printTime + HOLD_TIME;
    const gantryY = resetting
      ? BED_TOP + LAYER_H + (LAYERS * LAYER_H + 0.3) * (1 - ease((t - printTime - HOLD_TIME) / RESET_TIME))
      : BED_TOP + layersDone * LAYER_H + (t >= printTime ? 0.3 * ease(Math.min(1, (t - printTime) / 1)) : 0);
    gantry.position.y = gantryY - 0.0;
    head.position.x = headX;
    bed.position.z = -partZ; // the bed slings front to back
    blades.rotation.z = -time * 24;
    spoolTurn.rotation.y = elapsed * 0.4;
    updateTube(headX, gantryY);

    const progress = t < printTime ? t / printTime : 1;
    screen.draw(progress, Math.min(layer + 1, LAYERS), state);

    // slow orbit and a little pointer parallax
    const orbit = reducedMotion ? 0.5 : 0.5 + Math.sin(time * 0.1) * 0.18 + pointerX * 0.1;
    const radius = 15.2;
    camera.position.set(Math.sin(orbit) * radius, 6.3 + pointerY * 0.5, Math.cos(orbit) * radius);
    camera.lookAt(target);
  };

  // ---------- sizing ----------
  let running = false;
  const resize = () => {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width / height < 1 ? 40 : 30;
    camera.updateProjectionMatrix();
    if (!running) renderer.render(scene, camera);
  };
  update(0);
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

  const render = (timestamp) => {
    timer.update(timestamp);
    // a frame timestamp can be a hair older than the timer reset
    const delta = Math.max(0, Math.min(timer.getDelta(), 0.05));
    if (!reducedMotion) elapsed += delta;
    update(timer.getElapsed());
    renderer.render(scene, camera);
  };

  const loop = (timestamp) => {
    render(timestamp);
    frame = requestAnimationFrame(loop);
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
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      scene.traverse((object) => {
        if (object.isMesh && object.material && !disposables.includes(object.material)) {
          object.material.dispose?.();
        }
      });
      disposables.forEach((item) => item.dispose());
      walls.dispose();
      infill.dispose();
      tube.dispose();
      timer.dispose();
      envTexture.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
