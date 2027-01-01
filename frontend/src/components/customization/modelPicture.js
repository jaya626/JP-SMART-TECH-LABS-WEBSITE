// The picture of a custom print on its bill: every model on its own build
// plate, with the supports the slicer adds in orange. Drawn once, when the
// customer sends the request.
import * as THREE from "three";
import { STLLoader } from "three/addons/loaders/STLLoader.js";

const WIDTH = 1400;
const HEIGHT = 980;
const SUPPORT_COLOR = "#e8751a";
const FONT = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const columnsFor = (count) => (count < 2 ? 1 : count < 5 ? 2 : count < 10 ? 3 : 4);

// STL and slicer are z-up, three.js is y-up; both stand centred on the plate.
const modelGeometry = (buffer) => {
  const geometry = new STLLoader().parse(buffer);
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  geometry.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2);
  geometry.computeBoundingBox();
  return geometry;
};

const toPath = (numbers) => {
  const points = [];
  for (let i = 0; i < numbers.length; i += 2) points.push(new THREE.Vector2(numbers[i], numbers[i + 1]));
  return points;
};

const supportGeometries = (slabs) =>
  (slabs || []).map(({ z, height, islands }) => {
    const shapes = islands.map(([outline, ...holes]) => {
      const shape = new THREE.Shape(toPath(outline));
      shape.holes = holes.map((hole) => new THREE.Path(toPath(hole)));
      return shape;
    });
    const geometry = new THREE.ExtrudeGeometry(shapes, { depth: height, bevelEnabled: false });
    geometry.translate(0, 0, z);
    geometry.rotateX(-Math.PI / 2);
    return geometry;
  });

const corners = (box) => {
  const out = [];
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) out.push(new THREE.Vector3(x, y, z));
    }
  }
  return out;
};

// One model on its plate, filling the renderer's canvas.
const drawModel = (renderer, model, aspect) => {
  const scene = new THREE.Scene();
  const disposables = [];
  const add = (geometry, material, position) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (position) mesh.position.copy(position);
    scene.add(mesh);
    disposables.push(geometry, material);
    return mesh;
  };

  try {
    const geometry = modelGeometry(model.buffer);
    add(geometry, new THREE.MeshStandardMaterial({ color: "#d9dade", roughness: 0.6, side: THREE.DoubleSide }));

    const supportMaterial = new THREE.MeshStandardMaterial({ color: SUPPORT_COLOR, roughness: 0.7, side: THREE.DoubleSide });
    disposables.push(supportMaterial);
    supportGeometries(model.supports).forEach((support) => add(support, supportMaterial));

    const size = geometry.boundingBox.getSize(new THREE.Vector3());
    const reach = Math.max(size.x, size.z, size.y * 0.6) * 1.3;
    const thick = reach * 0.025;
    const plate = add(
      new THREE.BoxGeometry(reach, thick, reach),
      new THREE.MeshStandardMaterial({ color: "#3a475a", roughness: 0.9 }),
      new THREE.Vector3(0, -thick / 2 - reach * 0.001, 0),
    );
    const grid = new THREE.GridHelper(reach, 10, "#55647a", "#55647a");
    scene.add(grid);
    disposables.push(grid.geometry, grid.material);

    scene.add(new THREE.HemisphereLight("#ffffff", "#8a93a3", 1.9));
    const sun = new THREE.DirectionalLight("#ffffff", 2.3);
    sun.position.set(reach * 0.5, reach * 1.8, -reach * 0.35);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = reach * 0.004;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 6 });
    sun.shadow.camera.updateProjectionMatrix();
    const fill = new THREE.DirectionalLight("#ffffff", 0.9);
    fill.position.set(-reach, reach * 0.6, reach * 1.4);
    scene.add(sun, fill);
    disposables.push(sun);

    // Seen from above a corner of the plate, as close as everything fits.
    const camera = new THREE.OrthographicCamera();
    const middle = new THREE.Vector3(0, size.y / 2, 0);
    camera.position.copy(middle).add(new THREE.Vector3(1, 1, 1).normalize().multiplyScalar(reach * 10));
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    const view = new THREE.Box3().setFromPoints(
      [...corners(geometry.boundingBox), ...corners(new THREE.Box3().setFromObject(plate))]
        .map((point) => point.applyMatrix4(camera.matrixWorldInverse)),
    );
    const centre = view.getCenter(new THREE.Vector3());
    const extent = view.getSize(new THREE.Vector3());
    const halfHeight = Math.max(extent.y, extent.x / aspect) * 0.53;
    camera.top = centre.y + halfHeight;
    camera.bottom = centre.y - halfHeight;
    camera.left = centre.x - halfHeight * aspect;
    camera.right = centre.x + halfHeight * aspect;
    camera.near = 0.1;
    camera.far = reach * 30;
    camera.updateProjectionMatrix();

    renderer.render(scene, camera);
  } finally {
    disposables.forEach((item) => item.dispose());
  }
};

const fitText = (ctx, name, ending, width) => {
  if (ctx.measureText(name + ending).width <= width) return name + ending;
  let text = name;
  while (text.length > 1 && ctx.measureText(`${text}…${ending}`).width > width) text = text.slice(0, -1);
  return `${text.trimEnd()}…${ending}`;
};

/**
 * models: [{ name, buffer (STL), weightGrams, supports }]; supports is the
 *         layer estimate's supportShape, or null.
 * Returns a JPG File.
 */
export async function drawModelPicture(models) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  const glow = ctx.createRadialGradient(WIDTH / 2, HEIGHT * 0.45, 0, WIDTH / 2, HEIGHT * 0.45, WIDTH * 0.62);
  glow.addColorStop(0, "#ffffff");
  glow.addColorStop(1, "#d8dfea");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const columns = columnsFor(models.length);
  const rows = Math.ceil(models.length / columns);
  const top = 76;
  const margin = 24;
  const caption = 44;
  const cellW = (WIDTH - 2 * margin) / columns;
  const cellH = (HEIGHT - top - 12) / rows;
  const drawW = Math.floor(cellW - 20);
  const drawH = Math.floor(cellH - caption);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  try {
    renderer.setSize(drawW, drawH, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;

    ctx.fillStyle = "#1e293b";
    ctx.font = `600 ${columns > 2 ? 22 : 26}px ${FONT}`;
    ctx.textAlign = "center";
    models.forEach((model, index) => {
      const x = margin + (index % columns) * cellW;
      const y = top + Math.floor(index / columns) * cellH;
      drawModel(renderer, model, drawW / drawH);
      ctx.drawImage(renderer.domElement, x + 10, y, drawW, drawH);
      const weight = model.weightGrams ? `, ${Math.round(model.weightGrams) || "<1"} g` : "";
      ctx.fillText(fitText(ctx, model.name.replace(/\.stl$/i, ""), weight, drawW), x + cellW / 2, y + drawH + 30);
    });
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }

  if (models.some((model) => model.supports?.length)) {
    ctx.fillStyle = SUPPORT_COLOR;
    ctx.fillRect(32, 26, 28, 28);
    ctx.fillStyle = "#1e293b";
    ctx.font = `600 26px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText("Support, removed after printing", 72, 50);
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  return blob && new File([blob], "model-picture.jpg", { type: "image/jpeg" });
}
