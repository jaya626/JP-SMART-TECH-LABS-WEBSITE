// What the sets of the shop film are built with: real-looking surfaces, coloured
// solids merged into one mesh, painted pictures and sign boards. In metres.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ease, merge } from "../sceneKit";

export const GREEN = "#5f7f3a";
export const DARK = "#20242c";
export const CARD = "#b98a58";
export const SAND = "#d9c7a6";
export const GLASS = "#5f7f96";
export const HAZE = "#dbe5ee";
export const FONT = '"Space Grotesk", Inter, Arial, sans-serif';

// ---------- small helpers ----------

export const clamp = (value) => Math.min(1, Math.max(0, value));
// 0 before a, 1 after b, gently in between.
export const span = (time, a, b) => ease(clamp((time - a) / (b - a)));
export const mix = (a, b, t) => a + (b - a) * t;

export const shotAt = (shots, time) => {
  const next = shots.findIndex(([at]) => at > time);
  if (next === 0) return shots[0].slice(1);
  if (next === -1) return shots.at(-1).slice(1);
  const [a, b] = [shots[next - 1], shots[next]];
  const t = span(time, a[0], b[0]);
  return a.slice(1).map((value, i) => mix(value, b[i + 1], t));
};

// Real surfaces are never one flat colour: stains, grain and joints, worked out
// from where a point is. kind: "plain", "street" (asphalt and paving) or "brick".
const surface = (roughness, kind = "plain") => {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
  const joints = {
    plain: "",
    street: `
      bool road = vPlace.z > 0.35 && vPlace.z < 4.6;
      if (road) {
        grain = 0.72 + 0.5 * noise(vPlace * 55.0) + 0.3 * (noise(vPlace * vec3(0.8, 1.0, 5.0)) - 0.5);
      } else if (vPlace.z > -5.0) {
        vec2 tile = abs(fract(vPlace.xz / 0.42) - 0.5);
        float line = smoothstep(0.462, 0.485, max(tile.x, tile.y)) * (1.0 - smoothstep(0.02, 0.12, fwidth(vPlace.x)));
        grain = (grain - 0.06 + 0.12 * noise(floor(vPlace / 0.42) * 3.7)) * (1.0 - 0.3 * line);
      } else {
        grain = 0.7 + 0.6 * noise(vPlace * vec3(1.3, 1.0, 3.0));
      }`,
    brick: `
      float row = floor(vPlace.y / 0.1);
      float along = vPlace.x + vPlace.z;
      vec2 brick = vec2(fract(along / 0.26 + 0.5 * mod(row, 2.0)), fract(vPlace.y / 0.1));
      float mortar = max(step(brick.x, 0.05), step(brick.y, 0.13));
      grain = mix(grain * (0.82 + 0.36 * noise(vec3(floor(along / 0.26 + 0.5 * mod(row, 2.0)) * 5.1, row * 3.3, 1.0))), 1.4, mortar * 0.55);`,
  }[kind];
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPlace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vPlace;
        float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec3 x) {
          vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float grain = 0.84 + 0.2 * noise(vPlace * 2.3) + 0.12 * noise(vPlace * 11.0);
        ${joints}
        diffuseColor.rgb *= grain;`);
  };
  material.customProgramCacheKey = () => `story-${kind}`;
  return material;
};

// Coloured solids put together in one mesh, which draws fast.
export const solids = () => {
  const list = [];
  const add = (geometry, color, x = 0, y = 0, z = 0, [rx, ry, rz] = [0, 0, 0]) => {
    geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    list.push(geometry);
    return kit;
  };
  const kit = {
    add,
    // y is the bottom of boxes, cylinders and cones, and the middle of balls.
    box: (color, w, h, d, x, y, z, turn) =>
      add(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.018, w / 5, h / 5, d / 5)), color, x, y + h / 2, z, turn),
    pole: (color, top, bottom, h, x, y, z, sides = 20) =>
      add(new THREE.CylinderGeometry(top, bottom, h, sides), color, x, y + h / 2, z),
    ball: (color, r, x, y, z) => add(new THREE.SphereGeometry(r, 22, 16), color, x, y, z),
    mesh: (roughness = 0.6, kind) => {
      const mesh = new THREE.Mesh(merge(list), surface(roughness, kind));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    },
  };
  return kit;
};

export const pictureOf = (width, height, paint) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
};

export const panel = (w, h, map) =>
  new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false, transparent: true }));

export const board = (text, w, h, background, color = "#ffffff") =>
  panel(w, h, pictureOf(512, Math.round((512 * h) / w), (ctx) => {
    const { width, height } = ctx.canvas;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = color;
    let size = height * 0.52;
    ctx.font = `700 ${size}px ${FONT}`;
    size *= Math.min(1, (width * 0.88) / ctx.measureText(text).width);
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, width / 2, height / 2 + size * 0.05);
  }));


// A rounded part: rings [y, half width, half depth, z] joined by a smooth skin.
export const limbShape = (rings, sides = 18) => {
  const curve = new THREE.CatmullRomCurve3(rings.map(([y, w, d]) => new THREE.Vector3(y, w, d)), false, "centripetal");
  const middle = new THREE.CatmullRomCurve3(rings.map(([y, , , z = 0]) => new THREE.Vector3(y, z, 0)), false, "centripetal");
  const steps = (rings.length - 1) * 5;
  const geometry = new THREE.CylinderGeometry(1, 1, 1, sides, steps);
  const place = geometry.attributes.position;
  for (let i = 0; i < place.count; i += 1) {
    const t = clamp(0.5 - place.getY(i));
    const at = curve.getPoint(t);
    place.setXYZ(i, place.getX(i) * Math.max(0.001, at.y), at.x, place.getZ(i) * Math.max(0.001, at.z) + middle.getPoint(t).y);
  }
  geometry.computeVertexNormals();
  return geometry;
};

