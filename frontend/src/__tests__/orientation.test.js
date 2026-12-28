import { describe, expect, it } from "vitest";

import { estimateLayers, figuresFromLayers } from "../components/customization/layerEstimate";
import { bestTurn, combineTurns, isTurned, NO_TURN, turnModel, TURNS, turnStl } from "../components/customization/orientation";
import { readStl, stlTriangles } from "../components/customization/stlInfo";

const box = (x, y, z, [ox, oy, oz] = [0, 0, 0]) => {
  const p = (i) => [ox + (i & 1 ? x : 0), oy + (i & 2 ? y : 0), oz + (i & 4 ? z : 0)];
  return [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]
    .flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]])
    .map((tri) => tri.map(p));
};
const stl = (triangles) => new TextEncoder().encode(
  `solid t\n${triangles.map((tri) => tri.map((p) => `vertex ${p.join(" ")}`).join("\n")).join("\n")}\nendsolid t`,
).buffer;
const size = (buffer) => {
  const { x, y, z } = readStl(buffer).info;
  return [x, y, z].map((value) => Math.round(value * 1000) / 1000);
};
const weigh = (buffer) => figuresFromLayers(estimateLayers(stlTriangles(buffer)), { infill: 20, material: "PLA" }, 1.24);

const brick = stl(box(10, 20, 30, [5, 5, 5]));
// A T standing on its foot: the wide top hangs over.
const tee = stl([...box(10, 10, 20), ...box(40, 10, 5, [-15, 0, 20])]);

describe("orientation", () => {
  it("turns the model by quarter turns and sets it on the bed", () => {
    expect(size(turnStl(brick, TURNS.forward))).toEqual([10, 30, 20]);
    expect(size(turnStl(brick, TURNS.sideways))).toEqual([30, 20, 10]);
    expect(size(turnStl(brick, TURNS.spin))).toEqual([20, 10, 30]);
    const z = stlTriangles(turnStl(brick, TURNS.forward)).filter((_, i) => i % 3 === 2);
    expect(Math.min(...z)).toBe(0);
    expect(readStl(turnStl(brick, TURNS.forward)).info.volume).toBeCloseTo(6, 4);
  });

  it("is back where it started after four turns", () => {
    for (const turn of Object.values(TURNS)) {
      let total = NO_TURN;
      for (let i = 0; i < 4; i += 1) total = combineTurns(turn, total);
      expect(total).toEqual(NO_TURN);
      expect(isTurned(total)).toBe(false);
    }
  });

  it("finds the position without supports", () => {
    expect(weigh(tee).supportGrams).toBeGreaterThan(0.5);
    const turned = turnStl(tee, bestTurn(tee));
    expect(weigh(turned).supportGrams).toBe(0);
    expect(weigh(turned).weightGrams).toBeLessThan(weigh(tee).weightGrams);
    // Nothing better from there.
    expect(bestTurn(turned)).toEqual(NO_TURN);
  });

  it("gives the uploaded file back on reset", () => {
    const upload = { file: { name: "t.stl" }, buffer: tee };
    const model = { name: "t.stl", upload };
    const turned = turnModel(model, TURNS.forward);
    expect(turned.file.name).toBe("t.stl");
    expect(turned.file.size).toBe(turned.buffer.byteLength);
    const reset = turnModel({ ...model, ...turned }, NO_TURN);
    expect(reset.file).toBe(upload.file);
    expect(reset.buffer).toBe(tee);
  });
});
