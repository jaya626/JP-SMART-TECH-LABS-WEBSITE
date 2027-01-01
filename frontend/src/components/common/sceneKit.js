// What the 3D scenes behind the page titles share: colours, the printer head,
// the twisted vase, and the stage (light, size, running, cleaning up).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { studioEnvironment } from "../home/hero3d/materials";

export const ORANGE = "#ff5a0a";
export const BLUE = "#1597d4";
export const NAVY = "#33466e";
export const WHITE = "#eef1f6";

export const ease = (t) => t * t * (3 - 2 * t);

export const merge = (list) => {
  const plain = list.map((g) => {
    const copy = g.index ? g.toNonIndexed() : g.clone();
    copy.deleteAttribute("uv");
    g.dispose();
    return copy;
  });
  const merged = mergeGeometries(plain);
  plain.forEach((g) => g.dispose());
  return merged;
};

export const VASE_HEIGHT = 2.25;

export const vaseRadius = (t) => 0.62 + 0.36 * Math.sin(0.35 + t * 3.3) * (1 - t * 0.35) + 0.16 * t * t;

// A star-shaped vase that twists as it grows.
export const twistedVase = () => {
  const wall = new THREE.CylinderGeometry(1, 1, VASE_HEIGHT, 220, 90, true);
  const place = wall.attributes.position;
  for (let i = 0; i < place.count; i += 1) {
    const t = place.getY(i) / VASE_HEIGHT + 0.5;
    const a = Math.atan2(place.getZ(i), place.getX(i));
    const r = vaseRadius(t) * (1 + 0.085 * Math.cos(10 * (a + t * 1.5)));
    place.setXYZ(i, Math.cos(a) * r, t * VASE_HEIGHT, Math.sin(a) * r);
  }
  wall.computeVertexNormals();
  const floor = new THREE.CylinderGeometry(vaseRadius(0) * 0.95, vaseRadius(0) * 0.95, 0.05, 80);
  floor.translate(0, 0.025, 0);
  return merge([wall, floor]);
};

export const createHead = () => {
  const head = new THREE.Group();
  const part = (geometry, options, y) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial(options));
    mesh.position.y = y;
    mesh.castShadow = true;
    head.add(mesh);
  };
  part(new THREE.CylinderGeometry(0.13, 0.03, 0.17, 24), { color: "#d9a441", metalness: 1, roughness: 0.25 }, 0.085);
  part(new RoundedBoxGeometry(0.42, 0.2, 0.34, 3, 0.03), { color: "#c3cad6", metalness: 0.9, roughness: 0.35 }, 0.27);
  part(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 20), { color: "#c3cad6", metalness: 0.9, roughness: 0.3 }, 0.42);
  for (let i = 0; i < 4; i += 1) {
    part(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 32), { color: "#8e99ab", metalness: 0.9, roughness: 0.3 }, 0.5 + i * 0.075);
  }
  return head;
};

/**
 * A lit, transparent 3D picture that fills mount and runs until dispose().
 * build({ scene, camera, key, canvas }) fills it and returns
 * { resize(width, height), draw(seconds) }. still: one picture, at `start`.
 */
export function createStage(mount, { still, start }, build) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  mount.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const env = studioEnvironment(renderer);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.95;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.5, 60);

  const key = new THREE.DirectionalLight("#fff4e8", 2.7);
  key.position.set(4, 8, 5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(1024);
  key.shadow.normalBias = 0.025;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3.5, bottom: -3, near: 1, far: 20 });
  const rim = new THREE.DirectionalLight("#8fb4ff", 1.4);
  rim.position.set(-5, 4, -6);
  scene.add(key, key.target, rim);

  const { resize, draw } = build({ scene, camera, key, canvas: renderer.domElement });

  let time = start;
  let last = 0;
  let frame = 0;
  let visible = true;

  const render = () => {
    draw(time);
    renderer.render(scene, camera);
  };
  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    // The first frame can be stamped just before run() was called.
    time += Math.min(Math.max((now - last) / 1000, 0), 0.05);
    last = now;
    render();
  };
  const run = () => {
    cancelAnimationFrame(frame);
    if (still || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const fit = () => {
    const width = mount.clientWidth || 1;
    const height = mount.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    resize(width, height);
    render();
  };

  const sizes = new ResizeObserver(fit);
  sizes.observe(mount);
  // Nothing is drawn while the title is scrolled out of view.
  const views = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    run();
  });
  views.observe(mount);

  fit();
  run();

  return {
    dispose() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      views.disconnect();
      scene.traverse((item) => {
        item.geometry?.dispose();
        item.material?.map?.dispose();
        item.material?.dispose();
      });
      key.shadow.dispose();
      env.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
