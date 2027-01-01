import { describe, expect, it } from "vitest";

import { requestSource } from "../utils/requestSource";

describe("where a request came from", () => {
  it.each([
    ["bulk", { service: "bulk-order", material: "PLA" }],
    ["customise", { service: "3d-model-printing", material: "PLA", layerHeight: 0.2 }],
    ["customise", { service: "other", material: null, files: [{ name: "a.stl", material: "PETG" }, { name: "b.stl" }] }],
    ["quotation", { service: "3d-model-printing", material: null, files: [{ name: "a.jpg" }, { name: "b.stl" }] }],
    ["quotation", undefined],
  ])("%s", (source, requirements) => expect(requestSource(requirements)).toBe(source));
});
