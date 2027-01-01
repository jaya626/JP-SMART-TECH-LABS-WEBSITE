import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, CheckCircle2, CircleHelp, CopyCheck, Files, LoaderCircle, Plus, Upload, X } from "lucide-react";

import QuoteRequestForm from "../quote/QuoteRequestForm";
import { PRINT_MATERIALS } from "../../data/printMaterials";
import { getApiErrorMessage } from "../../services/api";
import {
  DEFAULT_PRICING,
  formatDuration,
  formatRupees,
  getCustomPrintPricing,
  getSliceJob,
  getSlicerStatus,
  priceFile,
  priceOrder,
  printSecondsFor,
  startSlice,
} from "../../services/customPrintService";
import { figuresFromLayers } from "./layerEstimate";
import { bestTurn, combineTurns, isTurned, NO_TURN, turnModel, TURNS } from "./orientation";
import { readStl } from "./stlInfo";
import { isOversize, PRINT_AREA_MM } from "./printArea";
import { isTotalTooLarge, TOTAL_UPLOAD_MESSAGE } from "../../utils/uploadLimits";
import { hasDecided, CONSENT_EVENT } from "../../lib/consent";
import { hasSeenGuide, markGuideSeen } from "../../lib/studioGuide";
import StudioGuide from "./StudioGuide";
import { colorHex, DEFAULT_SETTINGS, fixSettings, PrintOptionsPanel } from "./PrintSettings";

import "./Customization.css";

// three.js downloads only once a model is added.
const ModelViewer = lazy(() => import("./ModelViewer"));

const MAX_FILES = 10;
const MAX_BYTES = 20 * 1024 * 1024;
const SLICE_DELAY_MS = 700;
const POLL_MS = 1500;
const SETTING_KEYS = ["material", "color", "nozzle", "layer", "infill", "quantity"];

// What the guide says: on a first visit, and when a second file is added.
const FILES_GUIDE = [
  { target: "files", title: "Every file has its own options", text: "Pick a file here to choose its own material, colour and quantity. The line under each name shows what is chosen for it." },
  { target: "scope", title: "One file, or all together", text: "“One file” changes only the file you picked. “All files” changes every file at once." },
];
const guideSteps = (files) => [
  files
    ? { target: "stage", title: "Check your model in 3D", text: "Drag to turn it, scroll or pinch to zoom. Drop more files here at any time." }
    : { target: "stage", title: "Add your 3D files", text: "Drop one or more STL files here, or press to choose them. You see them in 3D at once." },
  ...(files > 1 ? FILES_GUIDE : []),
  { target: "options", title: "Choose how it is printed", text: "Material, colour, strength (infill) and quantity. Not sure? Keep what is chosen already; it suits most prints." },
  { target: "price", title: "See the price and ask for a quote", text: "The price changes as you choose. Press the orange button to send it to us. We reply with the exact price, and nothing is charged before you approve it." },
];
const GUIDE_WAIT_MS = 4000;

const DENSITY = Object.fromEntries(PRINT_MATERIALS.map((material) => [material.name, material.density]));

const formatSize = (bytes) =>
  bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }, { once: true });
  });

// Weight (supports included) and, on its own line, how much is supports.
const weightText = (figures) => (figures ? `${figures.weightGrams.toFixed(1)} g` : "—");
// Two decimals, so the price breakdown adds up.
const exactGrams = (value) => `${Number(value.toFixed(2))} g`;
const supportText = (figures) => {
  if (!figures) return "—";
  if (figures.source === "bambu") return "Included";
  return figures.supportGrams >= 0.05 ? `${figures.supportGrams.toFixed(1)} g` : "None";
};

// The layer estimate depends only on the layer height, nozzle and orientation: it
// holds every infill, and material is applied afterwards, so changing them is instant.
const estimateKey = ({ settings, turn }) => `${settings.layer}|${settings.nozzle}|${turn.join()}`;

// Weight and time for one model: Bambu Studio's when sliced, otherwise the
// layer estimate once it is ready (null while it is being worked out).
const figuresFor = (model, estimate) => {
  if (model.slice.status === "done" && model.slice.figures) {
    return { ...model.slice.figures, source: "bambu" };
  }
  if (estimate?.status !== "done" || estimate.key !== estimateKey(model)) return null;
  const { infill, material } = model.settings;
  const figures = figuresFromLayers(estimate.result, { infill, material }, DENSITY[material] || 1.24);
  return figures
    ? { ...figures, printSeconds: printSecondsFor(figures.weightGrams, model.settings.layer), source: "estimate" }
    : null;
};

/* ---------------------------------------------------------------
   Layer estimate in a Web Worker, one per file. A new layer height,
   nozzle or orientation stops the old job and starts again.
--------------------------------------------------------------- */
function useLayerEstimates(models) {
  const [estimates, setEstimates] = useState({});
  const workers = useRef(new Map());

  useEffect(() => {
    const live = new Set(models.map((model) => model.id));
    for (const [id, job] of workers.current) {
      if (!live.has(id)) {
        job.worker.terminate();
        workers.current.delete(id);
      }
    }
    setEstimates((current) => {
      const kept = Object.fromEntries(Object.entries(current).filter(([id]) => live.has(id)));
      return Object.keys(kept).length === Object.keys(current).length ? current : kept;
    });

    const waiting = models.filter((model) => workers.current.get(model.id)?.key !== estimateKey(model));
    // The files measured at the same time share the processor's cores, less one for the page.
    const helpers = Math.min(4, Math.floor(((navigator.hardwareConcurrency || 2) - 1) / Math.max(1, waiting.length)));
    for (const model of waiting) {
      const key = estimateKey(model);
      const job = workers.current.get(model.id);
      job?.worker.terminate();

      const worker = new Worker(new URL("./layerEstimate.worker.js", import.meta.url), { type: "module" });
      workers.current.set(model.id, { key, worker });
      const update = (patch) =>
        setEstimates((current) => ({ ...current, [model.id]: { ...current[model.id], key, ...patch } }));
      update({ status: "running", progress: 0, result: null, error: "" });

      worker.onmessage = ({ data }) => {
        if (workers.current.get(model.id)?.worker !== worker) return;
        if (data.type === "progress") update({ progress: data.value });
        else {
          update(data.type === "done"
            ? { status: "done", progress: 1, result: data.result }
            : { status: "failed", error: data.message });
          worker.terminate();
        }
      };
      worker.onerror = () => {
        if (workers.current.get(model.id)?.worker !== worker) return;
        update({ status: "failed", error: "The model couldn't be measured." });
        worker.terminate();
      };
      // A copy, so the page keeps its own buffer for the 3D view.
      const buffer = model.buffer.slice(0);
      worker.postMessage(
        { buffer, layerHeight: model.settings.layer, nozzle: model.settings.nozzle, helpers },
        [buffer],
      );
    }
  }, [models]);

  useEffect(() => {
    const running = workers.current;
    return () => {
      for (const job of running.values()) job.worker.terminate();
      running.clear();
    };
  }, []);

  return estimates;
}

/* ---------------------------------------------------------------
   Bambu Studio slicing: one job per file whenever its material,
   nozzle, layer height, infill or orientation changes (colour and quantity
   don't change the slice).
--------------------------------------------------------------- */
function useSlicing(models, setModels, slicer) {
  const tasks = useRef(new Map());

  const patchSlice = useCallback(
    (id, patch) =>
      setModels((current) =>
        current.map((model) => (model.id === id ? { ...model, slice: { ...model.slice, ...patch } } : model)),
      ),
    [setModels],
  );

  useEffect(() => {
    const live = new Set(models.map((model) => model.id));
    for (const [id, task] of tasks.current) {
      if (!live.has(id)) {
        task.cancel();
        tasks.current.delete(id);
      }
    }
    if (!slicer) return;

    for (const model of models) {
      const s = model.settings;
      const canSlice =
        slicer.available &&
        s.material !== "Resin" &&
        slicer.materials.includes(s.material) &&
        slicer.nozzles.includes(String(s.nozzle));
      const key = canSlice ? [s.material, s.nozzle, s.layer, s.infill, model.turn.join()].join("|") : "off";

      const existing = tasks.current.get(model.id);
      if (existing?.key === key) continue;
      existing?.cancel();

      if (!canSlice) {
        tasks.current.set(model.id, { key, cancel: () => {} });
        patchSlice(model.id, { status: "off", figures: null, error: "" });
        continue;
      }

      const controller = new AbortController();
      let timer = 0;
      tasks.current.set(model.id, {
        key,
        cancel: () => {
          clearTimeout(timer);
          controller.abort();
        },
      });
      patchSlice(model.id, { status: "queued", figures: null, error: "", position: 0 });

      const settings = { material: s.material, nozzle: s.nozzle, layerHeight: s.layer, infill: s.infill };
      timer = setTimeout(async () => {
        try {
          let job = await startSlice(model.file, settings, controller.signal);
          while (job.status === "queued" || job.status === "running") {
            patchSlice(model.id, { status: job.status, position: job.position });
            await wait(POLL_MS, controller.signal);
            job = await getSliceJob(job.id, controller.signal);
          }
          if (job.status === "done") patchSlice(model.id, { status: "done", figures: job.result });
          else patchSlice(model.id, { status: "failed", error: job.error || "Bambu Studio couldn't slice this file." });
        } catch (error) {
          if (controller.signal.aborted) return;
          patchSlice(model.id, {
            status: "failed",
            error: getApiErrorMessage(error, "Slicing isn't available right now."),
          });
        }
      }, SLICE_DELAY_MS);
    }
  }, [models, slicer, patchSlice]);

  useEffect(() => {
    const running = tasks.current;
    return () => {
      for (const task of running.values()) task.cancel();
      running.clear();
    };
  }, []);
}

function SliceStatus({ model, estimate }) {
  const { status, position, error } = model.slice;
  if (status === "done") {
    return <span className="studio-status done"><CheckCircle2 size={13} /> Bambu Studio</span>;
  }
  if (status === "queued" || status === "running") {
    return (
      <span className="studio-status busy">
        <LoaderCircle size={13} className="studio-spin" />
        {status === "queued" && position > 1 ? `In queue (${position})` : "Slicing"}
      </span>
    );
  }
  if (estimate?.status === "running" || (estimate && estimate.key !== estimateKey(model))) {
    return (
      <span className="studio-status busy">
        <LoaderCircle size={13} className="studio-spin" />
        Measuring {Math.round((estimate.progress || 0) * 100)}%
      </span>
    );
  }
  if (estimate?.status === "failed") {
    return <span className="studio-status warn" title={estimate.error}>Couldn't measure</span>;
  }
  if (status === "failed") {
    return <span className="studio-status warn" title={error}>Estimate</span>;
  }
  return <span className="studio-status">Estimate</span>;
}

// headingLevel 1 when the section is the whole page (/customize), 2 on the
// home page. fitScreen makes it fill the window below the header.
// The bulk order page starts at 20 pieces and sends the files with its own form:
// renderQuote({ files, getPicture, defaults, close }).
function CustomizationSection({
  headingLevel = 2,
  fitScreen = false,
  heading = "Price your print",
  quoteLabel = "Request a quote",
  startQuantity = DEFAULT_SETTINGS.quantity,
  maxQuantity = 1000,
  renderQuote = null,
  showGuide = false,
}) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const inputRef = useRef(null);
  const nextId = useRef(1);
  const lastFile = useRef(null); // the file last set up on its own

  const [models, setModels] = useState([]);
  const [selectedId, setSelectedId] = useState("all");
  const [pricing, setPricing] = useState(DEFAULT_PRICING);
  const [slicer, setSlicer] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [notice, setNotice] = useState("");
  const [showPrice, setShowPrice] = useState(false);
  const [showQuote, setShowQuote] = useState(false);
  const [guide, setGuide] = useState(""); // "start", "files" or closed

  // A first visit starts with the guide, once the cookie question is answered
  // (or has been left alone for a while).
  useEffect(() => {
    if (!showGuide || hasSeenGuide("start")) return undefined;
    const start = () => setGuide((open) => open || "start");
    const timer = setTimeout(start, hasDecided() ? 600 : GUIDE_WAIT_MS);
    window.addEventListener(CONSENT_EVENT, start, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener(CONSENT_EVENT, start);
    };
  }, [showGuide]);

  // The first time there are several files, show that each has its own options.
  const severalFiles = models.length > 1;
  useEffect(() => {
    if (severalFiles && !hasSeenGuide("files")) setGuide((open) => open || "files");
  }, [severalFiles]);

  const closeGuide = () => {
    markGuideSeen("start");
    if (severalFiles) markGuideSeen("files");
    setGuide("");
  };

  useEffect(() => {
    if (selectedId !== "all") lastFile.current = selectedId;
  }, [selectedId]);

  // Seller pricing and slicer status (the page still works without them).
  useEffect(() => {
    let active = true;
    getCustomPrintPricing()
      .then((value) => active && setPricing(value))
      .catch(() => {});
    getSlicerStatus()
      .then((value) => active && setSlicer(value))
      .catch(() => active && setSlicer({ available: false, materials: [], nozzles: [] }));
    return () => {
      active = false;
    };
  }, []);

  useSlicing(models, setModels, slicer);
  const estimates = useLayerEstimates(models);

  const materials = useMemo(() => pricing.materials.filter((material) => material.enabled), [pricing]);
  const defaultMaterial = materials.some((m) => m.name === DEFAULT_SETTINGS.material)
    ? DEFAULT_SETTINGS.material
    : materials[0]?.name || DEFAULT_SETTINGS.material;

  // A material the seller switched off falls back to the first one on.
  useEffect(() => {
    if (!materials.length) return;
    setModels((current) => {
      let changed = false;
      const next = current.map((model) => {
        if (materials.some((m) => m.name === model.settings.material)) return model;
        changed = true;
        return { ...model, settings: { ...model.settings, material: materials[0].name } };
      });
      return changed ? next : current;
    });
  }, [materials]);

  const selected = models.find((model) => model.id === selectedId) || null;
  const editing = selected ? [selected] : models;

  // ---------- files ----------
  const addFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    setUploadError("");
    const room = MAX_FILES - models.length;
    if (room <= 0) {
      setUploadError(`You can add up to ${MAX_FILES} files.`);
      return;
    }

    const problems = [];
    const added = [];
    setReading(true);

    for (const file of files.slice(0, room)) {
      if (!/\.stl$/i.test(file.name)) {
        problems.push(`${file.name}: only STL files are supported.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        problems.push(`${file.name}: files must be 20 MB or smaller.`);
        continue;
      }
      if (isTotalTooLarge([...models, ...added, file])) {
        problems.push(`${file.name}: not added. ${TOTAL_UPLOAD_MESSAGE}`);
        continue;
      }
      try {
        const buffer = await file.arrayBuffer();
        const result = readStl(buffer);
        if (!result.valid) {
          problems.push(`${file.name}: ${result.message}`);
          continue;
        }
        added.push({
          id: `m${nextId.current++}`,
          upload: { file, buffer }, // as it came
          file,
          buffer,
          turn: NO_TURN,
          name: file.name,
          size: file.size,
          format: result.format,
          info: result.info,
          settings: { ...DEFAULT_SETTINGS, material: defaultMaterial, quantity: startQuantity },
          slice: { status: "idle", figures: null, error: "", position: 0 },
        });
      } catch {
        problems.push(`${file.name}: the file couldn't be read.`);
      }
    }

    if (files.length > room) problems.push(`Only ${MAX_FILES} files can be added; the rest were skipped.`);
    setReading(false);
    setUploadError(problems.join(" "));

    if (added.length) {
      setModels((current) => [...current, ...added]);
      setSelectedId(models.length === 0 && added.length === 1 ? added[0].id : "all");
    }
  };

  const removeModel = (id) => {
    setModels((current) => current.filter((model) => model.id !== id));
    if (selectedId === id) setSelectedId("all");
  };

  // ---------- options ----------
  const mixedKeys = SETTING_KEYS.filter(
    (key) => editing.length > 1 && editing.some((model) => model.settings[key] !== editing[0].settings[key]),
  );
  const shownSettings = editing[0]?.settings || { ...DEFAULT_SETTINGS, material: defaultMaterial, quantity: startQuantity };

  const changeSetting = (key, value) => {
    const ids = new Set(editing.map((model) => model.id));
    setModels((current) =>
      current.map((model) =>
        ids.has(model.id) ? { ...model, settings: fixSettings({ ...model.settings, [key]: value }) } : model,
      ),
    );
  };

  // Orientation belongs to each file, so "Apply to all files" leaves it alone.
  const turnFiles = (action) => {
    const changes = new Map();
    for (const model of editing) {
      const turn = action === "reset"
        ? NO_TURN
        : combineTurns(action === "best" ? bestTurn(model.buffer) : TURNS[action], model.turn);
      if (turn.join() !== model.turn.join()) changes.set(model.id, turnModel(model, turn));
    }
    if (action === "best") {
      setNotice(changes.size ? "Turned to the position that should need the least support." : "Already in the best position.");
      window.setTimeout(() => setNotice(""), 3000);
    }
    if (changes.size) {
      setModels((current) => current.map((model) => ({ ...model, ...changes.get(model.id) })));
    }
  };

  const applyToAll = () => {
    if (!selected) return;
    setModels((current) => current.map((model) => ({ ...model, settings: { ...selected.settings } })));
    setNotice(`${selected.name}'s options are copied to all ${models.length} files.`);
    window.setTimeout(() => setNotice(""), 3000);
  };

  // ---------- price ----------
  const lines = models.map((model) => {
    const figures = figuresFor(model, estimates[model.id]);
    // Too big for the printer in one piece: priced by hand, not here.
    const oversize = isOversize(model.info);
    return { model, figures, oversize, price: oversize ? null : priceFile(figures, model.settings, pricing) };
  });
  const oversizeCount = lines.filter((line) => line.oversize).length;
  const order = priceOrder(lines.map((line) => line.price), pricing);
  const allWeight = lines.reduce((sum, { figures, model }) => sum + (figures?.weightGrams || 0) * model.settings.quantity, 0);
  const allSeconds = lines.reduce((sum, { figures, model }) => sum + (figures?.printSeconds || 0) * model.settings.quantity, 0);
  const slicing = models.some((model) =>
    ["queued", "running"].includes(model.slice.status) ||
    (model.slice.status !== "done" && !figuresFor(model, estimates[model.id]) && estimates[model.id]?.status !== "failed"));
  const allBambu = models.length > 0 && models.every((model) => model.slice.status === "done");
  const selectedLine = selected ? lines.find((line) => line.model.id === selected.id) : null;

  const viewerModels = useMemo(
    () => models.map((model) => ({ id: model.id, name: model.name, buffer: model.buffer, turnKey: model.turn.join(), color: colorHex(model.settings.color) })),
    [models],
  );

  const quoteParts = models.map((model, index) => ({
    material: model.settings.material,
    color: model.settings.color,
    quantity: model.settings.quantity,
    infill: model.settings.infill,
    layerHeight: model.settings.layer,
    nozzle: model.settings.nozzle,
    weightGrams: lines[index].figures ? Number(lines[index].figures.weightGrams.toFixed(2)) : null,
    // Bambu Studio gives no separate support weight.
    supportGrams: lines[index].figures?.supportGrams != null ? Number(lines[index].figures.supportGrams.toFixed(2)) : null,
    printSeconds: lines[index].figures ? lines[index].figures.printSeconds : null,
    pricePaise: lines[index].price ? Math.round(lines[index].price.total) : null,
    source: lines[index].figures?.source || "estimate",
  }));

  // The bill's picture of the models, drawn as the request is sent.
  const drawPicture = async () => {
    const { drawModelPicture } = await import("./modelPicture");
    return drawModelPicture(models.map((model, index) => {
      const estimate = estimates[model.id];
      const measured = estimate?.status === "done" && estimate.key === estimateKey(model);
      return {
        name: model.name,
        buffer: model.buffer,
        weightGrams: lines[index].figures?.weightGrams,
        supports: measured && model.settings.material !== "Resin" ? estimate.result.supportShape : null,
      };
    }));
  };

  const quoteDescription = models.length
    ? `Please print ${models.length === 1 ? "my model" : `my ${models.length} models`}:\n` +
      models
        .map(
          (model) =>
            `- ${model.name}: ${model.settings.material}, ${model.settings.color}, ` +
            `${model.settings.layer.toFixed(2)} mm layers, ${model.settings.infill}% infill, ` +
            `${model.settings.nozzle} mm nozzle, quantity ${model.settings.quantity}` +
            (isTurned(model.turn) ? ", orientation changed (the attached file is already turned)" : "") +
            (isOversize(model.info) ? `, larger than ${PRINT_AREA_MM} mm so it needs splitting` : ""),
        )
        .join("\n")
    : "";

  const quoteFiles = models.map((model) => model.file);
  const quoteDefaults = {
    title:
      models.length === 1
        ? `3D print: ${models[0].name.replace(/\.stl$/i, "")}`
        : `3D print: ${models.length} models`,
    description: quoteDescription.slice(0, 2000),
    service: "3d-model-printing",
    material: models.length === 1 ? models[0].settings.material : undefined,
    color: models.length === 1 ? models[0].settings.color : undefined,
    infill: models.length === 1 ? models[0].settings.infill : undefined,
    layerHeight: models.length === 1 ? models[0].settings.layer : undefined,
    quantity: Math.min(maxQuantity, models.reduce((sum, model) => sum + model.settings.quantity, 0)),
    estimatePaise: oversizeCount > 0 ? undefined : Math.round(order.total || 0),
    parts: JSON.stringify(quoteParts),
  };

  const show = pricing.show || DEFAULT_PRICING.show;

  return (
    <section className={`studio${fitScreen ? " studio--fit" : ""}`} id="customization">
      <header className="studio-head">
        <div>
          <Heading>{heading}</Heading>
          <p>
            Add STL files, check them in 3D and choose how each is printed.
            {slicer?.available ? " Weight and time from Bambu Studio." : ""}
          </p>
        </div>
        <button type="button" className="studio-ghost" onClick={() => setGuide("start")}>
          <CircleHelp size={15} /> How to use
        </button>
      </header>

      <h2 className="sr-only">Files, 3D view and print options</h2>

      <div
        className={`studio-frame${models.length ? " has-files" : ""}${dragging ? " is-dragging" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          addFiles(event.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".stl,model/stl"
          multiple
          hidden
          aria-label="Upload STL files"
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = "";
          }}
        />

        {/* ============ FILES ============ */}
        {models.length > 0 && (
          <section className="studio-files" aria-labelledby="studio-files-title" data-guide="files">
            <div className="studio-files-head">
              <h3 id="studio-files-title">Your files <span className="studio-count">{models.length}</span></h3>
              {models.length > 1 && <p>Each file has its own options. Pick one to set it up.</p>}
            </div>
            <ul>
              {models.length > 1 && (
                <li className={`studio-file studio-file--all${selected ? "" : " active"}`}>
                  <button type="button" className="studio-file-open" aria-pressed={!selected} onClick={() => setSelectedId("all")}>
                    <Files size={17} aria-hidden="true" />
                    <span className="studio-file-words">
                      <strong>All files</strong>
                      <small>Set {models.length} files at once</small>
                    </span>
                  </button>
                </li>
              )}
              {lines.map(({ model, oversize, price }) => {
                const { settings } = model;
                const active = selectedId === model.id || models.length === 1;
                return (
                  <li key={model.id} className={`studio-file${active ? " active" : ""}`}>
                    <button
                      type="button"
                      className="studio-file-open"
                      aria-pressed={active}
                      onClick={() => setSelectedId(model.id)}
                      title={`${model.name} · ${formatSize(model.size)}`}
                    >
                      <span className="studio-dot" style={{ background: colorHex(settings.color) }} />
                      <span className="studio-file-words">
                        <strong>{model.name.replace(/\.stl$/i, "")}</strong>
                        <small>{settings.material} · {settings.layer.toFixed(2)} mm · {settings.infill}% · × {settings.quantity}</small>
                      </span>
                      <span className="studio-file-price">
                        {oversize ? "Ask" : price ? formatRupees(price.total) : <LoaderCircle size={13} className="studio-spin" aria-label="Working out the price" />}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="studio-file-remove"
                      onClick={() => removeModel(model.id)}
                      aria-label={`Remove ${model.name}`}
                      title="Remove"
                    >
                      <X size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="studio-add"
              onClick={() => inputRef.current?.click()}
              disabled={reading || models.length >= MAX_FILES}
            >
              <Plus size={16} /> {models.length >= MAX_FILES ? `${MAX_FILES} files added` : "Add files"}
            </button>
          </section>
        )}

        {/* ============ 3D VIEW ============ */}
        <section className="studio-view" aria-label="3D view" data-guide="stage">
          <div className="studio-stage">
            {models.length > 0 ? (
              <Suspense
                fallback={
                  <div className="studio-empty">
                    <LoaderCircle className="studio-spin" />
                    <p>Loading 3D view…</p>
                  </div>
                }
              >
                <ModelViewer
                  models={viewerModels}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  autoRotate={autoRotate}
                  onAutoRotate={setAutoRotate}
                />
              </Suspense>
            ) : (
              <button type="button" className="studio-drop" onClick={() => inputRef.current?.click()} disabled={reading}>
                <span className="studio-drop-icon"><Upload size={28} /></span>
                <strong>{reading ? "Reading files…" : "Drop your STL files here"}</strong>
                <span>Up to {MAX_FILES} files, 20 MB each</span>
                <span className="studio-drop-action">Choose files</span>
                <span className="studio-drop-steps">
                  <span><b>1</b> Add files</span>
                  <span><b>2</b> Choose options</span>
                  <span><b>3</b> See the price</span>
                </span>
              </button>
            )}
            {dragging && models.length > 0 && (
              <div className="studio-drop-over">
                <Upload size={28} /> Drop to add files
              </div>
            )}
          </div>

          {uploadError && <p className="studio-error" role="alert">{uploadError}</p>}
          {(selected ? selectedLine?.oversize : oversizeCount > 0) && (
            <p className="studio-error studio-error--soft" role="status">
              {selected || models.length === 1
                ? "We need to split this model"
                : `We need to split ${oversizeCount} of your models`}
              {`: our printer fits up to ${PRINT_AREA_MM} × ${PRINT_AREA_MM} × ${PRINT_AREA_MM} mm. Request a quote and we'll reply with the price.`}
            </p>
          )}
          {selected?.slice.status === "failed" && (
            <p className="studio-error studio-error--soft">{selected.slice.error}</p>
          )}

          {/* Details of the selected file, or a summary of all files */}
          {models.length > 0 && (
            <dl className="studio-details">
              {selected && selectedLine ? (
                <>
                  <div><dt>Size</dt><dd>{selected.info.x.toFixed(1)} × {selected.info.y.toFixed(1)} × {selected.info.z.toFixed(1)} mm</dd></div>
                  <div><dt>Volume</dt><dd>{selected.info.volume.toFixed(2)} cm³</dd></div>
                  <div><dt title="Supports included">Weight</dt><dd>{weightText(selectedLine.figures)}</dd></div>
                  <div><dt>Supports</dt><dd>{supportText(selectedLine.figures)}</dd></div>
                  <div><dt>Print time</dt><dd>{selectedLine.figures ? formatDuration(selectedLine.figures.printSeconds) : "—"}</dd></div>
                  <div><dt>Source</dt><dd><SliceStatus model={selected} estimate={estimates[selected.id]} /></dd></div>
                </>
              ) : (
                <>
                  <div><dt>Files</dt><dd>{models.length}</dd></div>
                  <div><dt>Parts</dt><dd>{models.reduce((sum, model) => sum + model.settings.quantity, 0)}</dd></div>
                  <div><dt>Weight</dt><dd>{slicing ? "Measuring…" : `${allWeight.toFixed(1)} g`}</dd></div>
                  <div><dt>Print time</dt><dd>{slicing ? "Measuring…" : formatDuration(allSeconds)}</dd></div>
                  <div><dt>Source</dt><dd>{allBambu ? <span className="studio-status done"><CheckCircle2 size={13} /> Bambu Studio</span> : slicing ? <span className="studio-status busy"><LoaderCircle size={13} className="studio-spin" /> Working</span> : <span className="studio-status">Estimate</span>}</dd></div>
                </>
              )}
            </dl>
          )}
        </section>

        {/* ============ PRINT OPTIONS ============ */}
        <section className="studio-side" aria-labelledby="studio-options-title" data-guide="options">
          <div className="studio-side-head">
            <h3 id="studio-options-title">Print options</h3>
            {models.length === 0 && <p>Add a file to choose its options.</p>}
            {models.length === 1 && <p className="studio-target">For <strong title={models[0].name}>{models[0].name}</strong></p>}
            {models.length > 1 && (
              <>
                <div className="studio-scope" role="group" aria-label="What the options change" data-guide="scope">
                  <button type="button" aria-pressed={Boolean(selected)} onClick={() => !selected && setSelectedId(lastFile.current && models.some((model) => model.id === lastFile.current) ? lastFile.current : models[0].id)}>
                    One file
                  </button>
                  <button type="button" aria-pressed={!selected} onClick={() => setSelectedId("all")}>
                    All {models.length} files
                  </button>
                </div>
                {selected ? (
                  <div className="studio-target">
                    <p>Changing only <strong title={selected.name}>{selected.name}</strong></p>
                    <button type="button" className="studio-link" onClick={applyToAll}><CopyCheck size={14} /> Copy to all files</button>
                  </div>
                ) : (
                  <p>Changes go to all {models.length} files. Pick a file to make it different.</p>
                )}
              </>
            )}
          </div>

          <div className="studio-side-body">
            {notice && <p className="studio-notice" role="status">{notice}</p>}
            <PrintOptionsPanel
              values={shownSettings}
              mixedKeys={mixedKeys}
              materials={materials}
              onChange={changeSetting}
              turned={editing.some((model) => isTurned(model.turn))}
              onTurn={turnFiles}
              maxQuantity={maxQuantity}
              disabled={models.length === 0}
            />
          </div>

          <footer className="studio-side-foot" data-guide="price">
            <div className="studio-total">
              <span>
                {models.length === 0
                  ? "Estimated total"
                  : oversizeCount > 0
                    ? "Total"
                  : slicing
                    ? models.some((model) => ["queued", "running"].includes(model.slice.status))
                      ? "Slicing in Bambu Studio…"
                      : "Measuring your model…"
                    : allBambu
                      ? "Total from Bambu Studio"
                      : "Estimated total"}
              </span>
              <strong>{!models.length ? "₹ —" : oversizeCount > 0 ? "On request" : order.count < models.length ? "₹ …" : formatRupees(order.total)}</strong>
            </div>
            <div className="studio-actions">
              <button type="button" className="studio-secondary" disabled={!models.length} onClick={() => setShowPrice(true)}>
                Price breakdown
              </button>
              <button type="button" className="studio-primary" disabled={!models.length} onClick={() => setShowQuote(true)}>
                {quoteLabel}
              </button>
            </div>
          </footer>
        </section>
      </div>

      {guide && <StudioGuide key={guide} steps={guide === "files" ? FILES_GUIDE : guideSteps(models.length)} onClose={closeGuide} />}

      {/* ============ PRICE BREAKDOWN ============ */}
      {showPrice && (
        <div
          className="studio-modal-backdrop"
          onMouseDown={(event) => event.target === event.currentTarget && setShowPrice(false)}
        >
          <div className="studio-modal" role="dialog" aria-modal="true" aria-labelledby="studio-price-title">
            <div className="studio-modal-head">
              <h3 id="studio-price-title">Price breakdown</h3>
              <button type="button" className="studio-round" onClick={() => setShowPrice(false)} aria-label="Close">
                <X size={17} />
              </button>
            </div>

            <div className="studio-price-files">
              {lines.map(({ model, figures, oversize, price }) => {
                const each = model.settings.quantity > 1 ? " (each)" : "";
                return (
                <div className="studio-price-file" key={model.id}>
                  <div className="studio-price-file-head">
                    <span className="studio-dot" style={{ background: colorHex(model.settings.color) }} />
                    <strong title={model.name}>{model.name}</strong>
                    <SliceStatus model={model} estimate={estimates[model.id]} />
                  </div>
                  <p className="studio-price-spec">
                    {model.settings.material} · {model.settings.layer.toFixed(2)} mm · {model.settings.infill}% infill ·
                    {" "}× {model.settings.quantity}
                  </p>
                  {oversize && (
                    <p className="studio-price-spec">
                      We need to split this model. The price comes with your quote.
                    </p>
                  )}
                  {price && (
                    <dl>
                      {show.weight && <div><dt title="Supports included">Weight{each}</dt><dd>{exactGrams(price.weightGrams)}</dd></div>}
                      {show.supports && <div><dt>Supports, in this weight</dt><dd>{supportText(figures)}</dd></div>}
                      {show.wastage && price.wastageGrams > 0 && (
                        <div><dt>Wastage ({pricing.wastagePercent}% of the weight)</dt><dd>{exactGrams(price.wastageGrams)}</dd></div>
                      )}
                      {show.printTime && <div><dt>Print time{each}</dt><dd>{formatDuration(figures.printSeconds)}</dd></div>}
                      {show.materialCost && (
                        <div>
                          <dt>Product ({exactGrams(price.billedGrams)} × ₹{price.ratePaisePerGram / 100} × {price.quantity})</dt>
                          <dd>{formatRupees(price.materialCost)}</dd>
                        </div>
                      )}
                      {show.machineCost && price.machineCost > 0 && <div><dt>Machine time</dt><dd>{formatRupees(price.machineCost)}</dd></div>}
                      {price.charges.filter((charge) => charge.show).map((charge) => (
                        <div key={charge.name}><dt>{charge.name}</dt><dd>{formatRupees(charge.amount)}</dd></div>
                      ))}
                      {price.minimumTopUp > 0 && (
                        <div><dt>Added to reach the minimum price</dt><dd>{formatRupees(price.minimumTopUp)}</dd></div>
                      )}
                      {show.bulkDiscount && price.bulkDiscount > 0 && (
                        <div className="studio-discount"><dt>Bulk discount ({price.bulkPercent}%)</dt><dd>− {formatRupees(price.bulkDiscount)}</dd></div>
                      )}
                      {lines.length > 1 && (
                        <div className="studio-line-total"><dt>File total</dt><dd>{formatRupees(price.total)}</dd></div>
                      )}
                    </dl>
                  )}
                </div>
                );
              })}
            </div>

            <dl className="studio-price-summary">
              {show.deliveryCharge && order.deliveryCharge > 0 && (
                <div><dt>Delivery charge</dt><dd>{formatRupees(order.deliveryCharge)}</dd></div>
              )}
              {show.setupFee && order.setupFee > 0 && (
                <div><dt>Setup fee (once per order)</dt><dd>{formatRupees(order.setupFee)}</dd></div>
              )}
              {order.charges.filter((charge) => charge.show).map((charge) => (
                <div key={charge.name}>
                  <dt>{charge.name} {charge.percent ? `(${charge.percent}%)` : "(once per order)"}</dt>
                  <dd>{formatRupees(charge.amount)}</dd>
                </div>
              ))}
              <div className="studio-grand-total">
                <dt>Grand total</dt>
                <dd>{oversizeCount > 0 ? "On request" : formatRupees(order.total)}</dd>
              </div>
            </dl>

            {pricing.note && <p className="studio-price-note">{pricing.note}</p>}
            {!allBambu && (
              <p className="studio-price-note">
                {slicing
                  ? "Some files are still being sliced in Bambu Studio; their prices update when it finishes."
                  : "Files marked Estimate weren't sliced in Bambu Studio. We slice every file before confirming your quote."}
              </p>
            )}

            <div className="studio-modal-actions">
              <button type="button" className="studio-secondary" onClick={() => setShowPrice(false)}>Keep editing</button>
              <button
                type="button"
                className="studio-primary"
                onClick={() => {
                  setShowPrice(false);
                  setShowQuote(true);
                }}
              >
                {quoteLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ QUOTE REQUEST ============ */}
      {showQuote && (
        <div
          className="studio-modal-backdrop"
          onMouseDown={(event) => event.target === event.currentTarget && setShowQuote(false)}
        >
          <div className="studio-modal studio-modal--quote" role="dialog" aria-modal="true" aria-labelledby="studio-quote-title">
            <div className="studio-modal-head">
              <h3 id="studio-quote-title">{quoteLabel}</h3>
              <button type="button" className="studio-round" onClick={() => setShowQuote(false)} aria-label="Close">
                <X size={17} />
              </button>
            </div>
            <p className="studio-modal-lead">
              <Box size={15} /> {models.length} {models.length === 1 ? "file" : "files"} with their options are sent
              with your request. We'll reply with the exact price.
            </p>

            {renderQuote ? (
              renderQuote({ files: quoteFiles, getPicture: drawPicture, defaults: quoteDefaults, close: () => setShowQuote(false) })
            ) : (
              <QuoteRequestForm
                attachedFiles={quoteFiles}
                getPicture={drawPicture}
                defaults={quoteDefaults}
                onCancel={() => setShowQuote(false)}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default CustomizationSection;
