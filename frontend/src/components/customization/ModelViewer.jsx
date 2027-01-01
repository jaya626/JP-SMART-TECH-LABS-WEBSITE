import { useEffect, useRef, useState } from "react";

import * as THREE from "three";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { Home, Minus, Plus, RotateCw } from "lucide-react";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PRINT_AREA_MM } from "./printArea";

// Build plate drawn under the models (mm), the size of a common Bambu plate.
const PLATE_MM = PRINT_AREA_MM;
const GAP_MM = 12;
const SKY = "#2b313b";
const FLOOR = "#1b1f26";
const NAME_ROOM = 14; // pixels between a model and its name

// The floor: a 10 mm grid with a stronger line every 50 mm that runs to the
// horizon however far the view zooms out, and the printer's plate marked on it.
const createFloor = () => {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: {
        uFloor: { value: new THREE.Color(FLOOR) },
        uSky: { value: new THREE.Color(SKY) },
        uEye: { value: new THREE.Vector3() },
        uReach: { value: 1 },
        uPlate: { value: PLATE_MM / 2 },
      },
      vertexShader: `
        varying vec2 vPlace;
        void main() {
          vec4 place = modelMatrix * vec4(position, 1.0);
          vPlace = place.xz;
          gl_Position = projectionMatrix * viewMatrix * place;
        }`,
      fragmentShader: `
        uniform vec3 uFloor; uniform vec3 uSky; uniform vec3 uEye; uniform float uReach; uniform float uPlate;
        varying vec2 vPlace;
        // Lines one pixel wide, fading away where they would run together.
        float lines(float every) {
          vec2 at = vPlace / every;
          vec2 width = fwidth(at);
          vec2 near = abs(fract(at - 0.5) - 0.5) / max(width, vec2(1e-6));
          vec2 line = (1.0 - clamp(near - 0.2, 0.0, 1.0)) * (1.0 - smoothstep(0.06, 0.3, width));
          return max(line.x, line.y);
        }
        void main() {
          vec2 off = abs(vPlace);
          float edge = max(off.x, off.y) - uPlate;
          float pixel = max(fwidth(edge), 1e-6);
          vec3 color = uFloor * (edge < 0.0 ? 1.28 : 1.0);
          color = mix(color, vec3(0.075, 0.09, 0.115), lines(10.0) * 0.6);
          color = mix(color, vec3(0.13, 0.155, 0.2), lines(50.0) * 0.75);
          color = mix(color, vec3(0.16, 0.19, 0.24), lines(500.0) * 0.8);
          color = mix(color, vec3(1.0, 0.42, 0.12), (1.0 - clamp(abs(edge) / pixel - 0.6, 0.0, 1.0)) * 0.6);
          float far = smoothstep(0.15, 1.0, length(vPlace - uEye.xz) / uReach);
          gl_FragColor = vec4(mix(color, uSky, far), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  floor.frustumCulled = false;
  floor.renderOrder = -1;
  return floor;
};

/**
 * 3D simulation of the uploaded models.
 *
 * models:     [{ id, name, buffer, color }]  colour is a hex string; a new
 *             buffer for the same id (the model was turned) redraws it
 * selectedId: "all" shows every model laid out on the plate; an id shows
 *             that model on its own
 * onSelect:   called with a model id when a model is clicked in "all"
 * autoRotate: turn the view slowly; onAutoRotate(on) switches it
 */
function ModelViewer({ models, selectedId = "all", onSelect, autoRotate = false, onAutoRotate }) {
  const mountRef = useRef(null);
  const stateRef = useRef(null);
  const namesRef = useRef(new Map());
  const onSelectRef = useRef(onSelect);
  const [error, setError] = useState("");

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // ---------- scene (once) ----------
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SKY);

    const camera = new THREE.PerspectiveCamera(40, 1, 1, 10000);
    camera.position.set(220, 200, 260);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false; // only when the models change
    renderer.setSize(mount.clientWidth || 1, mount.clientHeight || 1);
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.autoRotateSpeed = 1.2;
    // Keep the view on the plate: the camera never goes under the bed
    // (which shows only the dark underside) and zoom stays in a useful range.
    controls.maxPolarAngle = THREE.MathUtils.degToRad(84);
    controls.minDistance = 20;
    controls.maxDistance = PLATE_MM * 6;
    controls.screenSpacePanning = true;

    scene.add(new THREE.HemisphereLight("#ffffff", "#30343c", 1.6));
    const key = new THREE.DirectionalLight("#ffffff", 2.4);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(2048);
    key.shadow.radius = 5;
    const rim = new THREE.DirectionalLight("#ffe3d1", 0.7);
    rim.position.set(-200, 120, -160);
    scene.add(key, key.target, rim);

    const floor = createFloor();
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.38, depthWrite: false }));
    shade.receiveShadow = true;
    scene.add(floor, shade);

    const group = new THREE.Group();
    scene.add(group);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downAt = null;

    const onPointerDown = (event) => {
      downAt = { x: event.clientX, y: event.clientY };
    };
    // A click (not a drag) on a model selects it.
    const onPointerUp = (event) => {
      if (!downAt || Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(group.children.filter((mesh) => mesh.visible), false)[0];
      if (hit) onSelectRef.current?.(hit.object.userData.id);
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    // Panning may not carry the view away from the models or below the
    // plate: move the point the camera looks at back inside the allowed box
    // (the models plus a margin, set when the camera is fitted), and the
    // camera with it.
    const HALF = PLATE_MM / 2;
    const panBounds = new THREE.Box3(new THREE.Vector3(-HALF, 0, -HALF), new THREE.Vector3(HALF, HALF, HALF));
    const clampedTarget = new THREE.Vector3();
    const keepOnPlate = () => {
      const target = controls.target;
      clampedTarget.copy(target).clamp(panBounds.min, panBounds.max);
      if (!clampedTarget.equals(target)) {
        camera.position.add(clampedTarget.clone().sub(target));
        target.copy(clampedTarget);
      }
    };

    const top = new THREE.Vector3();
    const placeNames = () => {
      const shown = []; // names that would cover another one are left out
      for (const [id, label] of namesRef.current) {
        const mesh = stateRef.current?.meshes.get(id);
        if (!mesh) continue;
        top.set(mesh.position.x, mesh.geometry.boundingBox.max.y, mesh.position.z).project(camera);
        const x = ((top.x + 1) / 2) * mount.clientWidth;
        const y = ((1 - top.y) / 2) * mount.clientHeight - NAME_ROOM;
        label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        const covered = shown.some(([otherX, otherY]) => Math.abs(otherX - x) < 110 && Math.abs(otherY - y) < 28);
        label.style.visibility = covered ? "hidden" : "visible";
        if (!covered) shown.push([x, y]);
      }
    };

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      keepOnPlate();
      controls.update();
      // The floor goes where the view goes, so its end is never seen.
      const away = camera.position.distanceTo(controls.target);
      const reach = away * 9 + PLATE_MM;
      floor.scale.setScalar(reach * 1.5);
      floor.position.set(camera.position.x, -away * 0.0004, camera.position.z);
      floor.material.uniforms.uEye.value.copy(camera.position);
      floor.material.uniforms.uReach.value = reach;
      placeNames();
      renderer.render(scene, camera);
    };

    const resize = new ResizeObserver(() => {
      if (!mount.clientWidth || !mount.clientHeight) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    });
    resize.observe(mount);

    stateRef.current = { scene, camera, renderer, controls, group, key, shade, panBounds, meshes: new Map(), home: null };
    animate();

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      for (const mesh of stateRef.current.meshes.values()) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      for (const part of [floor, shade]) {
        part.geometry.dispose();
        part.material.dispose();
      }
      key.shadow.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      stateRef.current = null;
    };
  }, []);

  // ---------- meshes: add new models, drop removed ones ----------
  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;

    const buffers = new Map(models.map((model) => [model.id, model.buffer]));
    for (const [id, mesh] of state.meshes) {
      if (buffers.get(id) !== mesh.userData.buffer) {
        state.group.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
        state.meshes.delete(id);
      }
    }

    const loader = new STLLoader();
    let failed = "";
    for (const model of models) {
      if (state.meshes.has(model.id)) continue;
      try {
        const geometry = loader.parse(model.buffer);
        // STL is Z-up; three.js is Y-up.
        geometry.rotateX(-Math.PI / 2);
        geometry.computeVertexNormals();
        geometry.computeBoundingBox();
        // Centre on X/Z and stand it on the plate.
        const box = geometry.boundingBox;
        geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
        geometry.computeBoundingBox();

        const mesh = new THREE.Mesh(
          geometry,
          new THREE.MeshStandardMaterial({ color: model.color, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide }),
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.id = model.id;
        mesh.userData.buffer = model.buffer;
        state.group.add(mesh);
        state.meshes.set(model.id, mesh);
      } catch {
        failed = `${model.name} could not be shown in 3D.`;
      }
    }
    setError(failed);
  }, [models]);

  // ---------- colours (no camera move) ----------
  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;
    for (const model of models) state.meshes.get(model.id)?.material.color.set(model.color);
  }, [models]);

  // Change only when files are added, removed or turned.
  const layoutKey = models.map((model) => model.id).join("|");
  const turnKey = models.map((model) => model.turnKey).join("|");

  // ---------- visibility, layout and camera ----------
  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;

    const ids = layoutKey ? layoutKey.split("|") : [];
    const showAll = selectedId === "all" || !state.meshes.has(selectedId);
    const visible = [];

    for (const id of ids) {
      const mesh = state.meshes.get(id);
      if (!mesh) continue;
      mesh.visible = showAll || id === selectedId;
      mesh.position.set(0, 0, 0);
      if (mesh.visible) visible.push(mesh);
    }

    // Lay the models out in rows on the plate (or in the middle when alone),
    // the tall ones at the back so they hide nothing.
    if (visible.length > 1) {
      visible.sort((a, b) => b.geometry.boundingBox.max.y - a.geometry.boundingBox.max.y);
      const sizes = visible.map((mesh) => {
        const size = new THREE.Vector3();
        mesh.geometry.boundingBox.getSize(size);
        return size;
      });
      const totalArea = sizes.reduce((sum, size) => sum + (size.x + GAP_MM) * (size.z + GAP_MM), 0);
      const rowWidth = Math.max(Math.sqrt(totalArea) * 1.2, ...sizes.map((size) => size.x));
      let x = 0;
      let z = 0;
      let rowDepth = 0;
      const placed = [];

      visible.forEach((mesh, index) => {
        const size = sizes[index];
        if (x > 0 && x + size.x > rowWidth) {
          x = 0;
          z += rowDepth + GAP_MM;
          rowDepth = 0;
        }
        placed.push([mesh, x + size.x / 2, z + size.z / 2]);
        x += size.x + GAP_MM;
        rowDepth = Math.max(rowDepth, size.z);
      });

      const bounds = new THREE.Box3();
      placed.forEach(([mesh, px, pz]) => {
        mesh.position.set(px, 0, pz);
        bounds.expandByObject(mesh);
      });
      const centre = bounds.getCenter(new THREE.Vector3());
      placed.forEach(([mesh]) => {
        mesh.position.x -= centre.x;
        mesh.position.z -= centre.z;
      });
    }

    // Fit the camera to what is shown.
    const bounds = new THREE.Box3();
    visible.forEach((mesh) => bounds.expandByObject(mesh));
    if (bounds.isEmpty()) return;

    const size = bounds.getSize(new THREE.Vector3());
    const centre = bounds.getCenter(new THREE.Vector3());
    const radius = Math.max(size.length() / 2, 20);
    const distance = radius / Math.sin(THREE.MathUtils.degToRad(state.camera.fov / 2)) * 1.05;

    state.camera.near = Math.max(0.5, distance / 500);
    state.camera.far = distance * 50;
    state.camera.position.copy(centre).add(new THREE.Vector3(0.62, 0.5, 0.78).normalize().multiplyScalar(distance));
    state.camera.updateProjectionMatrix();
    state.controls.target.copy(centre);
    // The light covers what is shown, with room for its shadow.
    const wide = radius * 1.5;
    state.key.position.copy(centre).add(new THREE.Vector3(0.45, 1, 0.5).multiplyScalar(radius * 3));
    state.key.target.position.copy(centre);
    Object.assign(state.key.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, near: radius * 0.5, far: radius * 8 });
    state.key.shadow.camera.updateProjectionMatrix();
    state.key.shadow.normalBias = radius * 0.006;
    state.shade.scale.setScalar(radius * 6);
    state.shade.position.set(centre.x, 0, centre.z);
    state.renderer.shadowMap.needsUpdate = true;
    // Zoom and pan limits follow the size of what is shown. The far limit
    // always leaves room to see the whole model, however large it is.
    state.controls.minDistance = Math.max(5, radius * 0.6);
    state.controls.maxDistance = Math.max(distance * 3, PLATE_MM * 4);
    const margin = Math.max(radius * 0.5, 10);
    state.panBounds.min.set(bounds.min.x - margin, 0, bounds.min.z - margin);
    state.panBounds.max.set(bounds.max.x + margin, Math.max(bounds.max.y, 10), bounds.max.z + margin);
    state.controls.update();
    state.home = { position: state.camera.position.clone(), target: centre.clone() };
  }, [layoutKey, turnKey, selectedId]);

  useEffect(() => {
    if (stateRef.current) stateRef.current.controls.autoRotate = autoRotate;
  }, [autoRotate]);

  const zoom = (factor) => {
    const state = stateRef.current;
    if (!state) return;
    const { controls } = state;
    const offset = state.camera.position.clone().sub(controls.target).multiplyScalar(factor);
    offset.clampLength(controls.minDistance, controls.maxDistance);
    state.camera.position.copy(controls.target).add(offset);
  };

  const resetView = () => {
    const state = stateRef.current;
    if (!state?.home) return;
    state.camera.position.copy(state.home.position);
    state.controls.target.copy(state.home.target);
    state.controls.update();
  };

  return (
    <div className="studio-viewer">
      <div ref={mountRef} className="studio-viewer-canvas" />

      {selectedId === "all" && models.length > 1 && models.map((model) => (
        <button
          key={model.id}
          ref={(label) => {
            if (label) namesRef.current.set(model.id, label);
            else namesRef.current.delete(model.id);
          }}
          type="button"
          className="studio-viewer-name"
          onClick={() => onSelect?.(model.id)}
          title={`Set up ${model.name}`}
        >
          {model.name.replace(/\.stl$/i, "")}
        </button>
      ))}

      <div className="studio-viewer-zoom">
        <button type="button" onClick={() => zoom(0.8)} aria-label="Zoom in" title="Zoom in"><Plus size={17} /></button>
        <button type="button" onClick={() => zoom(1.25)} aria-label="Zoom out" title="Zoom out"><Minus size={17} /></button>
        <button type="button" onClick={resetView} aria-label="Reset view" title="Reset view"><Home size={16} /></button>
        <button type="button" onClick={() => onAutoRotate?.(!autoRotate)} aria-pressed={autoRotate} aria-label="Turn the view" title={autoRotate ? "Stop turning" : "Turn the view"}><RotateCw size={16} /></button>
      </div>

      {error && <p className="studio-viewer-error" role="alert">{error}</p>}

      <p className="studio-viewer-hint">
        Drag to rotate · Scroll to zoom · Right-drag to pan
        {selectedId === "all" && models.length > 1 ? " · Click a model to open it" : ""}
      </p>
    </div>
  );
}

export default ModelViewer;
