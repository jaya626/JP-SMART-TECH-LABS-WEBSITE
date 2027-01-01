const zlib = require("zlib");
const express = require("express");
const request = require("supertest");

jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: {
        from: jest.fn(() => ({
            select: () => ({
                eq: () => ({
                    maybeSingle: async () => ({
                        data: { value: { wastagePercent: 5, machineRatePaisePerHour: 9000, show: { setupFee: false } } },
                        error: null
                    })
                })
            })
        }))
    },
    supabase: {}
}));

const pricing = require("../src/modules/customPrint/customPrint.pricing");
const { readText } = require("../src/modules/customPrint/zip");
const slicer = require("../src/modules/customPrint/bambuSlicer");
const { readParts } = require("../src/modules/services/serviceRequest.service");
const routes = require("../src/modules/customPrint/customPrint.routes");
const errorHandler = require("../src/middleware/errorHandler");

// Builds a zip in memory (deflated entries), like a 3MF.
const makeZip = (files) => {
    const locals = [];
    const centrals = [];
    let offset = 0;

    for (const [name, text] of Object.entries(files)) {
        const data = zlib.deflateRawSync(Buffer.from(text));
        const nameBuffer = Buffer.from(name);

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(8, 8);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(text.length, 22);
        local.writeUInt16LE(nameBuffer.length, 26);
        locals.push(local, nameBuffer, data);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(8, 10);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(text.length, 24);
        central.writeUInt16LE(nameBuffer.length, 28);
        central.writeUInt32LE(offset, 42);
        centrals.push(central, nameBuffer);

        offset += 30 + nameBuffer.length + data.length;
    }

    const directory = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(Object.keys(files).length, 8);
    end.writeUInt16LE(Object.keys(files).length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);

    return Buffer.concat([...locals, directory, end]);
};

describe("custom print pricing", () => {
    test("fills in defaults for anything not saved", () => {
        const value = pricing.normalize({ wastagePercent: 5, machineRatePaisePerHour: 9000, materials: [{ name: "PLA", ratePaisePerGram: 350, enabled: false }] });
        expect(value.machineRatePaisePerHour).toBe(9000);
        expect(value.materials.find((m) => m.name === "PLA")).toEqual({ name: "PLA", ratePaisePerGram: 350, enabled: false });
        expect(value.materials.find((m) => m.name === "PETG").ratePaisePerGram).toBe(500);
        expect(value.show.weight).toBe(true);
    });

    test("saves from before wastage and delivery stop charging machine time and the setup fee", () => {
        const value = pricing.normalize({
            machineRatePaisePerHour: 6000, setupFeePaise: 9900, minimumPricePaise: 5000,
            materials: [{ name: "PLA", ratePaisePerGram: 700, enabled: true }], show: { printTime: true }
        });
        expect(value).toMatchObject({ wastagePercent: 5, deliveryChargePaise: 6900, machineRatePaisePerHour: 0, setupFeePaise: 0, minimumPricePaise: 5000 });
        expect(value.materials[0].ratePaisePerGram).toBe(700);
        expect(value.show.printTime).toBe(false);

        // Fees the seller sets from now on are kept.
        const saved = pricing.sanitize({ ...value, setupFeePaise: 2500, wastagePercent: 0 });
        expect(pricing.normalize(saved)).toEqual(saved);
    });

    test("cleans a seller's save and sorts bulk steps", () => {
        const saved = pricing.sanitize({
            ...pricing.DEFAULTS,
            bulkTiers: [{ minQty: 50, percent: 10 }, { minQty: 10, percent: 5 }],
            show: { materialCost: false },
            note: "  Includes GST  "
        });
        expect(saved.bulkTiers.map((tier) => tier.minQty)).toEqual([10, 50]);
        expect(saved.show.materialCost).toBe(false);
        expect(saved.show.weight).toBe(true);
        expect(saved.note).toBe("Includes GST");
    });

    test("rejects bad values", () => {
        expect(() => pricing.sanitize({ ...pricing.DEFAULTS, setupFeePaise: -1 })).toThrow(/Setup fee/);
        expect(() => pricing.sanitize({ ...pricing.DEFAULTS, wastagePercent: 101 })).toThrow(/Wastage/);
        expect(() => pricing.sanitize({ ...pricing.DEFAULTS, deliveryChargePaise: -1 })).toThrow(/Delivery charge/);
        expect(() => pricing.sanitize({
            ...pricing.DEFAULTS,
            materials: pricing.DEFAULTS.materials.map((m) => ({ ...m, enabled: false }))
        })).toThrow(/at least one material/);
        expect(() => pricing.sanitize({ ...pricing.DEFAULTS, bulkTiers: [{ minQty: 10, percent: 5 }, { minQty: 10, percent: 8 }] }))
            .toThrow(/same quantity/);
    });

    test("keeps the seller's own charges", () => {
        expect(pricing.normalize({}).extraCharges).toEqual([]);
        const saved = pricing.sanitize({
            ...pricing.DEFAULTS,
            extraCharges: [
                { name: "  Electricity   charge ", per: "hour", amountPaise: 1000, other: "x" },
                { name: "GST", per: "percent", percent: 18, amountPaise: 5, show: false }
            ]
        });
        expect(saved.extraCharges).toEqual([
            { name: "Electricity charge", per: "hour", amountPaise: 1000, show: true },
            { name: "GST", per: "percent", percent: 18, show: false }
        ]);
        expect(pricing.normalize(saved).extraCharges).toEqual(saved.extraCharges);
    });

    test("rejects bad charges", () => {
        const save = (...extraCharges) => () => pricing.sanitize({ ...pricing.DEFAULTS, extraCharges });
        const good = { name: "Packing", per: "piece", amountPaise: 500 };
        expect(save({ ...good, name: " " })).toThrow(/enter a name/);
        expect(save({ ...good, per: "day" })).toThrow(/counted by/);
        expect(save({ ...good, amountPaise: 0 })).toThrow(/above 0/);
        expect(save({ ...good, amountPaise: -5 })).toThrow(/Packing/);
        expect(save({ name: "GST", per: "percent", percent: 101 })).toThrow(/at most 100/);
        expect(save(good, { ...good, name: "packing" })).toThrow(/same name/);
        expect(save(...Array.from({ length: 13 }, (_, i) => ({ ...good, name: `C${i}` })))).toThrow(/Up to 12/);
    });
});

describe("Bambu Studio results", () => {
    test("reads weight and time from slice_info.config", () => {
        const archive = makeZip({
            "3D/3dmodel.model": "<model/>",
            "Metadata/slice_info.config":
                '<config><plate><metadata key="index" value="1"/><metadata key="prediction" value="3725"/>' +
                '<metadata key="weight" value="12.48"/><filament id="1" type="PLA" used_m="4.12" used_g="12.48"/></plate></config>'
        });
        expect(readText(archive, (name) => name.endsWith(".model"))).toBe("<model/>");
        expect(slicer.readResults(archive)).toEqual({ printSeconds: 3725, weightGrams: 12.48, filamentMetres: 4.12 });
    });

    test("falls back to the G-code header", () => {
        const archive = makeZip({
            "Metadata/plate_1.gcode":
                "; HEADER_BLOCK_START\n; total estimated time: 1h 2m 5s\n; total filament weight [g] : 8.5\n" +
                "; total filament length [mm] : 2800\nG28\n"
        });
        expect(slicer.readResults(archive)).toEqual({ printSeconds: 3725, weightGrams: 8.5, filamentMetres: 2.8 });
    });

    test("durations", () => {
        expect(slicer.parseDuration("2d 3h 4m 5s")).toBe(2 * 86400 + 3 * 3600 + 4 * 60 + 5);
        expect(slicer.parseDuration("45m 10s")).toBe(2710);
    });
});

describe("quote request parts", () => {
    test("keeps known fields, one per uploaded file", () => {
        const parts = readParts(JSON.stringify([
            { material: "PETG", quantity: 3, infill: 20, layerHeight: 0.2, nozzle: 0.4, weightGrams: 10.5, printSeconds: 600, pricePaise: 12000, source: "bambu", extra: "x" },
            { material: "PLA", quantity: -5, source: "hack" },
            { material: "ABS" }
        ]), 2);

        expect(parts).toHaveLength(2);
        expect(parts[0]).toMatchObject({ material: "PETG", quantity: 3, weightGrams: 10.5, source: "bambu" });
        expect(parts[0].extra).toBeUndefined();
        expect(parts[1]).toMatchObject({ material: "PLA", quantity: 1, source: "estimate" });
    });

    test("ignores broken JSON", () => {
        expect(readParts("{not json", 2)).toEqual([]);
    });
});

describe("custom print routes", () => {
    const app = express();
    app.use(express.json());
    app.use("/cp", routes);
    app.use(errorHandler);

    test("public pricing comes from store settings with defaults filled in", async () => {
        const response = await request(app).get("/cp/pricing");
        expect(response.status).toBe(200);
        expect(response.body.data.machineRatePaisePerHour).toBe(9000);
        expect(response.body.data.show.setupFee).toBe(false);
        expect(response.body.data.materials).toHaveLength(6);
    });

    test("slicer reports off when Bambu Studio isn't configured", async () => {
        const response = await request(app).get("/cp/slicer");
        expect(response.body.data.available).toBe(false);
    });

    test("slicing is refused while the slicer is off", async () => {
        const response = await request(app)
            .post("/cp/slice")
            .field("material", "PLA")
            .field("layerHeight", "0.2")
            .field("infill", "15")
            .attach("file", Buffer.from("solid x\nfacet normal 0 0 0\nendsolid"), "part.stl");
        expect(response.status).toBe(503);
    });

    test("unknown slice jobs are reported as expired", async () => {
        const response = await request(app).get("/cp/slice/00000000-0000-0000-0000-000000000000");
        expect(response.status).toBe(404);
    });
});
