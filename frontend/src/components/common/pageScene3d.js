// The 3D prints behind the page titles (see PageScene.jsx). Same plastic,
// light and glow as the home page hero. Lengths are in units of 100 mm.
// The shop page has its own: shopStory/.
import * as THREE from "three";
import { filamentMaterial, glowSprite } from "../home/hero3d/materials";
import { BLUE, NAVY, ORANGE, VASE_HEIGHT, WHITE, createHead, createStage, ease, merge, twistedVase, vaseRadius } from "./sceneKit";

// Seconds: printing, showing the finished print, and taking it down again.
const PRINT = 8;
const SHOW = 8;
const CLEAR = 1.4;

// ---------- objects ----------
// Each returns { parts: [{ geometry, color, x?, z?, spin? }], height, reach }.
// reach(t): how far from the middle the nozzle moves at height share t, [x, z].
// spin: turns on its own once printed (gears).

const gear = (teeth, height) => {
  const pitch = teeth * 0.066;
  const shape = new THREE.Shape();
  for (let i = 0; i < teeth; i += 1) {
    const step = (Math.PI * 2) / teeth;
    [[-0.3, -0.07], [-0.15, 0.065], [0.15, 0.065], [0.3, -0.07]].forEach(([share, out], k) => {
      const a = (i + share) * step;
      const point = [Math.cos(a) * (pitch + out), Math.sin(a) * (pitch + out)];
      if (i || k) shape.lineTo(...point);
      else shape.moveTo(...point);
    });
  }
  shape.closePath();
  const hole = (x, y, r) => shape.holes.push(new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true));
  hole(0, 0, pitch * 0.2);
  for (let i = 0; i < 6; i += 1) {
    hole(Math.cos((i * Math.PI) / 3) * pitch * 0.56, Math.sin((i * Math.PI) / 3) * pitch * 0.56, pitch * 0.17);
  }
  const body = new THREE.ExtrudeGeometry(shape, { depth: height, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 24 });
  body.rotateX(-Math.PI / 2);
  return body;
};

const services = () => {
  const [a, b] = [20, 12];
  const apart = (a + b) * 0.066;
  return {
    height: 0.72,
    tilt: 30,
    scale: 0.98,
    reach: () => [1.3, 1.1],
    parts: [
      { geometry: gear(a, 0.7), color: ORANGE, x: -0.62, spin: 0.35 },
      // Half a tooth on, so the teeth of the two gears fit into each other.
      { geometry: gear(b, 0.7), color: BLUE, x: apart - 0.62, turn: Math.PI + Math.PI / b, spin: (-0.35 * a) / b },
    ],
  };
};

const spool = (bottom) => {
  const lathe = (points) => {
    const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 72);
    g.translate(0, bottom, 0);
    return g;
  };
  const windings = [[0.86, 0.1]];
  for (let i = 0; i <= 60; i += 1) windings.push([0.84 + 0.035 * Math.abs(Math.sin((i / 10) * Math.PI)), 0.1 + (i / 60) * 0.44]);
  return {
    frame: merge([
      lathe([[0.3, 0], [1.05, 0], [1.08, 0.03], [1.08, 0.07], [1.05, 0.1], [0.3, 0.1], [0.3, 0]]),
      lathe([[0.3, 0.54], [1.05, 0.54], [1.08, 0.57], [1.08, 0.61], [1.05, 0.64], [0.3, 0.64], [0.3, 0.54]]),
      lathe([[0.3, 0.1], [0.3, 0.54]]),
    ]),
    filament: lathe(windings),
  };
};

const materials = () => ({
  height: 2.02,
  reach: () => [0.95, 0.95],
  parts: [[0, ORANGE], [0.69, BLUE], [1.38, "#7fb51c"]].flatMap(([y, color]) => {
    const { frame, filament } = spool(y);
    return [{ geometry: frame, color: WHITE }, { geometry: filament, color }];
  }),
});

// A map pin standing on a round foot.
const contact = () => {
  const R = 0.78;
  const top = 1.55;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.12);
  shape.bezierCurveTo(-0.16, 0.5, -R, 0.9, -R, top);
  shape.absarc(0, top, R, Math.PI, 0, true);
  shape.bezierCurveTo(R, 0.9, 0.16, 0.5, 0, 0.12);
  shape.holes.push(new THREE.Path().absarc(0, top, 0.33, 0, Math.PI * 2, true));
  const pin = new THREE.ExtrudeGeometry(shape, { depth: 0.34, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 5, curveSegments: 48 });
  pin.translate(0, 0, -0.17);
  const foot = (r, y, h) => {
    const g = new THREE.CylinderGeometry(r, r, h, 90);
    g.translate(0, y + h / 2, 0);
    return g;
  };
  return {
    height: top + R + 0.06,
    reach: (t) => [t < 0.06 ? 1 : 0.2 + 0.55 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.6), t < 0.06 ? 1 : 0.2],
    parts: [
      { geometry: pin, color: ORANGE },
      { geometry: merge([foot(1.1, 0, 0.08), foot(0.72, 0.08, 0.08)]), color: NAVY },
    ],
  };
};

// A star-shaped vase that twists as it grows.
const gallery = () => ({
  height: VASE_HEIGHT,
  reach: (t) => [vaseRadius(t), vaseRadius(t)],
  parts: [{ geometry: twistedVase(), color: ORANGE }],
});

const OBJECTS = { services, materials, gallery, contact };

// ---------- loose filament ----------

// A strand of filament winding around the print.
const createStrand = (color, radius, lift, start) => {
  const points = Array.from({ length: 90 }, (_, i) => {
    const t = i / 89;
    const a = start + t * Math.PI * 3.1;
    const r = radius + 0.3 * Math.sin(t * 9);
    return new THREE.Vector3(Math.cos(a) * r, lift + t * 2.1 + 0.18 * Math.sin(a * 2), Math.sin(a) * r);
  });
  const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 260, 0.022, 7);
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.3 }));
};

// ---------- the scene ----------

/** Fills mount with the named print and runs it until dispose(). */
export function createPageScene(mount, name, { still = false } = {}) {
  const object = OBJECTS[name]();
  const { height } = object;

  // Starts part-way, so there is something to see at once.
  return createStage(mount, { still, start: still ? PRINT + 2 : PRINT * 0.3 }, ({ scene, camera }) => {
    const table = new THREE.Group(); // turns: the plate and the print on it
    table.scale.setScalar(object.scale || 1);
    scene.add(table);

    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(1.95, 1.95, 0.09, 96),
      new THREE.MeshStandardMaterial({ color: "#26324a", roughness: 0.55, metalness: 0.35 }),
    );
    plate.position.y = -0.05;
    plate.receiveShadow = true;
    const edge = new THREE.Mesh(
      new THREE.TorusGeometry(1.95, 0.022, 10, 120),
      new THREE.MeshStandardMaterial({ color: ORANGE, emissive: ORANGE, emissiveIntensity: 0.7 }),
    );
    edge.rotation.x = Math.PI / 2;
    table.add(plate, edge);

    // Everything above the nozzle is hidden, so the print grows layer by layer.
    const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    const parts = object.parts.map(({ geometry, color, x = 0, z = 0, turn = 0, spin = 0 }) => {
      const material = filamentMaterial(color);
      material.clippingPlanes = [cut];
      material.clipShadows = true;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, 0, z);
      mesh.rotation.y = turn;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      table.add(mesh);
      return { mesh, spin, uniforms: material.userData.uniforms };
    });

    const head = createHead();
    const glow = glowSprite("#ff7a2a", 0.8);
    const strands = [createStrand(ORANGE, 2.5, -0.2, 0), createStrand(BLUE, 2.75, 0.1, 2.4)];
    scene.add(head, glow, ...strands);

    const resize = (width, tall) => {
      camera.aspect = width / tall;
      const tilt = THREE.MathUtils.degToRad(object.tilt || 17);
      // Far enough for the plate on narrow bands, and for the print on wide ones.
      const distance = Math.max(8.2, 9.6 / camera.aspect);
      const middle = 1.05;
      camera.position.set(0, middle + Math.sin(tilt) * distance, Math.cos(tilt) * distance);
      camera.lookAt(0, middle, 0);
      // Centred in what the fixed page header leaves free.
      camera.setViewOffset(width, tall, 0, -34, width, tall);
    };

    const draw = (time) => {
      const at = time % (PRINT + SHOW + CLEAR);
      const printing = at < PRINT;
      const clearing = at > PRINT + SHOW;
      const done = printing ? at / PRINT : clearing ? 1 - ease((at - PRINT - SHOW) / CLEAR) : 1;
      const level = done * height;
      const scale = table.scale.y;

      cut.constant = done === 1 ? 100 : level * scale;
      table.rotation.y = time * 0.22;
      // Gears turn once they are finished, and start and stop gently.
      const shown = Math.max(0, Math.min(at - PRINT, SHOW));
      const spun = shown - Math.sin((shown / SHOW) * Math.PI * 2) * (SHOW / (Math.PI * 2));
      parts.forEach(({ mesh, spin, uniforms }, i) => {
        mesh.rotation.y = (object.parts[i].turn || 0) + spin * spun;
        uniforms.uHot.value = level;
        uniforms.uHeat.value = printing ? 1 : 0;
      });

      // The head follows the outline while printing and lifts away afterwards.
      const away = printing ? 1 - ease(Math.min(1, at / 0.9)) : ease(Math.min(1, (at - PRINT) / 1.4));
      const [rx, rz] = object.reach(done);
      const a = time * 2.6;
      head.position.set(Math.cos(a) * rx * scale * (1 - away), level * scale + 0.015 + away * 3.2, Math.sin(a) * rz * scale * (1 - away));
      head.visible = away < 1;
      glow.position.copy(head.position);
      glow.material.opacity = printing ? 0.85 * (1 - away) : 0;

      strands.forEach((strand, i) => {
        strand.rotation.y = time * (i ? -0.16 : 0.24);
        strand.position.y = Math.sin(time * 0.7 + i * 2) * 0.09;
      });
    };

    return { resize, draw };
  });
}
