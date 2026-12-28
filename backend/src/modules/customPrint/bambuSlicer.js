const { spawn } = require("child_process");
const fs = require("fs/promises");
const fsSync = require("fs");
const os = require("os");
const path = require("path");

const env = require("../../config/env");
const { readText } = require("./zip");

// ==========================================
// BAMBU STUDIO SLICER
// Slices one STL with the Bambu Studio command line and returns Bambu's
// own filament weight and print time.
//
// The presets live in BAMBU_PROFILE_DIR (see slicer-profiles/README.md):
//   profiles.json maps each nozzle to a printer and process preset and
//   each material to a filament preset, all exported from Bambu Studio.
// The customer's layer height and infill are written into a copy of the
// process preset for each slice.
// ==========================================

class SlicerError extends Error {
    constructor(message, { status = 422, detail = "" } = {}) {
        super(message);
        this.status = status;
        this.detail = detail;
    }
}

let profileCache = null;

// profiles.json, read once and checked; null when slicing is not set up.
const loadProfiles = () => {
    if (profileCache !== null) return profileCache;

    profileCache = false;
    if (!env.BAMBU_STUDIO_PATH || !fsSync.existsSync(env.BAMBU_STUDIO_PATH)) return profileCache;

    const indexPath = path.join(env.BAMBU_PROFILE_DIR, "profiles.json");
    if (!fsSync.existsSync(indexPath)) {
        console.warn(`[SLICER] ${indexPath} not found: slicing is off`);
        return profileCache;
    }

    try {
        const index = JSON.parse(fsSync.readFileSync(indexPath, "utf8"));
        const resolve = (file) => path.resolve(env.BAMBU_PROFILE_DIR, file);
        const pick = (group) => Object.fromEntries(
            Object.entries(index[group] || {})
                .map(([key, file]) => [key, resolve(file)])
                .filter(([key, file]) => {
                    if (fsSync.existsSync(file)) return true;
                    console.warn(`[SLICER] ${group} preset for ${key} is missing: ${file}`);
                    return false;
                })
        );

        const profiles = { machine: pick("machine"), process: pick("process"), filament: pick("filament") };
        const nozzles = Object.keys(profiles.machine).filter((nozzle) => profiles.process[nozzle]);

        if (nozzles.length === 0 || Object.keys(profiles.filament).length === 0) {
            console.warn("[SLICER] profiles.json needs at least one nozzle (printer + process) and one filament");
            return profileCache;
        }

        profileCache = { ...profiles, nozzles, materials: Object.keys(profiles.filament) };
    } catch (error) {
        console.warn("[SLICER] profiles.json could not be read:", error.message);
    }

    return profileCache;
};

const isAvailable = () => Boolean(loadProfiles());

// What the customise page may ask for.
const capabilities = () => {
    const profiles = loadProfiles();
    return profiles
        ? { available: true, engine: "Bambu Studio", nozzles: profiles.nozzles, materials: profiles.materials }
        : { available: false, engine: "Bambu Studio", nozzles: [], materials: [] };
};

// Bambu presets store numbers as text ("0.2", "15%").
const writeProcessCopy = async (source, target, { layerHeight, infill }) => {
    const preset = JSON.parse(await fs.readFile(source, "utf8"));
    preset.layer_height = String(layerHeight);
    preset.sparse_infill_density = `${infill}%`;
    // Supports on, so the reported weight and time include them. The support
    // type and overhang angle stay as the preset sets them (Bambu's defaults:
    // normal(auto), 30°). Bambu only adds supports where the model needs them.
    preset.enable_support = "1";
    // A copy with the same name would clash with the stored preset.
    preset.name = `${preset.name || "process"} (web quote)`;
    await fs.writeFile(target, JSON.stringify(preset, null, 2));
};

const run = (args, cwd) => new Promise((resolve, reject) => {
    const wrapper = env.BAMBU_STUDIO_WRAPPER.split(/\s+/).filter(Boolean);
    const command = wrapper.length ? wrapper[0] : env.BAMBU_STUDIO_PATH;
    const commandArgs = wrapper.length ? [...wrapper.slice(1), env.BAMBU_STUDIO_PATH, ...args] : args;

    const child = spawn(command, commandArgs, { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    const keep = (chunk) => {
        output = (output + chunk.toString()).slice(-8000);
    };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);

    const timer = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new SlicerError("Slicing took too long. We'll price this file by hand.", { status: 504, detail: output }));
    }, env.SLICER_TIMEOUT_MS);

    child.on("error", (error) => {
        clearTimeout(timer);
        reject(new SlicerError("The slicer could not be started.", { status: 503, detail: error.message }));
    });

    child.on("close", (code) => {
        clearTimeout(timer);
        resolve({ code, output });
    });
});

// "1h 2m 3s" / "2d 3h" / "45m 10s" -> seconds
const parseDuration = (text) => {
    const units = { d: 86400, h: 3600, m: 60, s: 1 };
    let seconds = 0;
    for (const [, value, unit] of String(text).matchAll(/(\d+)\s*([dhms])/g)) seconds += Number(value) * units[unit];
    return seconds;
};

// Reads Bambu's figures from the sliced 3MF: slice_info.config first,
// the G-code header as a fallback.
const readResults = (archive) => {
    const info = readText(archive, (name) => /(^|\/)slice_info\.config$/i.test(name));
    if (info) {
        const meta = (key) => info.match(new RegExp(`<metadata\\s+key="${key}"\\s+value="([^"]*)"`, "i"))?.[1];
        const seconds = Number(meta("prediction"));
        let grams = Number(meta("weight"));
        let metres = 0;

        for (const [, tag] of info.matchAll(/<filament\b([^>]*)\/?>/gi)) {
            const used = (key) => Number(tag.match(new RegExp(`${key}="([\\d.]+)"`))?.[1] || 0);
            metres += used("used_m");
            if (!(grams > 0)) grams = (grams || 0) + used("used_g");
        }

        if (seconds > 0 && grams > 0) return { printSeconds: Math.round(seconds), weightGrams: grams, filamentMetres: metres };
    }

    const gcode = readText(archive, (name) => /\.gcode$/i.test(name));
    if (gcode) {
        const header = gcode.slice(0, 20000);
        const grams = Number(header.match(/total filament weight \[g\]\s*:\s*([\d.]+)/i)?.[1]);
        const timeText = header.match(/total estimated time:\s*([^;\n]+)/i)?.[1]
            || header.match(/estimated printing time[^=:]*[=:]\s*([^;\n]+)/i)?.[1];
        const metres = Number(header.match(/total filament length \[mm\]\s*:\s*([\d.]+)/i)?.[1] || 0) / 1000;
        const seconds = timeText ? parseDuration(timeText) : 0;

        if (seconds > 0 && grams > 0) return { printSeconds: seconds, weightGrams: grams, filamentMetres: metres };
    }

    return null;
};

const findFiles = async (dir, test, found = []) => {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await findFiles(full, test, found);
        else if (test(entry.name)) found.push(full);
    }
    return found;
};

const explainFailure = (resultJson, output) => {
    const text = `${resultJson?.error_string || ""} ${output}`.toLowerCase();
    if (/outside|exceed|out of (the )?bed|too (large|big)/.test(text)) {
        return "This model is bigger than our build plate. We'll check how to split it in the quote.";
    }
    if (/nothing to be sliced|empty|no object/.test(text)) {
        return "Bambu Studio found nothing to print in this file.";
    }
    if (/non-manifold|repair|invalid mesh/.test(text)) {
        return "Bambu Studio couldn't slice this mesh. We'll repair it and price it in the quote.";
    }
    return "Bambu Studio couldn't slice this file. We'll price it by hand in the quote.";
};

/**
 * Slices one STL.
 * settings: { material, nozzle, layerHeight, infill }
 * Returns { weightGrams, printSeconds, filamentMetres }.
 */
const slice = async (stlBuffer, settings) => {
    const profiles = loadProfiles();
    if (!profiles) throw new SlicerError("Bambu Studio slicing isn't set up on the server.", { status: 503 });

    const nozzle = String(settings.nozzle);
    const machine = profiles.machine[nozzle];
    const process = profiles.process[nozzle];
    const filament = profiles.filament[settings.material];

    if (!machine || !process) throw new SlicerError(`The ${nozzle} mm nozzle isn't set up for slicing.`, { status: 400 });
    if (!filament) throw new SlicerError(`${settings.material} isn't set up for slicing.`, { status: 400 });

    const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "jp-slice-"));

    try {
        const modelPath = path.join(workDir, "model.stl");
        const processPath = path.join(workDir, "process.json");
        const outDir = path.join(workDir, "out");
        await fs.mkdir(outDir);
        await fs.writeFile(modelPath, stlBuffer);
        await writeProcessCopy(process, processPath, settings);

        const { code, output } = await run([
            "--arrange", "1",
            "--load-settings", `${machine};${processPath}`,
            "--load-filaments", filament,
            "--slice", "0",
            "--outputdir", outDir,
            "--export-3mf", "result.3mf",
            modelPath
        ], workDir);

        let resultJson = null;
        const [resultFile] = await findFiles(workDir, (name) => name === "result.json");
        if (resultFile) {
            try {
                resultJson = JSON.parse(await fs.readFile(resultFile, "utf8"));
            } catch {
                resultJson = null;
            }
        }

        const archives = await findFiles(workDir, (name) => /\.3mf$/i.test(name));
        for (const archivePath of archives) {
            const results = readResults(await fs.readFile(archivePath));
            if (results) return results;
        }

        throw new SlicerError(explainFailure(resultJson, output), {
            detail: `exit ${code}; ${resultJson?.error_string || ""} ${output.slice(-1500)}`
        });
    } finally {
        await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
};

// For tests and after presets change.
const resetProfiles = () => {
    profileCache = null;
};

module.exports = { slice, isAvailable, capabilities, readResults, parseDuration, resetProfiles, SlicerError };
