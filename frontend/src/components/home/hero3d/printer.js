import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FILAMENTS, LAYERS, lerp } from "./timeline";

/*
 * Open-frame desktop printer, 1 unit = 100 mm. The gantry climbs the two
 * uprights as the print grows, the head moves left and right, and the bed
 * slides front to back. The filament has its own stand next to the machine.
 * The machine is made of groups that can move apart (`parts`).
 */
export const BED_Y = 1.02; // top of the print plate
const POST_X = 1.98;
const POST_Z = -0.62;
const TOP = 4.2;
const STAND_X = 3.3; // the spool stand, next to the printer

/** Joins the fixed meshes in each group by material: far fewer draw calls. */
function mergeStatic(root, keep) {
  const groups = [];
  root.traverse((o) => o.isGroup && groups.push(o));
  for (const group of groups) {
    const sets = new Map();
    for (const m of group.children) {
      if (!m.isMesh || keep.includes(m)) continue;
      const id = `${m.material.uuid}|${m.castShadow}`;
      sets.set(id, [...(sets.get(id) ?? []), m]);
    }
    for (const meshes of sets.values()) {
      if (meshes.length < 2) continue;
      const shapes = meshes.map((m) => {
        m.updateMatrix();
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        return g.applyMatrix4(m.matrix);
      });
      const joined = new THREE.Mesh(mergeGeometries(shapes), meshes[0].material);
      joined.castShadow = joined.receiveShadow = meshes[0].castShadow;
      shapes.forEach((g) => g.dispose());
      meshes.forEach((m) => {
        m.geometry.dispose();
        group.remove(m);
      });
      group.add(joined);
    }
  }
}

const hex = (id) => FILAMENTS.find((f) => f.id === id).hex;

export function createPrinter() {
  const mat = {
    shell: new THREE.MeshPhysicalMaterial({ color: "#dfe3ea", metalness: 0.55, roughness: 0.3, clearcoat: 0.3, clearcoatRoughness: 0.4 }),
    dark: new THREE.MeshStandardMaterial({ color: "#1b202c", metalness: 0.35, roughness: 0.5 }),
    black: new THREE.MeshStandardMaterial({ color: "#0c0f16", metalness: 0.2, roughness: 0.6 }),
    steel: new THREE.MeshStandardMaterial({ color: "#dfe4ec", metalness: 1, roughness: 0.18 }),
    brass: new THREE.MeshStandardMaterial({ color: "#d8a24a", metalness: 1, roughness: 0.28 }),
    accent: new THREE.MeshPhysicalMaterial({ color: "#ff5500", roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    guide: new THREE.MeshStandardMaterial({ color: "#f1f4fa", roughness: 0.3 }),
    plate: new THREE.MeshStandardMaterial({ color: "#3a352c", metalness: 0.45, roughness: 0.62 })
  };

  const root = new THREE.Group();
  const parts = {};
  const part = (name, x, y, z) => {
    const group = new THREE.Group();
    root.add(group);
    parts[name] = { group, away: new THREE.Vector3(x, y, z) };
    return group;
  };
  const add = (parent, geometry, material, x = 0, y = 0, z = 0, shadow = true) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    parent.add(m);
    return m;
  };
  const box = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const rod = (r, len, axis = "y") => {
    const g = new THREE.CylinderGeometry(r, r, len, 28);
    if (axis === "x") g.rotateZ(Math.PI / 2);
    if (axis === "z") g.rotateX(Math.PI / 2);
    return g;
  };

  // ---------- base with the control screen ----------
  const base = part("base", 0, -1, 0);
  add(base, box(2.7, 0.44, 3.7, 0.12), mat.shell, 0, 0.36, 0.05);
  add(base, box(2.3, 0.05, 3.5, 0.02), mat.black, 0, 0.59, 0.05);
  add(base, box(POST_X * 2 + 0.5, 0.4, 0.6, 0.1), mat.shell, 0, 0.34, POST_Z);
  for (const x of [-1.1, 1.1]) for (const z of [-1.55, 1.65]) add(base, rod(0.15, 0.14), mat.black, x, 0.07, z);
  for (const x of [-POST_X, POST_X]) add(base, rod(0.15, 0.14), mat.black, x, 0.07, POST_Z);
  for (const x of [-0.72, 0.72]) {
    add(base, rod(0.05, 3.3, "z"), mat.steel, x, 0.7, 0.05);
    for (const z of [-1.62, 1.72]) add(base, box(0.22, 0.2, 0.12, 0.04), mat.dark, x, 0.68, z);
  }
  add(base, box(0.09, 0.02, 3.2, 0.008), mat.black, 0, 0.68, 0.05);
  const front = 1.9;
  add(base, box(1.5, 0.36, 0.06, 0.05), mat.black, -0.45, 0.36, front + 0.005);
  add(base, box(0.5, 0.035, 0.03, 0.015), mat.accent, 0.85, 0.36, front + 0.005);

  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 1024;
  screenCanvas.height = 226;
  const screenCtx = screenCanvas.getContext("2d");
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = 8;
  add(base, new THREE.PlaneGeometry(1.4, 0.309), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }), -0.45, 0.36, front + 0.038, false);

  let shown = -1;
  const setScreen = (done) => {
    const layer = Math.round(done * LAYERS);
    if (layer === shown) return false;
    shown = layer;
    const c = screenCtx;
    c.fillStyle = "#080d1a";
    c.fillRect(0, 0, 1024, 226);
    c.fillStyle = "#f8fafc";
    c.font = "600 96px 'Space Grotesk', Arial, sans-serif";
    c.fillText(`${Math.round(done * 100)}%`, 40, 118);
    c.fillStyle = "#9fb0cf";
    c.font = "500 46px Inter, Arial, sans-serif";
    c.textAlign = "right";
    c.fillText(`Layer ${layer} / ${LAYERS}`, 984, 108);
    c.textAlign = "left";
    c.fillStyle = "#24304c";
    c.beginPath();
    c.roundRect(40, 160, 944, 22, 11);
    c.fill();
    c.fillStyle = "#ff6a1f";
    c.beginPath();
    c.roundRect(40, 160, Math.max(22, 944 * done), 22, 11);
    c.fill();
    screenTex.needsUpdate = true;
    return true;
  };

  // ---------- the two uprights ----------
  const postH = TOP - 0.5;
  for (const s of [-1, 1]) {
    const post = part(s < 0 ? "left" : "right", s, 0, 0);
    add(post, box(0.3, postH, 0.34, 0.06), mat.shell, s * POST_X, 0.5 + postH / 2, POST_Z);
    add(post, box(0.07, postH - 0.3, 0.03, 0.01), mat.black, s * POST_X, 0.5 + postH / 2, POST_Z + 0.17);
    add(post, rod(0.045, postH - 0.2), mat.steel, s * (POST_X - 0.24), 0.5 + postH / 2, POST_Z + 0.08);
    add(post, box(0.3, 0.3, 0.3, 0.05), mat.dark, s * (POST_X - 0.22), 0.7, POST_Z + 0.02);
  }

  // ---------- top beam ----------
  const top = part("top", 0, 1, 0);
  add(top, box(POST_X * 2 + 0.36, 0.26, 0.38, 0.08), mat.shell, 0, TOP + 0.1, POST_Z);
  add(top, box(0.9, 0.03, 0.03, 0.012), mat.accent, 0, TOP + 0.1, POST_Z + 0.19);

  // ---------- filament stand: stands on its own next to the printer ----------
  const stand = part("stand", 1.75, 0, 0.35);
  const hubY = 2.62;
  add(stand, box(1.5, 0.12, 1.2, 0.05), mat.shell, STAND_X, 0.14, 0);
  add(stand, box(0.5, 0.03, 0.04, 0.012), mat.accent, STAND_X, 0.15, 0.6);
  for (const x of [-0.6, 0.6]) for (const z of [-0.45, 0.45]) add(stand, rod(0.08, 0.08), mat.black, STAND_X + x, 0.04, z);
  add(stand, box(0.16, hubY - 0.15, 0.26, 0.05), mat.shell, STAND_X, 0.15 + (hubY - 0.15) / 2, 0);
  add(stand, box(0.46, 0.2, 0.34, 0.06), mat.dark, STAND_X, hubY, 0);
  add(stand, rod(0.06, 0.16), mat.accent, STAND_X, hubY + 0.16, 0);
  // The four spools have the same shape, so it is built once and shared.
  const winds = [];
  for (let r = 0; r < 14; r++) {
    winds.push(new THREE.TorusGeometry(0.4, 0.016, 8, 72).rotateY(Math.PI / 2).translate(-0.2 + r * 0.031, 0, 0));
  }
  const flanges = [-0.24, 0.24].map((x) => rod(0.47, 0.035, "x").translate(x, 0, 0));
  const holes = [-0.24, 0.24].flatMap((x) => Array.from({ length: 6 }, (_, k) => {
    const a = (k / 6) * Math.PI * 2;
    return rod(0.07, 0.042, "x").translate(x, Math.cos(a) * 0.27, Math.sin(a) * 0.27);
  }));
  const [windShape, flangeShape, holeShape] = [winds, flanges, holes].map((shapes) => {
    const joined = mergeGeometries(shapes);
    shapes.forEach((g) => g.dispose());
    return joined;
  });
  const coreShape = rod(0.4, 0.42, "x");

  const spools = ["orange", "blue", "green", "yellow"].map((id, i) => {
    const side = i % 2 ? 1 : -1;
    const y = i < 2 ? 1.88 : 0.78;
    add(stand, rod(0.06, 0.74, "x"), mat.steel, STAND_X + side * 0.36, y, 0);
    add(stand, rod(0.12, 0.05, "x"), mat.accent, STAND_X + side * 0.74, y, 0);
    const spool = new THREE.Group();
    spool.position.set(STAND_X + side * 0.38, y, 0);
    const wound = new THREE.MeshPhysicalMaterial({ color: hex(id), roughness: 0.4, clearcoat: 0.4 });
    add(spool, coreShape, wound);
    add(spool, windShape, wound, 0, 0, 0, false);
    add(spool, flangeShape, mat.black);
    add(spool, holeShape, mat.shell, 0, 0, 0, false);
    stand.add(spool);
    return spool;
  });

  // ---------- gantry: climbs with the print, the head runs along it ----------
  // Modelled with the nozzle at height 0, so its position is the nozzle height.
  const gantry = part("gantry", 0, 0.55, 0);
  const lift = new THREE.Group();
  gantry.add(lift);
  const railY = 0.42;
  add(lift, box(POST_X * 2 - 0.1, 0.15, 0.13, 0.03), mat.dark, 0, railY, -0.2);
  add(lift, box(POST_X * 2 - 0.3, 0.04, 0.05, 0.012), mat.steel, 0, railY + 0.02, -0.12);
  for (const x of [-POST_X, POST_X]) {
    add(lift, box(0.46, 0.5, 0.3, 0.07), mat.accent, x, railY, POST_Z + 0.36);
    add(lift, box(0.5, 0.34, 0.16, 0.05), mat.dark, x, railY, POST_Z + 0.24);
  }

  const head = new THREE.Group();
  lift.add(head);
  head.position.z = -0.2;
  add(head, box(0.56, 0.56, 0.34, 0.09), mat.shell, 0, 0.5, 0.24);
  add(head, box(0.46, 0.2, 0.36, 0.05), mat.black, 0, 0.26, 0.23);
  add(head, box(0.56, 0.05, 0.35, 0.02), mat.accent, 0, 0.71, 0.24);
  const fanRing = new THREE.TorusGeometry(0.15, 0.02, 12, 48);
  add(head, fanRing, mat.accent, 0, 0.5, 0.415, false);
  const fan = new THREE.Group();
  fan.position.set(0, 0.5, 0.412);
  for (let i = 0; i < 7; i++) {
    const blade = add(fan, new THREE.PlaneGeometry(0.055, 0.12), mat.black, 0, 0, 0, false);
    const a = (i / 7) * Math.PI * 2;
    blade.position.set(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.004);
    blade.rotation.z = a - Math.PI / 2;
  }
  head.add(fan);
  add(head, box(0.17, 0.09, 0.17, 0.02), mat.steel, 0, 0.13, 0.2);
  const tip = new THREE.CylinderGeometry(0.065, 0.016, 0.09, 24);
  add(head, tip, mat.brass, 0, 0.045, 0.2);

  // guide tube from the filament stand to the head, and the cable to the carriage
  const guide = add(root, new THREE.BufferGeometry(), mat.guide, 0, 0, 0, false);
  const cable = add(gantry, new THREE.BufferGeometry(), mat.black, 0, 0, 0, false);
  const bend = (mesh, points, radius) => {
    mesh.geometry.dispose();
    mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 36, radius, 8);
  };

  /**
   * x: position of the head, y: height of the nozzle.
   * linked: 1 = guide tube reaches the head, 0 = pulled back into the stand.
   */
  const setHead = (x, y, linked) => {
    lift.position.y = y;
    head.position.x = x;
    const from = y + 0.7;
    const hub = stand.position.clone().add(new THREE.Vector3(STAND_X, hubY + 0.2, 0));
    const inlet = gantry.position.clone().add(new THREE.Vector3(x - 0.12, from, 0.06));
    const peak = Math.max(hub.y, inlet.y) + 0.75;
    bend(guide, [
      hub,
      new THREE.Vector3(lerp(hub.x, inlet.x, 0.12), lerp(hub.y, peak, 0.75), 0.12),
      new THREE.Vector3(lerp(hub.x, inlet.x, 0.5), peak, 0.3),
      new THREE.Vector3(lerp(hub.x, inlet.x, 0.9), lerp(inlet.y, peak, 0.6), 0.2),
      inlet
    ], 0.032);
    guide.geometry.setDrawRange(0, Math.round(36 * linked) * 8 * 6);
    const arch = y + 1.15 + (POST_X - x) * 0.12;
    bend(cable, [
      new THREE.Vector3(x + 0.14, from, -0.04),
      new THREE.Vector3(x + 0.22, arch, -0.02),
      new THREE.Vector3((x + POST_X) / 2 + 0.2, arch + 0.12, 0),
      new THREE.Vector3(POST_X + 0.02, arch - 0.16, -0.06),
      new THREE.Vector3(POST_X, y + railY + 0.2, POST_Z + 0.36)
    ], 0.036);
  };

  // ---------- sliding heated bed ----------
  const bed = part("bed", 0, -0.45, 0);
  const table = new THREE.Group();
  table.position.y = BED_Y;
  bed.add(table);
  add(table, box(2.9, 0.05, 2.9, 0.02), mat.plate, 0, -0.025, 0);
  add(table, box(2.8, 0.08, 2.8, 0.03), mat.shell, 0, -0.095, 0);
  add(table, box(0.5, 0.04, 0.16, 0.02), mat.accent, 0, -0.03, 1.5);
  add(table, box(1.8, 0.07, 1.5, 0.03), mat.dark, 0, -0.18, 0);
  for (const x of [-0.72, 0.72]) for (const z of [-0.5, 0.5]) add(table, box(0.24, 0.14, 0.36, 0.04), mat.dark, x, -0.3, z);

  mergeStatic(root, [guide, cable]);

  return { root, parts, table, spools, fan, setHead, setScreen };
}
