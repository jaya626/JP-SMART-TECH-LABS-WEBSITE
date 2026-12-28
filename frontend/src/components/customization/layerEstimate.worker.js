// Runs the layer estimate off the page so it never freezes.
// In:  { buffer: ArrayBuffer (STL), layerHeight, nozzle, helpers }
//      helpers: how many more workers may share the slow step (0 = none)
// Out: { type: "progress", value } … then { type: "done", result } or { type: "error", message }
import { cutModel, finishEstimate, modelPart, shapeLayers } from "./layerEstimate";
import { stlTriangles } from "./stlInfo";

const MIN_LAYERS_EACH = 20; // fewer than this isn't worth another worker

// Splits the layers over helper workers. Rejects if any of them can't run.
const shapeWithHelpers = (model, count, tell) => {
  const workers = [];
  const done = new Array(count).fill(0);
  const jobs = done.map((_, k) => new Promise((resolve, reject) => {
    const from = Math.round((model.n * k) / count);
    const to = Math.round((model.n * (k + 1)) / count);
    const worker = new Worker(new URL("./layerEstimate.helper.js", import.meta.url), { type: "module" });
    workers.push(worker);
    worker.onerror = () => reject(new Error("helper"));
    worker.onmessage = ({ data }) => {
      if (data.shapes) resolve(data.shapes);
      else if (data.error) reject(new Error(data.error));
      else {
        done[k] = data.progress;
        tell(done.reduce((sum, value) => sum + value, 0) / count);
      }
    };
    worker.postMessage({ part: modelPart(model, from, to), from, to });
  }));
  return Promise.all(jobs)
    .then((parts) => parts.flat())
    .finally(() => workers.forEach((worker) => worker.terminate()));
};

self.onmessage = async ({ data }) => {
  try {
    let last = 0;
    const tell = (from, to) => (part) => {
      const value = from + (to - from) * part;
      if (value - last < 0.01) return;
      last = value;
      self.postMessage({ type: "progress", value });
    };
    const model = cutModel(stlTriangles(data.buffer), data, tell(0, 0.05));
    if (!model) throw new Error("This model is empty.");

    const helpers = Math.min(data.helpers || 0, Math.floor(model.n / MIN_LAYERS_EACH));
    const alone = () => shapeLayers(model, 0, model.n, tell(0.05, 0.65));
    const shapes = helpers > 1
      ? await shapeWithHelpers(model, helpers, tell(0.05, 0.65)).catch(alone)
      : alone();

    const result = finishEstimate(model, shapes, undefined, tell(0.65, 1));
    if (!(Object.values(result.modelMm3)[0] > 0.5)) throw new Error("There is nothing thick enough to print at this size.");
    self.postMessage({ type: "done", result });
  } catch (error) {
    self.postMessage({ type: "error", message: error.message || "The model couldn't be measured." });
  }
};
