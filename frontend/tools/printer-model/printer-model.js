// Procedural model of an open-frame Cartesian FDM desktop printer.
// Built in millimetres, exported in metres. Y is up, +Z is the front.
// Origin: floor level, centre of the footprint (good pivot for turntables).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const MM = 0.001;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ------------------------------------------------------------------ */
/* Textures (canvas, so they embed in the GLB as PNG)                  */
/* ------------------------------------------------------------------ */

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

// Height field -> normal map.
function normalFromHeight(height, size, strength) {
  const c = canvas(size, size);
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const n = V(-dx, -dy, 1).normalize();
      const i = (y * size + x) * 4;
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// Smooth tileable value noise.
function tileNoise(size, cells, seed) {
  const r = rng(seed);
  const grid = Array.from({ length: cells * cells }, r);
  const g = (x, y) => grid[((y % cells) + cells) % cells * cells + (((x % cells) + cells) % cells)];
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, fy = (y / size) * cells;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = g(x0, y0), b = g(x0 + 1, y0), c = g(x0, y0 + 1), d = g(x0 + 1, y0 + 1);
      out[y * size + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    }
  }
  return out;
}

function peiTextures() {
  const size = 256;
  const h = new Float32Array(size * size);
  const fine = tileNoise(size, 64, 7);
  const mid = tileNoise(size, 16, 11);
  const r = rng(3);
  for (let i = 0; i < h.length; i++) h[i] = fine[i] * 0.7 + mid[i] * 0.3 + r() * 0.25;

  const color = canvas(size, size);
  const cctx = color.getContext("2d");
  const cimg = cctx.createImageData(size, size);
  const rough = canvas(size, size);
  const rctx = rough.getContext("2d");
  const rimg = rctx.createImageData(size, size);
  for (let i = 0; i < h.length; i++) {
    // Powder-coated textured PEI: warm charcoal with a faint gold speckle.
    const v = 34 + h[i] * 22;
    cimg.data[i * 4] = v + 6; cimg.data[i * 4 + 1] = v + 3; cimg.data[i * 4 + 2] = v;
    cimg.data[i * 4 + 3] = 255;
    const ro = 150 + h[i] * 90; // glTF: roughness in G, metalness in B
    rimg.data[i * 4] = 255; rimg.data[i * 4 + 1] = ro; rimg.data[i * 4 + 2] = 18; rimg.data[i * 4 + 3] = 255;
  }
  cctx.putImageData(cimg, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  const mk = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 6);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return {
    map: mk(color, true),
    roughnessMap: mk(rough, false),
    normalMap: mk(normalFromHeight(h, size, 2.2), false),
  };
}

// Control screen: a print-status UI drawn with shapes only (no text).
function screenTexture() {
  const c = canvas(512, 320);
  const x = c.getContext("2d");
  const bg = x.createLinearGradient(0, 0, 0, 320);
  bg.addColorStop(0, "#14171c"); bg.addColorStop(1, "#0b0d10");
  x.fillStyle = bg; x.fillRect(0, 0, 512, 320);

  // status bar
  x.fillStyle = "#1d2229"; x.fillRect(0, 0, 512, 34);
  x.fillStyle = "#ff5500"; x.beginPath(); x.arc(22, 17, 7, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#59606b";
  [[44, 12, 60], [112, 12, 34]].forEach(([px, py, w]) => { x.fillRect(px, py, w, 10); });
  for (let i = 0; i < 4; i++) { x.fillStyle = i < 3 ? "#cfd4db" : "#4a515b"; x.fillRect(470 + i * 8, 24 - i * 4 - 4, 5, 6 + i * 4); }

  // progress ring
  const cx = 118, cy = 178, R = 78;
  x.lineCap = "round";
  x.lineWidth = 16; x.strokeStyle = "#262c35"; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.stroke();
  const grad = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  grad.addColorStop(0, "#ff7a2e"); grad.addColorStop(1, "#ff4d00");
  x.strokeStyle = grad; x.beginPath(); x.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.42); x.stroke();
  // vase silhouette in the ring
  x.fillStyle = "#ff5500";
  x.beginPath();
  x.moveTo(cx - 20, cy + 36); x.quadraticCurveTo(cx - 34, cy, cx - 16, cy - 34);
  x.lineTo(cx + 16, cy - 34); x.quadraticCurveTo(cx + 34, cy, cx + 20, cy + 36); x.closePath();
  x.globalAlpha = 0.25; x.fill(); x.globalAlpha = 1;
  x.beginPath();
  x.moveTo(cx - 20, cy + 36); x.quadraticCurveTo(cx - 30, cy + 14, cx - 27, cy + 6);
  x.lineTo(cx + 27, cy + 6); x.quadraticCurveTo(cx + 30, cy + 14, cx + 20, cy + 36); x.closePath(); x.fill();

  // temperature / speed tiles
  const tile = (ty, frac, color) => {
    x.fillStyle = "#1b2027"; x.beginPath(); x.roundRect(232, ty, 254, 54, 10); x.fill();
    x.fillStyle = color; x.beginPath(); x.arc(258, ty + 27, 11, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#2b323c"; x.beginPath(); x.roundRect(282, ty + 21, 184, 12, 6); x.fill();
    x.fillStyle = color; x.beginPath(); x.roundRect(282, ty + 21, 184 * frac, 12, 6); x.fill();
  };
  tile(60, 0.86, "#ff5500");
  tile(126, 0.58, "#ffb37a");
  tile(192, 0.71, "#9aa3af");
  // bottom buttons
  [[232, "#ff5500"], [320, "#2b323c"], [408, "#2b323c"]].forEach(([bx, col]) => {
    x.fillStyle = col; x.beginPath(); x.roundRect(bx, 262, 78, 40, 10); x.fill();
  });
  x.fillStyle = "#fff";
  x.fillRect(262, 274, 6, 16); x.fillRect(274, 274, 6, 16);            // pause
  x.fillStyle = "#cfd4db"; x.fillRect(350, 274, 18, 16);                 // stop
  x.beginPath(); x.arc(447, 282, 9, 0, Math.PI * 2); x.lineWidth = 4; x.strokeStyle = "#cfd4db"; x.stroke(); // settings
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Fine diagonal ridges for lead screws (normal map).
function threadNormal() {
  const size = 64;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const p = ((x + y) / size) * Math.PI * 2 * 2;
    h[y * size + x] = Math.abs(Math.sin(p));
  }
  const t = new THREE.CanvasTexture(normalFromHeight(h, size, 3));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

function materials() {
  const pei = peiTextures();
  const thread = threadNormal();
  thread.repeat.set(1, 90);
  const screen = screenTexture();
  const M = {
    frame: new THREE.MeshPhysicalMaterial({ name: "AnodizedBlack", color: 0x1a1b1e, metalness: 0.62, roughness: 0.4, clearcoat: 0.12, clearcoatRoughness: 0.55 }),
    orange: new THREE.MeshPhysicalMaterial({ name: "OrangePlastic", color: 0xff5a14, metalness: 0, roughness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.45 }),
    printed: new THREE.MeshPhysicalMaterial({ name: "PrintedPLA", color: 0xff5500, metalness: 0, roughness: 0.46, sheen: 0.3, sheenColor: new THREE.Color(0xffb27a), sheenRoughness: 0.5 }),
    filament: new THREE.MeshPhysicalMaterial({ name: "FilamentPLA", color: 0xff5a10, metalness: 0, roughness: 0.28, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
    rod: new THREE.MeshStandardMaterial({ name: "PolishedSteel", color: 0xdfe2e6, metalness: 1, roughness: 0.1 }),
    alu: new THREE.MeshStandardMaterial({ name: "BrushedAluminium", color: 0xc4c8cd, metalness: 1, roughness: 0.3 }),
    screw: new THREE.MeshStandardMaterial({ name: "LeadScrewSteel", color: 0xcfd3d8, metalness: 1, roughness: 0.22, normalMap: thread, normalScale: new THREE.Vector2(0.9, 0.9) }),
    brass: new THREE.MeshStandardMaterial({ name: "Brass", color: 0xd0a64e, metalness: 1, roughness: 0.25 }),
    motor: new THREE.MeshStandardMaterial({ name: "MotorBlack", color: 0x101113, metalness: 0.35, roughness: 0.52 }),
    bolt: new THREE.MeshStandardMaterial({ name: "BlackOxide", color: 0x16171a, metalness: 0.85, roughness: 0.35 }),
    rubber: new THREE.MeshStandardMaterial({ name: "Rubber", color: 0x0c0c0d, metalness: 0, roughness: 0.88 }),
    cable: new THREE.MeshStandardMaterial({ name: "CableSleeve", color: 0x141517, metalness: 0.05, roughness: 0.62 }),
    belt: new THREE.MeshStandardMaterial({ name: "BeltRubber", color: 0x0f1011, metalness: 0, roughness: 0.78 }),
    housing: new THREE.MeshPhysicalMaterial({ name: "HousingBlack", color: 0x15161a, metalness: 0.15, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.4 }),
    pei: new THREE.MeshStandardMaterial({ name: "TexturedPEI", color: 0xffffff, metalness: 1, roughness: 1, ...pei, normalScale: new THREE.Vector2(0.6, 0.6) }),
    screen: new THREE.MeshPhysicalMaterial({ name: "DisplayGlass", color: 0x000000, emissive: 0xffffff, emissiveMap: screen, emissiveIntensity: 1.15, map: screen, metalness: 0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 }),
    copper: new THREE.MeshStandardMaterial({ name: "PCBGreen", color: 0x1f3d2c, metalness: 0.2, roughness: 0.55 }),
    led: new THREE.MeshStandardMaterial({ name: "LedOrange", color: 0xff6a1a, emissive: 0xff5a00, emissiveIntensity: 2.2, roughness: 0.3 }),
    silicone: new THREE.MeshStandardMaterial({ name: "SiliconeSock", color: 0x2a2b2e, metalness: 0, roughness: 0.7 }),
    wireRed: new THREE.MeshStandardMaterial({ name: "WireRed", color: 0x9b1c14, roughness: 0.5 }),
  };
  return M;
}

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */

// T-slot aluminium profile (w x h mm, made of 20 mm modules), extruded along +Z.
function tslotShape(w, h) {
  const s = new THREE.Shape();
  const slotOpen = 6.2, lip = 1.8, cavity = 11, depth = 6;
  const pts = [];
  const side = (ax, ay, dx, dy, len, nx, ny) => {
    // walk one side from (ax,ay) in direction (dx,dy), notching each 20 mm module
    const modules = Math.round(len / 20);
    for (let m = 0; m < modules; m++) {
      const c = m * 20 + 10;
      const p = (t, inset) => [ax + dx * t + nx * inset, ay + dy * t + ny * inset];
      pts.push(p(c - slotOpen / 2, 0), p(c - slotOpen / 2, lip), p(c - cavity / 2, lip + 1.2),
        p(c - cavity / 2 + 1.5, depth), p(c + cavity / 2 - 1.5, depth), p(c + cavity / 2, lip + 1.2),
        p(c + slotOpen / 2, lip), p(c + slotOpen / 2, 0));
    }
  };
  const x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2, r = 1.5;
  pts.push([x0 + r, y0]);
  side(x0, y0, 1, 0, w, 0, 1);
  pts.push([x1 - r, y0], [x1, y0 + r]);
  side(x1, y0, 0, 1, h, -1, 0);
  pts.push([x1, y1 - r], [x1 - r, y1]);
  side(x1, y1, -1, 0, w, 0, -1);
  pts.push([x0 + r, y1], [x0, y1 - r]);
  side(x0, y1, 0, -1, h, 1, 0);
  pts.push([x0, y0 + r]);
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  // centre bores
  for (let mx = 0; mx < Math.round(w / 20); mx++) for (let my = 0; my < Math.round(h / 20); my++) {
    const hole = new THREE.Path();
    hole.absarc(x0 + 10 + mx * 20, y0 + 10 + my * 20, 2.1, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  return s;
}

function extrusion(w, h, len) {
  const g = new THREE.ExtrudeGeometry(tslotShape(w, h), { depth: len, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 0.3, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -len / 2);
  return g;
}

const rbox = (w, h, d, r = 1.5, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));
const cyl = (r, h, seg = 32, rTop = r) => new THREE.CylinderGeometry(rTop, r, h, seg);

class Builder {
  constructor(M) { this.M = M; this.root = new THREE.Group(); this.root.name = "FDM_Printer"; this.parts = {}; }
  part(name) {
    if (!this.parts[name]) { const g = new THREE.Group(); g.name = name; this.root.add(g); this.parts[name] = g; }
    return this.parts[name];
  }
  add(part, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
    const m = new THREE.Mesh(geo, this.M[mat]);
    m.position.set(...pos);
    m.rotation.set(...rot);
    this.part(part).add(m);
    return m;
  }
}

// NEMA17 stepper (42 x 42), shaft along +Y; returns nothing, adds meshes.
function nema17(b, part, pos, rot = [0, 0, 0], len = 40) {
  const g = new THREE.Group();
  const add = (geo, mat, p, r = [0, 0, 0]) => { const m = new THREE.Mesh(geo, b.M[mat]); m.position.set(...p); m.rotation.set(...r); g.add(m); };
  add(rbox(42.3, 8, 42.3, 1.2), "alu", [0, len - 4, 0]);
  add(rbox(41.6, len - 16, 41.6, 1.6), "motor", [0, len / 2, 0]);
  add(rbox(42.3, 8, 42.3, 1.2), "alu", [0, 4, 0]);
  add(cyl(11, 2), "alu", [0, len + 1, 0]);
  add(cyl(2.5, 22, 16), "rod", [0, len + 11, 0]);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(cyl(2.8, 1.4, 12), "bolt", [sx * 15.5, len + 0.7, sz * 15.5]);
  add(rbox(16, 8, 3, 1), "housing", [0, len / 2, 22.5]); // connector
  g.position.set(...pos); g.rotation.set(...rot);
  g.updateMatrixWorld(true);
  const p = b.part(part);
  for (const m of [...g.children]) { m.applyMatrix4(g.matrix); p.add(m); }
}

function bolt(b, part, pos, axis = "y") {
  const r = axis === "y" ? [0, 0, 0] : axis === "x" ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0];
  b.add(part, cyl(2.75, 3, 16), "bolt", pos, r);
}

function tube(points, radius, segs = 64, radial = 10, tension = 0.5) {
  const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", tension);
  return new THREE.TubeGeometry(curve, segs, radius, radial, false);
}

function helix(radius, pitch, turns, wire) {
  const pts = [];
  const n = Math.round(turns * 24);
  for (let i = 0; i <= n; i++) {
    const a = (i / 24) * Math.PI * 2;
    pts.push(V(Math.cos(a) * radius, (i / 24) * pitch, Math.sin(a) * radius));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, wire, 6, false);
}

// GT2 belt loop between two pulley centres along an axis, in a plane.
function beltLoop(b, part, a, c, r, width, upAxis) {
  // a, c: Vector3 pulley centres; belt runs in the plane spanned by (c-a) and upAxis
  const dir = c.clone().sub(a).normalize();
  const up = upAxis.clone().normalize();
  const pts = [];
  const N = 16;
  const arc = (centre, from, to) => {
    for (let i = 0; i <= N; i++) {
      const t = from + ((to - from) * i) / N;
      pts.push(centre.clone().addScaledVector(dir, Math.cos(t) * r).addScaledVector(up, Math.sin(t) * r));
    }
  };
  arc(c, -Math.PI / 2, Math.PI / 2);
  arc(a, Math.PI / 2, (3 * Math.PI) / 2);
  pts.push(pts[0].clone());
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, -0.7); shape.lineTo(width / 2, -0.7); shape.lineTo(width / 2, 0.7); shape.lineTo(-width / 2, 0.7);
  const path = new THREE.CatmullRomCurve3(pts, true, "centripetal");
  const g = new THREE.ExtrudeGeometry(shape, { steps: 110, bevelEnabled: false, extrudePath: path });
  b.add(part, g, "belt");
}

/* ------------------------------------------------------------------ */
/* The printed object: a twisted, five-lobed vase, 42 % printed         */
/* ------------------------------------------------------------------ */

const VASE = { H: 96, printed: 41.6, layer: 0.4, lobes: 6, twist: 0.55, seg: 132 };
const vaseR = (h, a) => {
  const t = h / VASE.H;
  const base = 30 + 10 * Math.sin(Math.PI * Math.min(1, t * 1.15)) - 4 * t;
  const c = Math.cos(VASE.lobes * (a - VASE.twist * t * Math.PI));
  return base * (1 + 0.085 * Math.sign(c) * Math.pow(Math.abs(c), 0.6));
};

function vaseGeometry() {
  const { printed, layer, seg } = VASE;
  const layers = Math.round(printed / layer);
  const wall = 1.4;
  const pos = [], idx = [];
  // Outside: a groove ring at each layer seam and a bead ring mid-layer.
  const outerRings = [];
  for (let L = 0; L < layers; L++) outerRings.push([L * layer, -0.5], [L * layer + layer * 0.5, 1]);
  outerRings.push([layers * layer, -0.5]);
  // Inside: smooth, every 4th layer is enough.
  const innerRings = [];
  for (let L = 0; L <= layers; L += 4) innerRings.push([Math.min(L, layers) * layer, 0]);
  if (innerRings[innerRings.length - 1][0] !== layers * layer) innerRings.push([layers * layer, 0]);
  let rings = outerRings;
  const ringVerts = (offset, sign) => {
    const start = pos.length / 3;
    for (const [h, bead] of rings) {
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        const r = vaseR(h, a) + sign * offset + bead * 0.16;
        pos.push(Math.cos(a) * r, h, Math.sin(a) * r);
      }
    }
    return start;
  };
  const outer = ringVerts(0, 1);
  const outerCount = rings.length;
  rings = innerRings;
  const inner = ringVerts(wall, -1);
  const innerCount = rings.length;
  const stitch = (start, count, flip) => {
    for (let i = 0; i < count - 1; i++) for (let s = 0; s < seg; s++) {
      const a = start + i * (seg + 1) + s, b2 = a + seg + 1;
      if (flip) idx.push(a, a + 1, b2, a + 1, b2 + 1, b2);
      else idx.push(a, b2, a + 1, a + 1, b2, b2 + 1);
    }
  };
  stitch(outer, outerCount, false);
  stitch(inner, innerCount, true);
  // top rim (the layer being printed)
  const topO = (outerCount - 1) * (seg + 1), topI = (innerCount - 1) * (seg + 1);
  for (let s = 0; s < seg; s++) {
    const o = outer + topO + s, n = inner + topI + s;
    idx.push(o, o + 1, n, o + 1, n + 1, n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // The first and last column of each ring sit on the same seam: share one normal.
  const nrm = g.attributes.normal;
  const rowsTotal = pos.length / 3 / (seg + 1);
  for (let row = 0; row < rowsTotal; row++) {
    const i0 = row * (seg + 1), i1 = i0 + seg;
    const n = V(nrm.getX(i0) + nrm.getX(i1), nrm.getY(i0) + nrm.getY(i1), nrm.getZ(i0) + nrm.getZ(i1)).normalize();
    nrm.setXYZ(i0, n.x, n.y, n.z); nrm.setXYZ(i1, n.x, n.y, n.z);
  }
  // base disc
  const disc = new THREE.CircleGeometry(1, seg);
  const dp = disc.attributes.position;
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i), y = dp.getY(i);
    const a = Math.atan2(y, x), rr = Math.hypot(x, y);
    const r = vaseR(0, a) * rr;
    dp.setXYZ(i, Math.cos(a) * r, 0.01, Math.sin(a) * r);
  }
  disc.computeVertexNormals();
  disc.deleteAttribute("uv");
  return [g, disc];
}

/* ------------------------------------------------------------------ */
/* Build                                                               */
/* ------------------------------------------------------------------ */

export function buildPrinter() {
  const M = materials();
  const b = new Builder(M);
  const P = Math.PI;

  // Key heights (mm)
  const footH = 8, railH = 40, baseTop = footH + railH;       // 48
  const yRodY = 70, carriageY = 84, bedY = 100.5, sheetTop = 102; // bed stack
  const nozzleTip = sheetTop + VASE.printed + 0.25;
  const gantryY = nozzleTip + 52;
  const upTop = 480, beamY = upTop + 10;
  const upZ = -30;                                             // uprights' Z
  const rodZ = upZ + 26;                                       // X rods plane
  const headZ = rodZ + 30;                                     // nozzle Z
  const vaseCx = 0;
  const headX = vaseCx + vaseR(VASE.printed, 0);               // nozzle over the wall
  const bedZ = headZ;                                          // vase centre under nozzle row

  /* ---- Frame & base ---- */
  for (const sx of [-1, 1]) {
    b.add("Frame", extrusion(20, 40, 440), "frame", [sx * 140, footH + 20, 0]);
    for (const sz of [-1, 1]) b.add("Frame", cyl(11, footH, 32), "rubber", [sx * 140, footH / 2, sz * 205]);
  }
  for (const sz of [-1, 1]) {
    const g = extrusion(20, 40, 260); g.rotateY(P / 2);
    b.add("Frame", g, "frame", [0, footH + 20, sz * 170]);
  }
  for (const sx of [-1, 1]) {
    const g = extrusion(20, 40, upTop - baseTop); g.rotateX(P / 2); g.rotateY(P / 2);
    b.add("Frame", g, "frame", [sx * 140, (baseTop + upTop) / 2, upZ]);
    // orange corner gussets in front of and behind the upright, standing on the rail
    for (const sz of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(64, 0); sh.lineTo(0, 64); sh.closePath();
      const hole = new THREE.Path(); hole.absarc(16, 16, 6.5, 0, P * 2, true); sh.holes.push(hole);
      const gg = new THREE.ExtrudeGeometry(sh, { depth: 5, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.6, bevelSegments: 2 });
      gg.translate(0, 0, -2.5);
      gg.rotateY(sz > 0 ? -P / 2 : P / 2); // shape x -> +/-Z along the rail, depth -> X
      b.add("Frame", gg, "orange", [sx * 140, baseTop, upZ + sz * 20]);
      bolt(b, "Frame", [sx * 140 + 3.2, baseTop + 9, upZ + sz * 46], "x");
      bolt(b, "Frame", [sx * 140 + 3.2, baseTop + 46, upZ + sz * 29], "x");
    }
    // side plates joining upright to rail
    b.add("Frame", rbox(4, 70, 80, 1), "frame", [sx * 152, baseTop + 10, upZ]);
    for (const dy of [-15, 15]) for (const dz of [-25, 25]) bolt(b, "Frame", [sx * 154.5, baseTop + 10 + dy, upZ + dz], "x");
  }
  // top beam
  {
    const g = extrusion(20, 20, 340); g.rotateY(P / 2);
    b.add("Frame", g, "frame", [0, beamY, upZ]);
    for (const sx of [-1, 1]) {
      b.add("Frame", rbox(44, 36, 4, 1), "orange", [sx * 140, upTop - 2, upZ + 22]);
      for (const dx of [-12, 12]) bolt(b, "Frame", [sx * 140 + dx, upTop - 8, upZ + 24.5], "z");
    }
  }
  // corner bolts on base
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bolt(b, "Frame", [sx * 140, footH + 20, sz * 221.5], "z");

  /* ---- Y axis (bed) ---- */
  for (const sx of [-1, 1]) {
    b.add("YAxis", cyl(4, 400, 24), "rod", [sx * 60, yRodY, 0], [P / 2, 0, 0]);
    for (const sz of [-1, 1]) b.add("YAxis", rbox(24, 30, 14, 2.5), "orange", [sx * 60, baseTop + 15 - 3, sz * 170]);
  }
  // Y motor at the back, idler at the front, belt
  nema17(b, "YAxis", [0, 60, -234], [P / 2, 0, 0], 40);           // shaft points forward
  b.add("YAxis", rbox(56, 56, 5, 1.5), "orange", [0, 60, -191.5]);
  b.add("YAxis", cyl(6.5, 8, 24), "alu", [0, 60, -170], [P / 2, 0, 0]);
  b.add("YAxis", cyl(7, 8, 24), "alu", [0, 60, 195], [P / 2, 0, 0]);
  b.add("YAxis", rbox(20, 24, 18, 2), "orange", [0, 60, 202]);
  beltLoop(b, "YAxis", V(0, 60, -170), V(0, 60, 195), 6.5, 6, V(0, 1, 0));

  /* ---- Bed assembly (moves with bedZ) ---- */
  const bedPart = "Bed";
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.add(bedPart, rbox(22, 16, 30, 2), "alu", [sx * 60, yRodY + 2, bedZ + sz * 55]); // bearing blocks
  }
  b.add(bedPart, rbox(220, 4, 220, 1.5), "frame", [0, carriageY, bedZ]);
  b.add(bedPart, rbox(30, 10, 14, 2), "frame", [0, 66, bedZ]);                         // belt clamp
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 100, z = bedZ + sz * 100;
    b.add(bedPart, helix(4.2, 2.2, 4.6, 0.6), "rod", [x, carriageY + 2, z]);                 // spring
    const knob = new THREE.CylinderGeometry(13, 13, 9, 40);
    b.add(bedPart, knob, "orange", [x, carriageY - 8, z]);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * P * 2;
      b.add(bedPart, rbox(2.2, 8, 2.2, 0.5, 1), "orange", [x + Math.cos(a) * 13, carriageY - 8, z + Math.sin(a) * 13], [0, -a, 0]);
    }
    b.add(bedPart, cyl(1.5, 30, 12), "rod", [x, carriageY - 2, z]);                         // screw
  }
  b.add(bedPart, rbox(235, 3, 235, 3), "alu", [0, bedY - 1.5, bedZ]);
  b.add(bedPart, rbox(235, 1.3, 235, 3, 3), "pei", [0, sheetTop - 0.65, bedZ]);
  // bed thermistor/heater cable exiting the back
  b.add(bedPart, tube([V(20, bedY - 4, bedZ - 117), V(25, bedY - 10, bedZ - 140), V(40, 80, bedZ - 175), V(80, 62, -215), V(132, 58, -225)], 3.2, 48, 10), "cable");

  /* ---- Printed part + skirt ---- */
  {
    const [walls, disc] = vaseGeometry();
    b.add("PrintedPart", walls, "printed", [vaseCx, sheetTop, bedZ]);
    b.add("PrintedPart", disc, "printed", [vaseCx, sheetTop, bedZ]);
    const skirt = new THREE.TorusGeometry(50, 0.28, 4, 160);
    skirt.rotateX(P / 2); skirt.scale(1, 0.7, 1);
    b.add("PrintedPart", skirt, "printed", [vaseCx, sheetTop + 0.2, bedZ]);
  }

  /* ---- Z axis ---- */
  for (const sx of [-1, 1]) {
    const x = sx * 112, z = upZ;
    nema17(b, "ZAxis", [x, baseTop + 4, z], [0, 0, 0], 40);
    b.add("ZAxis", rbox(46, 4, 46, 1.5), "orange", [x, baseTop + 2, z]);
    b.add("ZAxis", cyl(10, 25, 32), "alu", [x, baseTop + 4 + 40 + 14, z]);                  // coupler
    for (const dy of [-6, 6]) b.add("ZAxis", cyl(10.3, 1.2, 32), "bolt", [x, baseTop + 58 + dy, z]);
    const screwLen = upTop - 10 - (baseTop + 70);
    b.add("ZAxis", cyl(4, screwLen, 24), "screw", [x, baseTop + 70 + screwLen / 2, z]);
    b.add("ZAxis", cyl(11, 6, 24), "alu", [x, upTop - 12, z]);                               // top bearing
  }
  // smooth Z guide rods beside the screws
  for (const sx of [-1, 1]) {
    const len = upTop - 15 - (baseTop + 6);
    b.add("ZAxis", cyl(4, len, 24), "rod", [sx * 112, baseTop + 6 + len / 2, upZ + 20]);
  }

  /* ---- X gantry ---- */
  for (const sx of [-1, 1]) {
    const x = sx * 112;
    b.add("XGantry", rbox(36, 74, 46, 4), "orange", [x, gantryY, upZ + 12]);                // X-end
    b.add("XGantry", cyl(9, 10, 24), "brass", [x, gantryY - 34, upZ]);                     // lead nut
    for (const dy of [-26, 26]) bolt(b, "XGantry", [x + sx * 0, gantryY + dy, upZ + 35.5], "z");
  }
  for (const dy of [-22, 22]) b.add("XGantry", cyl(4, 260, 24), "rod", [0, gantryY + dy, rodZ], [0, 0, P / 2]);
  // X motor (left, behind) and idler (right)
  nema17(b, "XGantry", [-112, gantryY, upZ - 42], [P / 2, 0, 0], 40);
  b.add("XGantry", cyl(6.5, 8, 24), "alu", [-112, gantryY, rodZ], [P / 2, 0, 0]);
  b.add("XGantry", cyl(6.5, 8, 24), "alu", [112, gantryY, rodZ], [P / 2, 0, 0]);
  beltLoop(b, "XGantry", V(-112, gantryY, rodZ), V(112, gantryY, rodZ), 6.5, 6, V(0, 1, 0));

  /* ---- Print head ---- */
  const H = "Printhead";
  const hx = headX, hz = headZ, nt = nozzleTip;
  b.add(H, rbox(56, 66, 12, 3), "frame", [hx, gantryY, rodZ + 2]);                          // carriage
  for (const dy of [-22, 22]) b.add(H, cyl(8, 50, 24), "alu", [hx, gantryY + dy, rodZ], [0, 0, P / 2]);
  // nozzle stack
  b.add(H, cyl(0.4, 1.6, 20, 1.6), "brass", [hx, nt + 0.8, hz]);                             // tip cone
  b.add(H, cyl(3.6, 4, 6), "brass", [hx, nt + 3.6, hz]);                                    // hex
  b.add(H, rbox(22, 11, 17, 1.2), "silicone", [hx + 3, nt + 11.1, hz]);                     // sock
  b.add(H, rbox(20.4, 9.6, 15.6, 0.6), "alu", [hx + 3, nt + 11.1, hz]);
  b.add(H, tube([V(hx + 14, nt + 11, hz + 4), V(hx + 24, nt + 14, hz + 8), V(hx + 30, nt + 30, hz + 6)], 0.9, 16, 6), "wireRed");
  b.add(H, cyl(1.5, 9, 16), "rod", [hx, nt + 20, hz]);                                       // heat break
  for (let i = 0; i < 9; i++) b.add(H, cyl(12, 1.2, 32), "alu", [hx, nt + 25 + i * 2.6, hz]); // heatsink fins
  b.add(H, cyl(5, 26, 24), "alu", [hx, nt + 35, hz]);
  // shroud
  b.add(H, rbox(54, 58, 46, 6, 4), "orange", [hx, nt + 47, hz + 2]);
  b.add(H, rbox(46, 46, 2, 3), "housing", [hx, nt + 48, hz + 25.6]);
  for (let r = 6; r <= 20; r += 4.5) {
    const ring = new THREE.TorusGeometry(r, 0.9, 6, 48);
    b.add(H, ring, "frame", [hx, nt + 48, hz + 26.8]);
  }
  b.add(H, cyl(6.5, 3, 24), "frame", [hx, nt + 48, hz + 26.5], [P / 2, 0, 0]);
  for (let k = 0; k < 4; k++) {
    const sp = rbox(2, 36, 1.2, 0.5, 1);
    b.add(H, sp, "frame", [hx, nt + 48, hz + 27], [0, 0, (k * P) / 4]);
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(b, H, [hx + sx * 19, nt + 48 + sy * 19, hz + 27], "z");
  b.add(H, rbox(6, 3, 1, 0.5, 1), "led", [hx - 18, nt + 72.5, hz + 25.5]);
  // part-cooling duct (black) wrapping toward the nozzle
  b.add(H, tube([V(hx - 27, nt + 38, hz + 4), V(hx - 26, nt + 22, hz + 6), V(hx - 14, nt + 9, hz + 6), V(hx - 6, nt + 4, hz + 4)], 4.2, 32, 12), "housing");
  b.add(H, tube([V(hx + 29, nt + 38, hz - 2), V(hx + 28, nt + 22, hz - 4), V(hx + 16, nt + 9, hz - 4), V(hx + 9, nt + 4, hz - 3)], 4.2, 32, 12), "housing");
  // direct-drive extruder on top
  nema17(b, H, [hx, nt + 76, hz + 4], [0, 0, 0], 24);
  b.add(H, rbox(48, 30, 30, 3), "orange", [hx + 2, nt + 115, hz + 4]);
  b.add(H, rbox(14, 22, 26, 2.5), "frame", [hx + 24, nt + 112, hz + 4]);                     // lever
  b.add(H, cyl(4, 6, 24), "alu", [hx - 14, nt + 131, hz + 4]);                                // filament inlet
  for (const sz of [-1, 1]) bolt(b, H, [hx + 2 + sz * 14, nt + 130.5, hz + 4]);

  /* ---- Spool on the top beam ---- */
  const S = "Spool";
  const ARM = 104;
  const spoolY = beamY + 10 + ARM;
  const spoolZ = upZ;
  for (const sx of [-1, 1]) {
    const arm = new THREE.Shape();
    arm.moveTo(-14, 0); arm.lineTo(14, 0); arm.lineTo(7, ARM); arm.absarc(0, ARM, 7, 0, P, false); arm.lineTo(-14, 0);
    const ag = new THREE.ExtrudeGeometry(arm, { depth: 8, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 2 });
    ag.translate(0, 0, -4); ag.rotateY(P / 2);
    b.add(S, ag, "orange", [sx * 44, beamY + 10, spoolZ]);
  }
  b.add(S, cyl(6, 100, 24), "alu", [0, spoolY, spoolZ], [0, 0, P / 2]);                        // axle
  for (const sx of [-1, 1]) {
    const flange = new THREE.CylinderGeometry(90, 90, 3, 96);
    b.add(S, flange, "housing", [sx * 31.5, spoolY, spoolZ], [0, 0, P / 2]);
    b.add(S, new THREE.TorusGeometry(90, 1.6, 8, 96), "housing", [sx * 31.5, spoolY, spoolZ], [0, P / 2, 0]); // rolled rim
  }
  b.add(S, cyl(28, 60, 48), "housing", [0, spoolY, spoolZ], [0, 0, P / 2]);                    // hub
  // filament windings: stacked rings with a slight bead profile
  {
    const prof = [];
    const rIn = 29, rOut = 76, w = 29.5;
    prof.push(new THREE.Vector2(rIn, -w));
    for (let i = 0; i <= 68; i++) {
      const y = -w + (2 * w * i) / 68;
      const bead = 0.55 * Math.abs(Math.sin((i / 68) * P * 34));
      prof.push(new THREE.Vector2(rOut - 0.6 + bead, y));
    }
    prof.push(new THREE.Vector2(rIn, w));
    const lathe = new THREE.LatheGeometry(prof, 96);
    lathe.rotateZ(P / 2);
    b.add(S, lathe, "filament", [0, spoolY, spoolZ]);
  }
  // filament strand: spool -> extruder inlet
  b.add(S, tube([
    V(18, spoolY - 28, spoolZ + 70), V(22, spoolY - 70, spoolZ + 84),
    V((18 + hx) / 2, (spoolY + nt + 140) / 2 - 20, (spoolZ + hz) / 2 + 60),
    V(hx - 14, nt + 160, hz + 6), V(hx - 14, nt + 134, hz + 4),
  ], 0.875, 120, 8), "filament");

  /* ---- Electronics ---- */
  const E = "Electronics";
  // PSU on the right upright
  b.add(E, rbox(50, 160, 110, 2.5), "housing", [176, baseTop + 120, upZ - 20]);
  for (let i = 0; i < 12; i++) b.add(E, rbox(1.2, 3, 80, 0.5, 1), "frame", [201.5, baseTop + 60 + i * 9, upZ - 20]);
  // mainboard enclosure under the left rail with a fan grille
  b.add(E, rbox(60, 40, 130, 3), "housing", [-180, footH + 20, -80]);
  for (let r = 6; r <= 16; r += 5) {
    const ring = new THREE.TorusGeometry(r, 0.8, 6, 40); ring.rotateY(P / 2);
    b.add(E, ring, "frame", [-210.5, footH + 20, -60]);
  }
  // control unit: angled display at the front right
  {
    const g = new THREE.Group();
    const add = (geo, mat, p, r = [0, 0, 0]) => { const m = new THREE.Mesh(geo, M[mat]); m.position.set(...p); m.rotation.set(...r); g.add(m); };
    add(rbox(112, 90, 18, 5, 4), "housing", [0, 0, 0]);
    add(rbox(98, 61, 2, 2), "frame", [0, 8, 9.2]);
    const scr = new THREE.PlaneGeometry(90, 56.25);
    add(scr, "screen", [0, 8, 10.35]);
    add(cyl(7.5, 8, 40), "orange", [40, -32, 13], [P / 2, 0, 0]);                                // encoder knob
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * P * 2;
      add(rbox(1.5, 1.5, 7, 0.4, 1), "orange", [40 + Math.cos(a) * 7.5, -32 + Math.sin(a) * 7.5, 13]);
    }
    add(cyl(3, 1.2, 24), "alu", [40, -32, 17.2], [P / 2, 0, 0]);
    for (const bx of [-38, -24]) add(cyl(4.2, 2, 24), "frame", [bx, -32, 9.6], [P / 2, 0, 0]);   // two buttons
    add(rbox(30, 18, 26, 3), "frame", [0, -46, -8]);                                            // bracket
    g.position.set(110, footH + 72, 232);
    g.rotation.set(-0.5, -0.12, 0);
    g.updateMatrixWorld(true);
    for (const m of [...g.children]) { m.applyMatrix4(g.matrix); b.part(E).add(m); }
  }

  /* ---- Cables ---- */
  const C = "Cables";
  // print head -> top of left upright (arched service loop)
  b.add(C, tube([V(hx - 18, nt + 128, hz - 10), V(hx - 40, nt + 190, hz - 30), V(-60, upTop - 10, upZ - 10), V(-132, upTop - 30, upZ - 16), V(-140, upTop - 60, upZ - 24)], 4, 96, 12), "cable");
  // down the left upright to the board
  b.add(C, tube([V(-152, upTop - 60, upZ - 24), V(-153, 300, upZ - 24), V(-153, 160, upZ - 24), V(-170, 60, -60), V(-180, 40, -80)], 3.5, 64, 10), "cable");
  // Z motors and X motor to board
  b.add(C, tube([V(-112, baseTop + 24, upZ - 22), V(-126, baseTop + 8, upZ - 40), V(-158, footH + 30, -60), V(-170, footH + 30, -70)], 2.2, 40, 8), "cable");
  b.add(C, tube([V(-112, gantryY, upZ - 34), V(-130, gantryY - 30, upZ - 50), V(-150, 160, upZ - 44), V(-152, 120, upZ - 30)], 2.2, 40, 8), "cable");
  b.add(C, tube([V(112, baseTop + 24, upZ - 22), V(122, baseTop + 4, upZ - 60), V(118, baseTop + 3, -183), V(0, baseTop + 3, -184), V(-120, baseTop + 3, -184), V(-170, footH + 30, -140)], 2.2, 80, 8), "cable");
  // display ribbon
  b.add(C, tube([V(110, footH + 36, 222), V(140, footH + 30, 214), V(153, footH + 24, 180), V(153, footH + 24, 0), V(153, footH + 24, -170), V(120, baseTop + 5, -186), V(-110, baseTop + 5, -186), V(-168, footH + 30, -146)], 2.6, 96, 8), "cable");
  // PSU mains
  b.add(C, tube([V(176, baseTop + 40, upZ - 76), V(176, baseTop + 10, upZ - 110), V(170, 10, -230), V(150, 4, -300)], 3.4, 40, 10), "cable");

  return b.root;
}

/* ------------------------------------------------------------------ */
/* Optimise: one mesh per material per component, baked to metres       */
/* ------------------------------------------------------------------ */

export function optimise(root) {
  root.scale.setScalar(MM);
  root.updateMatrixWorld(true);
  const out = new THREE.Group();
  out.name = root.name;
  for (const part of root.children) {
    const byMat = new Map();
    part.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      let g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.index) g = mergeVertices(g, 1e-7);
      g.morphAttributes = {};
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push(g);
    });
    const grp = new THREE.Group();
    grp.name = part.name;
    // Pivot each component at its own centre, so it can be animated separately.
    const box = new THREE.Box3();
    const merged = [];
    for (const [mat, list] of byMat) {
      const g = mergeGeometries(list, false);
      g.computeBoundingBox();
      box.union(g.boundingBox);
      merged.push([mat, g]);
    }
    const centre = box.getCenter(new THREE.Vector3());
    grp.position.copy(centre);
    for (const [mat, g] of merged) {
      g.translate(-centre.x, -centre.y, -centre.z);
      const m = new THREE.Mesh(g, mat);
      m.name = `${part.name}_${mat.name}`;
      grp.add(m);
    }
    out.add(grp);
  }
  return out;
}
