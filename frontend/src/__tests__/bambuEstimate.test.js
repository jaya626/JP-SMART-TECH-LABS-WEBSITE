import { describe, expect, it } from "vitest";

import {
  cutModel,
  estimateLayers,
  figuresFromLayers,
  finishEstimate,
  modelPart,
  shapeLayers,
} from "../components/customization/layerEstimate";
import { readStl, stlTriangles } from "../components/customization/stlInfo";
import { PRINT_MATERIALS } from "../data/printMaterials";

// Corners of an axis-aligned box from (ox,oy,oz) to (ox+x, oy+y, oz+z),
// as triangles facing outwards (or inwards when inverted).
const box = (x, y, z, [ox, oy, oz] = [0, 0, 0], inverted = false) => {
  const p = (i) => [ox + (i & 1 ? x : 0), oy + (i & 2 ? y : 0), oz + (i & 4 ? z : 0)];
  const faces = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  return faces
    .flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]])
    .map((tri) => (inverted ? [tri[0], tri[2], tri[1]] : tri))
    .map((tri) => tri.map(p));
};

// Binary STL from triangles.
const stl = (triangles) => {
  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buffer);
  view.setUint32(80, triangles.length, true);
  triangles.forEach((tri, index) => {
    tri.forEach((corner, n) => {
      corner.forEach((value, axis) => view.setFloat32(84 + index * 50 + 12 + n * 12 + axis * 4, value, true));
    });
  });
  return buffer;
};

const layered = (triangles, settings = {}) =>
  estimateLayers(stlTriangles(stl(triangles)), { layerHeight: 0.2, nozzle: 0.4, ...settings });

const DENSITY = Object.fromEntries(PRINT_MATERIALS.map(({ name, density }) => [name, density]));
const figures = (result, infill = 20, material = "PLA") =>
  figuresFromLayers(result, { infill, material }, DENSITY[material]);

// The weights below were read from the JP Billing app's own engine
// (jp-smart-tech-billing.web.app, cost.js) for the same models and settings.
describe("weight matches the JP Billing app", () => {
  const cube = layered(box(20, 20, 20));
  const teeShape = [...box(10, 10, 20), ...box(40, 10, 5, [-15, 0, 20])];

  it.each([[10, 3.1016], [15, 3.4967], [20, 3.8743], [40, 5.3993], [60, 6.9243], [100, 9.7869]])(
    "20 mm cube, PLA, %i%% infill: %f g",
    (infill, grams) => {
      expect(figures(cube, infill).weightGrams).toBeCloseTo(grams, 3);
      expect(figures(cube, infill).supportGrams).toBe(0);
    },
  );

  it.each([[0.12, 3.4398, 0.8054], [0.16, 3.4384, 0.803], [0.2, 3.4045, 0.8017], [0.28, 3.484, 0.7823]])(
    "T shape at %f mm layers: %f g, of which supports %f g",
    (layerHeight, grams, support) => {
      const result = figures(layered(teeShape, { layerHeight }));
      expect(result.weightGrams).toBeCloseTo(grams, 3);
      expect(result.supportGrams).toBeCloseTo(support, 3);
    },
  );

  it("supports a 25 mm gap but bridges an 8 mm one", () => {
    const bridge = (gap) => layered([
      ...box(10, 10, 15), ...box(10, 10, 15, [10 + gap, 0, 0]), ...box(20 + gap, 10, 4, [0, 0, 15]),
    ]);
    expect(figures(bridge(8)).weightGrams).toBeCloseTo(2.4953, 3);
    expect(bridge(8).needsSupport).toBe(false);
    expect(figures(bridge(25)).weightGrams).toBeCloseTo(3.6649, 3);
    expect(figures(bridge(25)).supportGrams).toBeCloseTo(0.5254, 3);
  });

  it("weighs thin parts and inside-out files the same way", () => {
    expect(figures(layered(box(50, 50, 1.6))).weightGrams).toBeCloseTo(4.8753, 3);
    expect(figures(layered(box(0.7, 30, 20))).weightGrams).toBeCloseTo(0.5419, 3);
    expect(figures(layered(box(20, 20, 20, [0, 0, 0], true))).weightGrams).toBeCloseTo(3.8743, 3);
  });
});

describe("layer estimate", () => {
  const cube = layered(box(20, 20, 20));

  it("gives the same answer when the layers are shared between workers", () => {
    const triangles = stlTriangles(stl([...box(10, 10, 20), ...box(40, 10, 5, [-15, 0, 20])]));
    const model = cutModel(triangles);
    const cuts = [0, 21, 77, model.n];
    // What a worker receives and sends back is a copy.
    const parts = [0, 1, 2].map((k) =>
      structuredClone(shapeLayers(structuredClone(modelPart(model, cuts[k], cuts[k + 1])), cuts[k], cuts[k + 1])));
    expect(finishEstimate(model, parts.flat())).toEqual(estimateLayers(triangles));
  });

  it("applies the material's flow and density, and gives the filament length", () => {
    const pla = figures(cube);
    expect(figures(cube, 20, "PETG").weightGrams).toBeCloseTo((pla.weightGrams / 0.98 / 1.24) * 0.95 * 1.27, 3);
    expect(pla.filamentMetres).toBeCloseTo(pla.weightGrams / 1.24 / (Math.PI * 0.875 ** 2), 6);
    expect(pla.layers).toBe(100);
  });

  it("uses less plastic with the finer nozzle", () => {
    const fine = figures(layered(box(20, 20, 20), { layerHeight: 0.12, nozzle: 0.2 }));
    expect(fine.weightGrams).toBeLessThan(figures(layered(box(20, 20, 20), { layerHeight: 0.12 })).weightGrams);
  });

  it("prints resin solid", () => {
    expect(figures(cube, 20, "Resin").weightGrams).toBeCloseTo(8 * 1.15, 3);
  });

  it("turns down an empty model", () => {
    expect(estimateLayers(new Float32Array(0))).toBeNull();
    expect(readStl(new ArrayBuffer(10)).valid).toBe(false);
  });
});
