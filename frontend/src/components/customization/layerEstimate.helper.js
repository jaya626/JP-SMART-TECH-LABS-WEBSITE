// Works out the walls and skins of some layers, so that several processor
// cores can share one model. Started by layerEstimate.worker.js.
// In:  { part, from, to }
// Out: { progress } … then { shapes } or { error }
import { shapeLayers } from "./layerEstimate";

self.onmessage = ({ data: { part, from, to } }) => {
  try {
    self.postMessage({ shapes: shapeLayers(part, from, to, (progress) => self.postMessage({ progress })) });
  } catch (error) {
    self.postMessage({ error: error.message || "failed" });
  }
};
