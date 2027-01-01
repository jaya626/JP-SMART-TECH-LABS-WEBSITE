import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { filamentMaterial } from "./materials";

export const LANTERN_H = 2.1;

const PROFILE = new THREE.CatmullRomCurve3(
  [
    [0.5, 0], [0.62, 0.2], [0.8, 0.62], [0.84, 0.95], [0.7, 1.38], [0.5, 1.74], [0.47, 1.94], [0.54, LANTERN_H]
  ].map(([r, y]) => new THREE.Vector3(r, y, 0))
);

/** Radius of the lantern at height share t (0..1). */
export const lanternRadius = (t) => PROFILE.getPoint(Math.max(0, Math.min(1, t))).x;

class Strand extends THREE.Curve {
  constructor(start, turn) {
    super();
    this.start = start;
    this.turn = turn;
  }

  getPoint(t, out = new THREE.Vector3()) {
    const p = PROFILE.getPoint(t);
    const a = this.start + this.turn * t;
    return out.set(Math.cos(a) * p.x, p.y, Math.sin(a) * p.x);
  }
}

/** The printed object: a lattice lantern around a white diffuser. */
export function createLantern(color, detail) {
  const group = new THREE.Group();
  const strands = [];
  const count = 13;
  const turn = Math.PI * 0.92;
  // All strands are the same two shapes turned around the axis: working out
  // the curve only twice makes the page start much faster.
  for (const direction of [turn, -turn]) {
    const strand = new THREE.TubeGeometry(new Strand(0, direction), detail ? 120 : 90, 0.034, detail ? 8 : 7);
    strands.push(strand);
    for (let i = 1; i < count; i++) strands.push(strand.clone().rotateY((i / count) * Math.PI * 2));
  }
  const ring = (r, y, thick) => {
    const g = new THREE.TorusGeometry(r, thick, 14, 120);
    g.rotateX(Math.PI / 2);
    g.translate(0, y, 0);
    return g;
  };
  strands.push(ring(0.5, 0.045, 0.05), ring(0.535, LANTERN_H - 0.02, 0.046));
  const base = new THREE.CylinderGeometry(0.5, 0.5, 0.07, 96);
  base.translate(0, 0.035, 0);
  strands.push(base);
  const shell = mergeGeometries(strands);
  strands.forEach((g) => g.dispose());

  const plastic = filamentMaterial(color);
  const lattice = new THREE.Mesh(shell, plastic);
  lattice.castShadow = true;
  lattice.receiveShadow = true;

  const outline = [];
  for (let i = 0; i <= 60; i++) {
    const t = 0.03 + (i / 60) * 0.93;
    const p = PROFILE.getPoint(t);
    outline.push(new THREE.Vector2(p.x * 0.74, p.y));
  }
  const diffuserMat = new THREE.MeshStandardMaterial({
    color: "#efe9df",
    roughness: 0.7,
    emissive: "#ffa04a",
    emissiveIntensity: 0,
    side: THREE.DoubleSide
  });
  const diffuser = new THREE.Mesh(new THREE.LatheGeometry(outline, 96), diffuserMat);
  group.add(lattice, diffuser);
  return { group, plastic, diffuser: diffuserMat };
}
