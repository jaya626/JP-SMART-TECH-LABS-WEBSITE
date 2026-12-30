import * as THREE from "three";

/** Studio light for reflections: large soft boxes in a dark room. */
export function studioEnvironment(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color("#0a1022");
  const box = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  box("#ffffff", 9, 9, 5, 0, 10, 2);
  box("#dfe9ff", 7, 2.2, 11, -10, 2, 4);
  box("#ffd9bd", 5, 2, 10, 10, 1, 2);
  box("#7f9dff", 3, 10, 3, 0, 3, -11);
  box("#ffffff", 2.2, 5, 2, 4, 3, 11);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.025);
  pmrem.dispose();
  room.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  return target;
}

/**
 * Printed plastic: fine layer lines, a glowing edge where plastic was just laid,
 * and a colour change that climbs the object from the bottom.
 */
export function filamentMaterial(color) {
  const uniforms = {
    uNext: { value: new THREE.Color(color) },
    uEdge: { value: -1 }, // height the new colour has reached
    uHot: { value: 0 }, // height of the layer being printed
    uHeat: { value: 1 },
    uLit: { value: 0 } // light from inside shining through the plastic
  };
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.38,
    side: THREE.DoubleSide
  });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vHeight;\nvarying vec3 vUp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHeight = position.y;\nvUp = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         varying float vHeight; varying vec3 vUp;
         uniform vec3 uNext; uniform float uEdge; uniform float uHot; uniform float uHeat; uniform float uLit;`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         diffuseColor.rgb = mix(uNext, diffuseColor.rgb, smoothstep(uEdge - 0.05, uEdge + 0.05, vHeight));`
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
         // layer lines; they fade out before they get finer than the pixels
         float ridge = vHeight * 520.0;
         float visibleRidge = 1.0 - smoothstep(0.9, 2.6, fwidth(ridge));
         normal = normalize(normal + vUp * sin(ridge) * 0.26 * visibleRidge);`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
         totalEmissiveRadiance += vec3(1.0, 0.34, 0.06) * uHeat * 1.6 * smoothstep(uHot - 0.07, uHot, vHeight);
         totalEmissiveRadiance += diffuseColor.rgb * uLit * 0.38;`
      );
  };
  m.userData.uniforms = uniforms;
  return m;
}

/** Round soft glow, drawn as light added to the picture. */
export function glowSprite(color, size) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,.42)");
  g.addColorStop(0.55, "rgba(255,255,255,.1)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c),
      color,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0
    })
  );
  s.scale.setScalar(size);
  return s;
}
