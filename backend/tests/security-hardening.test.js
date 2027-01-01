// Visitor addresses, slicer uploads, cache freshness and bad image IDs.

jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: { auth: { getUser: jest.fn() }, from: jest.fn() },
    createSupabaseAuthClient: jest.fn(),
    createSupabaseUserClient: jest.fn(() => ({}))
}));

const express = require("express");
const request = require("supertest");
const rateLimit = require("express-rate-limit");

const { supabaseAdmin } = require("../src/database/supabase");
const clientIp = require("../src/middleware/clientIp");
const { publicCache, clearPublicCache } = require("../src/middleware/publicCache");
const app = require("../src/app");

afterEach(() => {
    delete process.env.RENDER;
});

describe("visitor address", () => {
    const makeApp = () => {
        const server = express();
        server.set("trust proxy", 1);
        server.use(clientIp);
        server.use(rateLimit({ windowMs: 60000, limit: 1 }));
        server.get("/", (req, res) => res.json({ ip: req.ip }));
        return server;
    };
    const visit = (server, address, proxy = "172.70.1.1") =>
        request(server).get("/").set("CF-Connecting-IP", address).set("X-Forwarded-For", proxy);

    test("two visitors behind the same proxy have separate limits", async () => {
        process.env.RENDER = "true";
        const server = makeApp();
        expect((await visit(server, "203.0.113.1")).body.ip).toBe("203.0.113.1");
        expect((await visit(server, "203.0.113.2")).status).toBe(200);
        expect((await visit(server, "203.0.113.1")).status).toBe(429);
    });

    test("one visitor cannot get a new limit through another proxy", async () => {
        process.env.RENDER = "true";
        const server = makeApp();
        await visit(server, "203.0.113.1", "172.70.1.1");
        expect((await visit(server, "203.0.113.1", "172.70.9.9")).status).toBe(429);
    });

    test("the header is ignored outside Render, where it can be forged", async () => {
        const res = await visit(makeApp(), "203.0.113.1", "198.51.100.7");
        expect(res.body.ip).toBe("198.51.100.7");
    });

    test("a header that is not an address is ignored", async () => {
        process.env.RENDER = "true";
        expect((await visit(makeApp(), "nonsense")).body.ip).toBe("172.70.1.1");
    });
});

describe("slicer uploads", () => {
    test("are refused before the file is read when slicing is off", async () => {
        const res = await request(app)
            .post("/api/v1/custom-print/slice")
            .attach("file", Buffer.from("not an stl"), "model.stl");
        // Reading it first would have answered 400, not a valid STL.
        expect(res.status).toBe(503);
    });

    test("the queue limits the memory held by waiting files", () => {
        jest.isolateModules(() => {
            jest.doMock("../src/modules/customPrint/bambuSlicer", () => ({
                slice: () => new Promise(() => {}),
                SlicerError: class extends Error {}
            }));
            const { startJob } = require("../src/modules/customPrint/sliceQueue");
            const settings = { material: "PLA", nozzle: "0.4", layerHeight: 0.2, infill: 20 };
            const file = (n) => Buffer.alloc(20 * 1024 * 1024, n);
            // One runs, five wait (100 MB).
            for (let n = 0; n < 6; n += 1) startJob(file(n), settings);
            expect(() => startJob(file(6), settings)).toThrow(/busy/);
        });
    });
});

describe("catalogue cache", () => {
    test("an answer loaded before a change is not kept", async () => {
        let finish;
        let price = 100;
        const server = express();
        server.use(publicCache({ ttlMs: 60000 }));
        server.get("/race", async (req, res) => {
            const loaded = price;
            if (loaded === 100) await new Promise((resolve) => { finish = resolve; });
            res.json({ price: loaded });
        });

        const early = request(server).get("/race").then((res) => res);
        while (!finish) await new Promise((resolve) => setTimeout(resolve, 5));
        price = 200;
        clearPublicCache();
        finish();
        await early;

        expect((await request(server).get("/race")).body.price).toBe(200);
    });
});

describe("bad input", () => {
    test("a malformed product image ID is a 400, not a server error", async () => {
        supabaseAdmin.auth.getUser.mockResolvedValue({ data: { user: { id: "u1", email: "s@x.in" } }, error: null });
        const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { role: "seller", is_active: true }, error: null }) };
        supabaseAdmin.from.mockReturnValue(query);
        const res = await request(app)
            .delete("/api/v1/products/21dde015-e244-49c7-91a2-90aebedb995b/images/abc")
            .set("Authorization", "Bearer token");
        expect(res.status).toBe(400);
    });

    test("a badly encoded address is a 400, not a server error", async () => {
        const res = await request(app).get("/api/v1/products/%E0%A4%A");
        expect(res.status).toBe(400);
    });
});

describe("request limits", () => {
    test("catalogue answers from memory do not use up the visitor's allowance", async () => {
        clearPublicCache();
        const query = { select: () => query, eq: () => query, order: () => query, then: (ok) => Promise.resolve({ data: [], error: null }).then(ok) };
        supabaseAdmin.from.mockReturnValue(query);
        const left = async () => Number((await request(app).get("/api/v1/does-not-exist")).headers["ratelimit-remaining"]);

        expect((await request(app).get("/api/v1/categories")).headers["x-cache"]).toBe("MISS");
        const before = await left();
        for (let i = 0; i < 5; i += 1) {
            expect((await request(app).get("/api/v1/categories")).headers["x-cache"]).toBe("HIT");
        }
        expect(await left()).toBe(before - 1);
    });
});
