import { useEffect, useRef, useState } from "react";

import * as THREE from "three";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PRINT_AREA_MM } from "./printArea";

// Build plate drawn under the models (mm), the size of a common Bambu plate.
const PLATE_MM = PRINT_AREA_MM;
const GAP_MM = 12;

/**
 * 3D simulation of the uploaded models.
 *
 * models:     [{ id, name, buffer, color }]  colour is a hex string; a new
 *             buffer for the same id (the model was turned) redraws it
 * selectedId: "all" shows every model laid out on the plate; an id shows
 *             that model on its own
 * onSelect:   called with a model id when a model is clicked in "all"
 * autoRotate: turn the view slowly
 */
function ModelViewer({ models, selectedId = "all", onSelect, autoRotate = false }) {
  const mountRef = useRef(null);
  const stateRef = useRef(null);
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
    scene.background = new THREE.Color("#16181c");

    const camera = new THREE.PerspectiveCamera(40, 1, 1, 10000);
    camera.position.set(220, 200, 260);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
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
    controls.maxDistance = PLATE_MM * 4;
    controls.screenSpacePanning = true;

    scene.add(new THREE.HemisphereLight("#ffffff", "#30343c", 1.6));
    const key = new THREE.DirectionalLight("#ffffff", 2.4);
    key.position.set(150, 260, 180);
    const rim = new THREE.DirectionalLight("#ffb38a", 0.9);
    rim.position.set(-200, 120, -160);
    scene.add(key, rim);

    // Textured-PEI-like plate with a fine grid.
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(PLATE_MM, 2, PLATE_MM),
      new THREE.MeshStandardMaterial({ color: "#2a2d33", roughness: 0.85, metalness: 0.1 }),
    );
    plate.position.y = -1;
    const grid = new THREE.GridHelper(PLATE_MM, 16, "#4a4f58", "#353941");
    grid.position.y = 0.05;
    scene.add(plate, grid);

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

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      keepOnPlate();
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resize = new ResizeObserver(() => {
      if (!mount.clientWidth || !mount.clientHeight) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    });
    resize.observe(mount);

    stateRef.current = { scene, camera, renderer, controls, group, panBounds, meshes: new Map(), home: null };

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
      plate.geometry.dispose();
      plate.material.dispose();
      grid.dispose();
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

    // Lay the models out in rows on the plate (or in the middle when alone).
    if (visible.length > 1) {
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
    // Zoom and pan limits follow the size of what is shown. The far limit
    // always leaves room to see the whole model, however large it is.
    state.controls.minDistance = Math.max(5, radius * 0.6);
    state.controls.maxDistance = Math.max(distance * 1.5, Math.min(distance * 3, PLATE_MM * 3));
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

      <div className="studio-viewer-zoom">
        <button type="button" onClick={() => zoom(0.8)} aria-label="Zoom in" title="Zoom in">+</button>
        <button type="button" onClick={() => zoom(1.25)} aria-label="Zoom out" title="Zoom out">−</button>
        <button type="button" onClick={resetView} aria-label="Reset view" title="Reset view">⌂</button>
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
