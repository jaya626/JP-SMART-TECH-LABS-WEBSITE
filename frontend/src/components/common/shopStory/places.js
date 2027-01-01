// The places of the shop film along one street, in metres: the customer's
// living room, our workshop, the cities on the way and the customer's house.
import * as THREE from "three";
import { BLUE, ORANGE, WHITE } from "../sceneKit";
import { DARK, GLASS, GREEN, HAZE, SAND, board, limbShape, pictureOf, solids } from "./kit";
import { createPrinter } from "./things";

// Where things happen. z 0.35 is the kerb: pavement behind it, road in front.
export const ROOM = { x: 0, seat: 0.45 };
export const BENCH = { x: 13.6, z: -1.5, height: 0.9 };
export const PRINTER_X = 12.95;
export const PACKING_X = 14.25;
export const PARKED_X = 20;
export const STOP_X = 112;
export const LANE_Z = 1.15;
export const TABLE = { x: 115.35, z: -0.95, height: 0.74 };
export const DOOR = { x: 116.5, z: -3.6 };

const flat = (kit, color, from, to, near, far, y = 0) =>
  kit.add(new THREE.BoxGeometry(to - from, 0.1, near - far), color, (from + to) / 2, y - 0.05, (near + far) / 2);

export const createStreet = () => {
  const [from, to] = [-40, 160];
  const street = solids();
  flat(street, "#a9a59b", from, to, 0.35, -5); // pavement
  flat(street, "#4b4d50", from, to, 4.6, 0.35, -0.02); // road
  flat(street, "#a9a59b", from, to, 9, 4.6);
  flat(street, "#7f9063", from, to, -5, -70, -0.02); // fields behind the town
  [0.3, 4.6].forEach((z) => flat(street, "#c4c1b8", from, to, z + 0.12, z, 0.02)); // kerbs
  const mesh = street.mesh(0.94, "street");
  mesh.castShadow = false;
  const dashes = solids();
  for (let x = from + 1; x < to; x += 4) dashes.add(new THREE.BoxGeometry(1.7, 0.004, 0.12), "#d9d8d0", x, -0.016, 2.5);
  const paint = dashes.mesh(0.9);
  paint.castShadow = false;
  const group = new THREE.Group();
  group.add(mesh, paint);
  return group;
};

// Hills and roofs far behind the street, fading into the haze.
export const createDistance = () => {
  const kit = solids();
  for (let i = 0; i < 34; i += 1) {
    const r = 9 + ((i * 37) % 9);
    kit.add(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.7, 0.4 + ((i * 13) % 5) * 0.06, 0.5), "#64785a", -40 + i * 6.2, -0.3, -52 - (i % 3) * 5);
  }
  for (let i = 0; i < 80; i += 1) {
    const x = i * 2.6 - 45;
    const city = Math.abs(x - 64) < 16;
    const h = city ? 9 + ((i * 29) % 9) * 1.1 : 3 + ((i * 17) % 6) * 0.5;
    kit.add(new THREE.BoxGeometry(2.6 + (i % 3) * 0.7, h, 3), ["#b9ab97", "#9ea5ab", "#a98f7c", "#c3beb3"][i % 4], x, h / 2, i % 2 ? -24 : -32);
    for (let y = 1.1; y < h - 1; y += 1.9) {
      for (let k = -1; k <= 1; k += 1) kit.add(new THREE.BoxGeometry(0.5, 0.85, 0.06), "#66798a", x + k * 0.85, y + 0.5, (i % 2 ? -24 : -32) + 1.5);
    }
  }
  const mesh = kit.mesh(0.95);
  mesh.castShadow = false;
  return mesh;
};

// A daylight sky with thin clouds, paler towards the horizon.
export const skyPicture = () => pictureOf(1024, 512, (ctx) => {
  const sky = ctx.createLinearGradient(0, 0, 0, 230);
  sky.addColorStop(0, "#7fa9cf");
  sky.addColorStop(0.6, "#b9d0e3");
  sky.addColorStop(1, HAZE);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);
  // Each cloud is a flat-bottomed heap of soft puffs.
  [[130, 62, 1], [365, 34, 0.7], [560, 84, 1.25], [800, 48, 0.85], [960, 96, 0.6]].forEach(([cx, cy, size], c) => {
    for (let i = 0; i < 46; i += 1) {
      const across = Math.sin(i * 12.9898 + c * 4.1) * Math.sin(i * 3.7 + c);
      const r = size * (9 + 15 * (1 - Math.abs(across)) * Math.abs(Math.sin(i * 5.3)));
      const x = cx + across * 88 * size;
      const y = cy - r * 0.45 - Math.abs(Math.sin(i * 8.1 + c)) * 9 * size * (1 - Math.abs(across));
      const puff = ctx.createRadialGradient(x, y, 0, x, y, r);
      puff.addColorStop(0, "rgba(255,255,255,.2)");
      puff.addColorStop(0.6, "rgba(255,255,255,.1)");
      puff.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = puff;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
});

const tree = (kit, x, z, size = 1) => {
  kit.add(limbShape([[0.95, 0.02, 0.02], [0.6, 0.035, 0.035, 0.02], [0.2, 0.045, 0.045], [0, 0.075, 0.075]], 10).scale(size, size, size), "#5f4a36", x, 0, z);
  // Many small, uneven clumps of leaves
  for (let i = 0; i < 84; i += 1) {
    const a = i * 2.4;
    const up = (i + 0.5) / 84;
    const out = Math.sin(Math.acos(1 - 2 * up)) * (0.34 + ((i * 7) % 5) * 0.025);
    const clump = new THREE.IcosahedronGeometry(0.078 + ((i * 11) % 6) * 0.012, 1);
    const place = clump.attributes.position;
    for (let k = 0; k < place.count; k += 1) {
      const rough = 0.8 + 0.4 * Math.abs(Math.sin(place.getX(k) * 91 + place.getY(k) * 57 + place.getZ(k) * 73 + i));
      place.setXYZ(k, place.getX(k) * rough, place.getY(k) * rough * 0.8, place.getZ(k) * rough);
    }
    // Shaded as one soft crown, not as flat facets
    const lean = new THREE.Vector3(Math.cos(a) * out, up * 0.7 - 0.25, Math.sin(a) * out);
    const normal = new THREE.Vector3();
    for (let k = 0; k < place.count; k += 1) {
      normal.fromBufferAttribute(place, k).normalize().multiplyScalar(0.55).add(lean).normalize();
      clump.attributes.normal.setXYZ(k, normal.x, normal.y, normal.z);
    }
    clump.scale(size, size, size);
    kit.add(clump, ["#4c6b34", "#5b7a3c", "#3f5d2e", "#688545"][i % 4], x + Math.cos(a) * out * size, (0.78 + up * 0.72) * size, z + Math.sin(a) * out * size);
  }
};

const palm = (kit, x, z, h) => {
  kit.add(limbShape([[h, 0.09, 0.09, 0], [h * 0.6, 0.1, 0.1, 0.06], [h * 0.25, 0.13, 0.13, 0.03], [0, 0.19, 0.19, 0]], 12), "#8a6c4c", x, 0, z);
  for (let i = 0; i < 13; i += 1) {
    const droop = 0.25 + (i % 3) * 0.28;
    for (let part = 0; part < 4; part += 1) {
      const leaf = new THREE.ConeGeometry(0.24 - part * 0.045, 0.75, 4).scale(1, 1, 0.16).rotateZ(-Math.PI / 2 - droop * (0.3 + part * 0.5));
      const along = 0.3 + part * 0.5;
      leaf.translate(along, 0.18 - droop * along * along * 0.55, 0);
      kit.add(leaf, i % 2 ? "#5c7a3a" : "#4a6a33", x, h, z, [0, i * 0.97, 0]);
    }
  }
};

const windowAt = (kit, x, y, z, w, h) => kit.box(WHITE, w + 0.14, h + 0.14, 0.06, x, y - 0.07, z).box(GLASS, w, h, 0.07, x, y, z + 0.005).box(WHITE, 0.04, h, 0.08, x, y, z + 0.005);

// An Indian town house: flat roof with a parapet, or a tiled one.
const house = (kit, x, z, w, h, wall, roof) => {
  const d = 5;
  const front = z + d / 2;
  kit.box(wall, w, h, d, x, 0, z);
  if (roof) kit.add(new THREE.ConeGeometry(w * 0.8, 1.7, 4).rotateY(Math.PI / 4).scale(1, 1, d / w), roof, x, h + 0.85, z);
  else kit.box("#efe9dd", w + 0.16, 0.14, d + 0.16, x, h, z).box(wall, w, 0.5, 0.12, x, h + 0.1, front - 0.06);
  kit.box("#6d4428", 0.95, 2.05, 0.08, x - w * 0.22, 0, front);
  kit.box("#efe9dd", 1.7, 0.1, 0.8, x - w * 0.22, 2.35, front + 0.35);
  windowAt(kit, x + w * 0.22, 1, front, 1.1, 1.1);
  if (h > 4.5) [-0.24, 0.22].forEach((side) => windowAt(kit, x + w * side, 3.9, front, 1.1, 1.1));
};

const tower = (kit, x, z, w, h, wall) => {
  kit.box(wall, w, h, 6, x, 0, z);
  kit.box("#e4e0d8", w + 0.2, 0.25, 6.2, x, h, z).box("#8c8f92", w * 0.3, 1.2, 1.6, x + w * 0.15, h, z);
  const columns = Math.floor(w / 1.25);
  for (let floor = 1; floor * 2.9 < h - 1.5; floor += 1) {
    for (let i = 0; i < columns; i += 1) {
      const lit = (i * 7 + floor * 5) % 9 === 0;
      kit.add(new THREE.BoxGeometry(0.85, 1.35, 0.08), lit ? "#ffe2a6" : GLASS, x + (i - (columns - 1) / 2) * 1.25, floor * 2.9 + 1.1, z + 3.02);
    }
    kit.add(new THREE.BoxGeometry(w + 0.08, 0.1, 0.3), "#e4e0d8", x, floor * 2.9 + 0.12, z + 3.05);
  }
  // Shops on the ground floor
  kit.add(new THREE.BoxGeometry(w * 0.86, 1.9, 0.08), "#43586a", x, 1.05, z + 3.02);
  kit.add(new THREE.BoxGeometry(w * 0.9, 0.55, 0.3), [ORANGE, BLUE, GREEN, "#8d4a35"][Math.round(x) % 4], x, 2.35, z + 3.1);
};

export const createCities = () => {
  const kit = solids();
  // Coimbatore: green hills, palms and houses
  [[31, 11, 7.5], [43, 13, 10], [54, 10, 6.5]].forEach(([x, r, h], i) =>
    kit.add(new THREE.SphereGeometry(r, 30, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.3, h / r, 0.3), i === 1 ? "#6b8259" : "#778c63", x, -0.05, -22));
  house(kit, 27.5, -9, 6.4, 3.3, SAND, "#9c4f35");
  house(kit, 35.6, -9.4, 7, 6.3, "#dcd0bb");
  house(kit, 44, -9, 6.2, 3.3, "#c9cdd0", "#8a4630");
  [[23.5, 6.2], [31.8, 7], [40, 6.4], [48, 5.8]].forEach(([x, h]) => palm(kit, x, -4.4, h));

  // Bengaluru: towers and parks
  [[53.5, 7, 15, "#8f979d"], [61.5, 6.4, 20, "#d0cdc5"], [69.5, 7.4, 17, "#b0715a"], [77.5, 6.4, 13.5, "#7d93a2"]]
    .forEach(([x, ...spot]) => tower(kit, x, -12, ...spot));
  [51.5, 57.6, 65.4, 73.6].forEach((x, i) => tree(kit, x, -3.9, 2.9 + (i % 2) * 0.4));

  // Hyderabad: a gate with four minarets
  const gate = { x: 92, z: -14 };
  const stone = "#bda47c";
  [-3, 3].forEach((side) => kit.box(SAND, 2.1, 5.6, 6.5, gate.x + side, 0, gate.z));
  kit.box(SAND, 8.1, 2.4, 6.6, gate.x, 4.9, gate.z);
  kit.add(new THREE.TorusGeometry(2, 0.22, 10, 40, Math.PI), stone, gate.x, 3, gate.z + 3.28);
  kit.box(stone, 8.5, 0.28, 7, gate.x, 7.3, gate.z);
  for (let i = -3; i <= 3; i += 1) kit.add(new THREE.BoxGeometry(0.55, 1, 0.08), "#8f7a58", gate.x + i * 1.02, 6.3, gate.z + 3.32);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
    const [x, z] = [gate.x + a * 4, gate.z + b * 3.2];
    kit.pole(SAND, 0.48, 0.62, 10.6, x, 0, z);
    [5, 7.6, 10].forEach((y) => kit.pole(stone, 0.82, 0.62, 0.34, x, y, z));
    kit.add(new THREE.SphereGeometry(0.58, 22, 16).scale(1, 1.15, 1), stone, x, 11, z);
    kit.add(new THREE.ConeGeometry(0.09, 0.9, 8), ORANGE, x, 11.9, z);
  });
  house(kit, 84, -9.2, 6.2, 3.3, "#dcd0bb", "#8a5a3a");
  house(kit, 101.5, -9.2, 6.8, 6.3, "#c9cdd0");
  [[87.5, 6], [97, 6.8]].forEach(([x, h]) => palm(kit, x, -4.4, h));

  // Lamps and trees along the way
  [5.2, 8.6, 18.6, 24.8, 80.5, 105.4].forEach((x, i) => tree(kit, x, -4, i % 2 ? 3 : 2.6));
  for (let x = 21.5; x < 112; x += 11.3) {
    kit.pole("#5b6a82", 0.045, 0.075, 5.4, x, 0, -0.35, 12);
    kit.box("#5b6a82", 0.07, 0.06, 1.3, x, 5.35, 0.25).box("#ffe9b0", 0.16, 0.05, 0.45, x, 5.3, 0.75);
  }

  const group = new THREE.Group();
  group.add(kit.mesh(0.9));
  // Road signs
  [["Coimbatore", 29.5], ["Bengaluru", 56.5], ["Hyderabad", 86]].forEach(([name, x]) => {
    const posts = solids();
    [-0.85, 0.85].forEach((side) => posts.pole("#8b98ad", 0.035, 0.035, 2.3, x + side, 0, -1.34, 10));
    posts.box("#e8edf5", 2.5, 0.8, 0.05, x, 1.75, -1.28);
    const sign = board(name, 2.4, 0.7, "#0b6b43");
    sign.position.set(x, 2.15, -1.25);
    group.add(posts.mesh(), sign);
  });
  return group;
};

// The customer's living room, open to the camera.
export const createRoom = () => {
  const { x, seat } = ROOM;
  const kit = solids();
  const wall = "#e9e2d6";
  kit.box(wall, 6.4, 2.9, 0.14, x, 0, -2.75).box(wall, 0.14, 2.9, 2.9, x - 3.2, 0, -1.3).box(wall, 0.14, 2.9, 2.9, x + 3.2, 0, -1.3);
  kit.box("#b98f63", 6.4, 0.03, 2.95, x, 0, -1.25).box("#f6f2ea", 6.3, 0.1, 0.03, x, 0.03, -2.66);
  kit.box("#d9c3a5", 3.5, 0.02, 1.9, x + 0.1, 0.03, -0.95).box("#c9684a", 3.2, 0.022, 1.6, x + 0.1, 0.031, -0.95).box("#d9c3a5", 2.8, 0.024, 1.25, x + 0.1, 0.032, -0.95);
  // Sofa
  const fabric = "#5d7691";
  const sofa = x + 0.55;
  kit.box(fabric, 2, 0.22, 0.85, sofa, 0.12, -1.8);
  [-0.44, 0.44].forEach((side) => {
    kit.box("#6b859f", 0.86, 0.17, 0.72, sofa + side, seat - 0.15, -1.68);
    kit.box("#6b859f", 0.86, 0.5, 0.2, sofa + side, seat, -2.08, [-0.14, 0, 0]);
  });
  [-1, 1].forEach((side) => kit.box(fabric, 0.2, 0.52, 0.88, sofa + side * 1.0, 0.12, -1.8));
  kit.box(fabric, 2.1, 0.78, 0.16, sofa, 0.12, -2.24).box("#e39a3b", 0.38, 0.38, 0.13, sofa + 0.68, seat + 0.03, -1.9, [-0.25, 0.1, 0.12]);
  [[-0.9, -1.5], [0.9, -1.5], [-0.9, -2.1], [0.9, -2.1]].forEach(([a, z]) => kit.pole("#6d4a2e", 0.022, 0.016, 0.13, sofa + a, 0, z, 10));
  // Floor lamp and a plant
  kit.pole("#2b3038", 0.13, 0.14, 0.03, x + 2.35, 0.03, -2.15).pole("#2b3038", 0.012, 0.012, 1.45, x + 2.35, 0.03, -2.15, 10).pole("#fff0cf", 0.13, 0.2, 0.28, x + 2.35, 1.42, -2.15);
  kit.pole("#c9684a", 0.17, 0.12, 0.3, x - 2.5, 0.03, -2.1);
  for (let i = 0; i < 15; i += 1) {
    const a = i * 2.4;
    const long = 0.5 + (i % 4) * 0.13;
    kit.add(new THREE.SphereGeometry(0.5, 10, 8).scale(0.16, 1, 0.04).translate(0, 0.45, 0).scale(1, long, 1).rotateX(0.25 + (i % 5) * 0.16), i % 2 ? "#4f7a3d" : "#659350", x - 2.5, 0.32, -2.1, [0, a, 0]);
  }
  // Window and picture
  kit.box("#ffffff", 1.5, 1.3, 0.06, x - 1.1, 0.95, -2.67).box("#bcd9ee", 0.66, 1.16, 0.07, x - 1.44, 1.02, -2.665).box("#bcd9ee", 0.66, 1.16, 0.07, x - 0.76, 1.02, -2.665);
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 5; i += 1) kit.add(new THREE.CylinderGeometry(0.05, 0.055, 1.75, 10), "#e9b872", x - 1.1 + side * (0.75 + i * 0.075), 1.55, -2.58 + (i % 2) * 0.03);
  });
  kit.box("#2b3038", 0.72, 0.52, 0.03, x + 1.15, 1.5, -2.67).box("#f4e9d6", 0.64, 0.44, 0.035, x + 1.15, 1.54, -2.668);
  kit.add(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 30), ORANGE, x + 1.02, 1.79, -2.665, [Math.PI / 2, 0, 0]).box("#33608c", 0.3, 0.1, 0.04, x + 1.25, 1.57, -2.664);
  return kit.mesh(0.88);
};

// Our workshop, open to the street: a long bench with the printer on the left
// and the packing place on the right, and more printers on the shelf behind.
export const createWorkshop = () => {
  const group = new THREE.Group();
  const [left, right] = [11.1, 16.5];
  const middle = (left + right) / 2;
  const brick = solids()
    .box("#8d4a35", right - left + 0.3, 3.3, 0.2, middle, 0, -3.5)
    .box("#8d4a35", 0.24, 3.3, 1.7, left, 0, -2.65).box("#8d4a35", 0.24, 3.3, 1.3, right, 0, -2.85);
  const inside = solids()
    .box("#c9c4ba", right - left, 0.02, 3.1, middle, 0, -1.95);
  // The bench
  const { x, z, height } = BENCH;
  inside.box("#b98553", 2.9, 0.05, 0.72, x, height - 0.05, z).box("#a9794c", 2.6, 0.03, 0.5, x, 0.24, z);
  [[-1.36, 0.28], [1.36, 0.28], [-1.36, -0.28], [1.36, -0.28]].forEach(([a, b]) => inside.box("#4a4f57", 0.07, height - 0.05, 0.07, x + a, 0, z + b));
  // Paper, tape and a mat
  inside.box("#2f6f5e", 0.5, 0.005, 0.42, PACKING_X, height, z + 0.02).add(new THREE.TorusGeometry(0.045, 0.016, 10, 24).rotateX(Math.PI / 2), ORANGE, PACKING_X + 0.42, height + 0.02, z + 0.2);
  // Boxes waiting below, and shelves
  [[13, 0.3], [13.4, 0.3], [14.2, 0.32], [14.6, 0.28]].forEach(([bx, size]) => inside.box("#b98a58", size, size * 0.8, size, bx, 0.27, z));
  [1.25, 1.95].forEach((y) => inside.box("#a9794c", 4.6, 0.04, 0.46, middle, y, -3.16));
  [-2.2, 0, 2.2].forEach((a) => inside.box("#4a4f57", 0.04, 2.5, 0.4, middle + a, 0, -3.18));
  for (let i = 0; i < 15; i += 1) {
    inside.add(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 28), [ORANGE, BLUE, GREEN, "#f2c21a", "#eceff3", "#c9382e"][i % 6], 11.75 + i * 0.29, 2.07, -3.14, [Math.PI / 2, 0.25, 0]);
  }
  const building = brick.mesh(0.95, "brick");
  const sign = board("JP SMART TECH LABS", 3, 0.42, "#0f172a");
  sign.position.set(middle, 2.75, -3.38);
  // The roof lets the daylight in
  const roof = solids().box("#3a3f47", right - left + 0.7, 0.16, 3, middle, 3.3, -2.2).mesh(0.8);
  roof.castShadow = false;
  group.add(building, roof, inside.mesh(0.7), sign);

  // Others at work on the shelf
  [[11.9, BLUE], [12.75, "#f2c21a"], [15.25, GREEN]].forEach(([px, color], i) => {
    const other = createPrinter(color);
    other.group.scale.setScalar(0.82);
    other.group.position.set(px, 1.29, -3.14);
    other.moveTo(0.02 + i * 0.03, 0.16 + i * 0.03, 0);
    const piece = solids().pole(color, 0.05, 0.06, 0.06 + i * 0.03, 0, 0.095, 0).mesh(0.5);
    other.group.add(piece);
    group.add(other.group);
  });
  const printer = createPrinter();
  printer.group.position.set(PRINTER_X, height, z);
  group.add(printer.group);
  return { group, printer };
};

// The customer's house, where the story ends.
export const createHome = () => {
  const kit = solids();
  const x = 116.3;
  const front = DOOR.z;
  kit.box("#eadfc9", 7.6, 3.2, 5, x, 0, front - 2.5).box("#f7f2e7", 8, 0.16, 5.6, x, 3.2, front - 2.4).box("#eadfc9", 7.6, 0.55, 0.14, x, 3.3, front - 0.1);
  kit.box("#f7f2e7", 1.24, 2.25, 0.06, DOOR.x, 0, front).box("#6d3f22", 0.98, 2.1, 0.08, DOOR.x, 0, front + 0.01);
  [0.28, 1.15].forEach((y) => [-0.22, 0.22].forEach((side) => kit.box("#7d4b2b", 0.32, 0.72, 0.03, DOOR.x + side, y, front + 0.055)));
  kit.ball("#e0b34a", 0.032, DOOR.x - 0.4, 1.03, front + 0.08);
  kit.box("#c9684a", 2, 0.12, 1.2, DOOR.x, 2.45, front + 0.5).box("#c4c1b8", 1.7, 0.06, 0.9, DOOR.x, 0, front + 0.45);
  [-2.3, 2.1].forEach((side) => windowAt(kit, x + side, 0.95, front + 0.01, 1.3, 1.25));
  // Porch table and pots
  kit.pole("#f2eee4", 0.33, 0.33, 0.03, TABLE.x, TABLE.height - 0.03, TABLE.z, 40).pole("#3a3f47", 0.022, 0.022, 0.7, TABLE.x, 0.02, TABLE.z, 14).pole("#3a3f47", 0.17, 0.2, 0.025, TABLE.x, 0, TABLE.z, 30);
  [[115.25, -3.2, 0.5], [117.75, -3.2, 0.62], [118.5, -3.1, 0.5]].forEach(([px, pz, size]) => {
    kit.pole("#c9684a", 0.2, 0.14, 0.34, px, 0, pz);
    tree(kit, px, pz, size);
  });
  tree(kit, 110.6, -4, 2.9);
  tree(kit, 121.6, -3.6, 2.6);
  return kit.mesh(0.9);
};
