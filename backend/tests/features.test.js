// Custom print requests, product reviews, customer cancellation, seller
// refunds, the public catalogue cache, order emails and proxy trust.

const express = require("express");
const request = require("supertest");

jest.mock("../src/services/email.service", () => ({
    isEmailConfigured: jest.fn(() => true),
    sendNotificationEmail: jest.fn(() => Promise.resolve({ id: "e" })),
    sendVerificationEmail: jest.fn(),
    sendPasswordResetEmail: jest.fn(),
    sendWelcomeEmail: jest.fn()
}));

const mockProfile = jest.fn();
const mockRemove = jest.fn();

jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: {
        from: jest.fn(() => ({
            select: jest.fn(() => ({ eq: jest.fn(() => ({ maybeSingle: mockProfile })) }))
        })),
        storage: { from: jest.fn(() => ({ remove: mockRemove })) }
    },
    createSupabaseAuthClient: jest.fn(),
    createSupabaseUserClient: jest.fn()
}));

const emailService = require("../src/services/email.service");
const validateRequest = require("../src/middleware/validateRequest");
const rpcError = require("../src/utils/rpcError");
const requests = require("../src/modules/services/serviceRequest.service");
const { createServiceRequestValidator } = require("../src/modules/services/serviceRequest.validators");
const { cancelOrder } = require("../src/modules/account/account.service");
const { publicCache, clearCacheOnWrite } = require("../src/middleware/publicCache");
const orderEmails = require("../src/services/orderEmails");

const flush = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockProfile.mockResolvedValue({ data: { full_name: "Asha Kumar", email: "asha@example.com" } });
    mockRemove.mockResolvedValue({ error: null });
});

afterEach(() => console.error.mockRestore());

// A chainable fake of the user's Supabase client.
const fakeUserClient = ({ insertResult, uploadError = null, rpcResult } = {}) => {
    const upload = jest.fn().mockResolvedValue({ error: uploadError });
    const insert = jest.fn(() => ({
        select: jest.fn(() => ({ single: jest.fn().mockResolvedValue(insertResult) }))
    }));

    return {
        upload,
        insert,
        storage: { from: jest.fn(() => ({ upload })) },
        from: jest.fn(() => ({ insert })),
        rpc: jest.fn().mockResolvedValue(rpcResult)
    };
};

// ==========================================
// rpcError
// ==========================================

describe("rpcError", () => {
    test("passes database rule messages to the user", () => {
        expect(rpcError({ code: "P0001", message: "Order not found." }, "x")).toMatchObject({
            statusCode: 400,
            message: "Order not found."
        });
    });

    test("names the migration when a function is missing", () => {
        const error = rpcError({ code: "PGRST202" }, "Unable to cancel", "035");
        expect(error.statusCode).toBe(503);
        expect(error.message).toContain("migration 035");
    });

    test("hides other database errors", () => {
        expect(rpcError({ code: "XX000", message: "secret detail" }, "Unable to save")).toMatchObject({
            statusCode: 500,
            message: "Unable to save"
        });
    });
});

// ==========================================
// CUSTOM PRINT REQUESTS
// ==========================================

describe("service requests", () => {
    test("request numbers look like CR-YYMMDD-XXXXX", () => {
        expect(requests.newRequestNumber(new Date("2026-12-12T10:00:00Z"))).toMatch(/^CR-261212-[0-9A-Z]{5}$/);
        // 1:30 AM on 1 January in India is still 31 December in UTC.
        expect(requests.newRequestNumber(new Date("2026-12-31T20:00:00Z"))).toMatch(/^CR-270101-/);
    });

    test("file names are made safe for storage", () => {
        expect(requests.safeFileName("../../My Part (v2).STL")).toBe("My-Part-v2.stl");
        expect(requests.safeFileName("???.obj")).toBe("file.obj");
    });

    test("uploads the file into the customer's folder and saves the request", async () => {
        const row = { id: "r1", request_number: "CR-1", title: "Drone frame" };
        const client = fakeUserClient({ insertResult: { data: row, error: null } });

        const result = await requests.createServiceRequest(
            client,
            { id: "user-1", email: "asha@example.com", name: "Asha" },
            { title: "Drone frame", description: "Frame for a 5 inch drone", material: "PETG", quantity: 2, budgetRupees: 1500 },
            { originalname: "frame.stl", buffer: Buffer.from("solid"), size: 5, mimetype: "model/stl" }
        );

        expect(result).toBe(row);
        expect(client.upload.mock.calls[0][0]).toMatch(/^user-1\/[0-9a-f-]{36}\/frame\.stl$/);

        const saved = client.insert.mock.calls[0][0];
        expect(saved.user_id).toBe("user-1");
        expect(saved.attachment_path).toBe(client.upload.mock.calls[0][0]);
        expect(saved.estimated_budget_paise).toBe(150000);
        expect(saved.requirements).toMatchObject({ material: "PETG", quantity: 2, fileName: "frame.stl", fileSize: 5 });

        await flush();
        expect(emailService.sendNotificationEmail).toHaveBeenCalledWith(
            expect.objectContaining({ to: "asha@example.com", subject: expect.stringContaining("CR-1") })
        );
    });

    test("removes the uploaded file when the request can't be saved", async () => {
        const client = fakeUserClient({ insertResult: { data: null, error: { code: "23505", message: "dup" } } });

        await expect(
            requests.createServiceRequest(
                client,
                { id: "user-1" },
                { title: "Part", description: "A part I need printed" },
                { originalname: "a.stl", buffer: Buffer.from("x"), size: 1 }
            )
        ).rejects.toMatchObject({ statusCode: 500 });

        expect(mockRemove).toHaveBeenCalledWith([expect.stringMatching(/^user-1\//)]);
    });

    describe("input rules", () => {
        const app = express();
        app.use(express.json());
        app.post("/r", createServiceRequestValidator, validateRequest, (req, res) => res.json(req.body));

        test("accepts a complete request and converts numbers", async () => {
            const response = await request(app).post("/r").send({
                title: "Drone frame",
                description: "Frame for a 5 inch drone",
                quantity: "3",
                infill: "20",
                layerHeight: "0.2",
                budgetRupees: "999.5"
            });

            expect(response.status).toBe(200);
            expect(response.body).toMatchObject({ quantity: 3, infill: 20, layerHeight: 0.2, budgetRupees: 999.5 });
        });

        test.each([
            [{ title: "ab", description: "long enough text" }, "title"],
            [{ title: "Part", description: "short" }, "description"],
            [{ title: "Part", description: "long enough text", quantity: "0" }, "quantity"],
            [{ title: "Part", description: "long enough text", infill: "150" }, "infill"],
            [{ title: "Part", description: "long enough text", requiredDate: "2001-01-01" }, "requiredDate"]
        ])("rejects %j", async (body, field) => {
            const response = await request(app).post("/r").send(body);
            expect(response.status).toBe(400);
            expect(response.body.errors.map((error) => error.field)).toContain(field);
        });
    });
});

// ==========================================
// CUSTOMER CANCELS AN ORDER
// ==========================================

describe("cancelOrder", () => {
    test("cancels through the database function and emails the customer", async () => {
        const client = fakeUserClient({
            rpcResult: { data: { id: "o1", order_number: "JP-1", status: "cancelled" }, error: null }
        });

        const result = await cancelOrder(client, "user-1", "o1", "Ordered by mistake");

        expect(client.rpc).toHaveBeenCalledWith("customer_cancel_order", {
            p_order_id: "o1",
            p_reason: "Ordered by mistake"
        });
        expect(result.status).toBe("cancelled");

        await flush();
        expect(emailService.sendNotificationEmail).toHaveBeenCalledWith(
            expect.objectContaining({ subject: "Order JP-1 cancelled" })
        );
    });

    test("shows the database's reason when it can't be cancelled", async () => {
        const client = fakeUserClient({
            rpcResult: { data: null, error: { code: "P0001", message: "This order can no longer be cancelled because it is already shipped." } }
        });

        await expect(cancelOrder(client, "user-1", "o1")).rejects.toMatchObject({
            statusCode: 400,
            message: expect.stringContaining("already shipped")
        });
    });
});

// ==========================================
// SELLER REFUNDS
// ==========================================

describe("refundOrder", () => {
    const mockRefund = jest.fn();
    let sales;

    beforeAll(() => {
        jest.doMock("../src/modules/checkout/checkout.service", () => ({
            isRazorpayConfigured: () => true,
            razorpay: () => ({ payments: { refund: mockRefund } })
        }));
        sales = require("../src/modules/seller/seller.sales.service");
    });

    // Seller client: orders and payments reads, plus the refund function.
    const sellerClient = ({ payment, rpc }) => {
        const chain = (result) => {
            const query = {
                select: () => query, eq: () => query, in: () => query, order: () => query,
                limit: () => Promise.resolve(result),
                maybeSingle: () => Promise.resolve(result)
            };
            return query;
        };

        return {
            from: (table) =>
                table === "orders"
                    ? chain({ data: { id: "o1", order_number: "JP-1", user_id: "user-1" }, error: null })
                    : chain({ data: payment ? [payment] : [], error: null }),
            rpc
        };
    };

    const PAYMENT = {
        id: "p1",
        razorpay_payment_id: "pay_1",
        amount_paise: 50000,
        payment_status: "captured",
        refunds: [{ amount_paise: 10000, refund_status: "processed" }]
    };

    test("refunds the remaining amount and records it", async () => {
        mockRefund.mockResolvedValue({ id: "rfnd_1", status: "processed" });
        const rpc = jest.fn()
            .mockResolvedValueOnce({ data: null, error: { code: "P0001", message: "Refund amount..." } })
            .mockResolvedValueOnce({ data: { payment_status: "refunded", refunded_paise: 50000 }, error: null });

        const result = await sales.refundOrder(sellerClient({ payment: PAYMENT, rpc }), "o1", { reason: "Damaged" });

        expect(mockRefund).toHaveBeenCalledWith("pay_1", expect.objectContaining({ amount: 40000 }));
        expect(rpc).toHaveBeenLastCalledWith("seller_record_refund", expect.objectContaining({
            p_amount_paise: 40000,
            p_razorpay_refund_id: "rfnd_1",
            p_refund_status: "processed"
        }));
        expect(result.razorpay_refund_id).toBe("rfnd_1");
    });

    test("never refunds more than is left", async () => {
        const rpc = jest.fn();

        await expect(
            sales.refundOrder(sellerClient({ payment: PAYMENT, rpc }), "o1", { amountPaise: 45000 })
        ).rejects.toMatchObject({ statusCode: 400 });

        expect(mockRefund).not.toHaveBeenCalled();
    });

    test("does not call Razorpay before migration 035 is applied", async () => {
        const rpc = jest.fn().mockResolvedValue({ data: null, error: { code: "PGRST202" } });

        await expect(
            sales.refundOrder(sellerClient({ payment: PAYMENT, rpc }), "o1", {})
        ).rejects.toMatchObject({ statusCode: 503 });

        expect(mockRefund).not.toHaveBeenCalled();
    });

    test("refuses orders without an online payment", async () => {
        await expect(
            sales.refundOrder(sellerClient({ payment: null, rpc: jest.fn() }), "o1", {})
        ).rejects.toMatchObject({ statusCode: 400 });
    });
});

// ==========================================
// PUBLIC CATALOGUE CACHE
// ==========================================

describe("publicCache", () => {
    const makeApp = () => {
        let calls = 0;
        const app = express();
        app.use(clearCacheOnWrite);
        app.use(publicCache({ ttlMs: 60000 }));
        app.get("/items", (req, res) => res.json({ calls: ++calls }));
        app.post("/items", (req, res) => res.status(201).json({ ok: true }));
        return app;
    };

    test("serves repeat anonymous reads from memory", async () => {
        const app = makeApp();
        await request(app).get("/items?page=1");
        const second = await request(app).get("/items?page=1");

        expect(second.body.calls).toBe(1);
        expect(second.headers["x-cache"]).toBe("HIT");
    });

    test("signed-in visitors share the public answer, but browsers must not keep it", async () => {
        const app = makeApp();
        await request(app).get("/items?x=2");
        const second = await request(app).get("/items?x=2").set("Authorization", "Bearer t");

        expect(second.body.calls).toBe(1);
        expect(second.headers["cache-control"]).toBe("no-store");
    });

    test("a successful write clears the cache", async () => {
        const app = makeApp();
        await request(app).get("/items?y=3");
        await request(app).post("/items");
        const after = await request(app).get("/items?y=3");

        expect(after.body.calls).toBe(2);
    });
});

// ==========================================
// ORDER EMAILS
// ==========================================

describe("order emails", () => {
    test("formats rupees from paise", () => {
        expect(orderEmails.rupees(123456)).toBe("Rs. 1,234.56");
    });

    test("shipped email includes the courier and tracking number", async () => {
        await orderEmails.notifyOrderStatus("user-1", { order_number: "JP-9" }, "shipped", {
            shipment: { courierProvider: "other", courierName: "Delhivery", trackingNumber: "TRK123" }
        });

        const sent = emailService.sendNotificationEmail.mock.calls[0][0];
        expect(sent.subject).toBe("Order JP-9 has shipped");
        expect(sent.message).toContain("Delhivery");
        expect(sent.message).toContain("TRK123");
    });

    test("own delivery email says our team delivers it", async () => {
        await orderEmails.notifyOrderStatus("user-1", { order_number: "JP-9" }, "shipped", {
            shipment: { courierProvider: "self" }
        });

        const sent = emailService.sendNotificationEmail.mock.calls[0][0];
        expect(sent.message).toContain("our own delivery team");
        expect(sent.message).not.toContain("Tracking number");
    });

    test("cancelled paid order tells the customer about the refund", async () => {
        await orderEmails.notifyOrderStatus("user-1", { order_number: "JP-9" }, "cancelled", {
            refundDue: true,
            refundPaise: 49900
        });

        const sent = emailService.sendNotificationEmail.mock.calls[0][0];
        expect(sent.message).toContain("Rs. 499.00");
        expect(sent.message).toContain("5-7 working days");
    });

    test("nothing is sent for statuses without an email", async () => {
        await orderEmails.notifyOrderStatus("user-1", { order_number: "JP-9" }, "pending");
        expect(emailService.sendNotificationEmail).not.toHaveBeenCalled();
    });

    test("an email failure never throws", async () => {
        emailService.sendNotificationEmail.mockRejectedValueOnce(new Error("down"));
        await expect(orderEmails.notifyOrderPlaced("user-1", { order_number: "JP-1", total_paise: 100 })).resolves.toBeUndefined();
    });
});

// ==========================================
// PROXY TRUST
// ==========================================

describe("trust proxy", () => {
    test("is on in production so each visitor gets their own rate limit", () => {
        jest.isolateModules(() => {
            const env = require("../src/config/env");
            const saved = env.NODE_ENV;
            env.NODE_ENV = "production";
            const app = require("../src/app");
            expect(app.get("trust proxy")).toBe(1);
            env.NODE_ENV = saved;
        });
    });
});

// ==========================================
// CORS
// ==========================================

describe("CORS", () => {
    // Loads a fresh app with NODE_ENV set; env stays set while requests run.
    const withApp = async (nodeEnv, run) => {
        let app;
        let env;
        jest.isolateModules(() => {
            env = require("../src/config/env");
            app = require("../src/app");
        });
        const saved = env.NODE_ENV;
        env.NODE_ENV = nodeEnv;
        try {
            await run(app);
        } finally {
            env.NODE_ENV = saved;
        }
    };

    const allowOriginFor = async (app, origin) =>
        (await request(app).get("/api/v1/health").set("Origin", origin))
            .headers["access-control-allow-origin"];

    test("in development any local port is allowed (Vite may move to 5174)", async () => {
        await withApp("development", async (app) => {
            expect(await allowOriginFor(app, "http://localhost:5174")).toBe("http://localhost:5174");
            expect(await allowOriginFor(app, "http://127.0.0.1:4173")).toBe("http://127.0.0.1:4173");
            expect(await allowOriginFor(app, "https://evil.example")).toBeUndefined();
            expect(await allowOriginFor(app, "http://localhost.evil.example:5173")).toBeUndefined();
        });
    });

    test("in production local ports are refused", async () => {
        await withApp("production", async (app) => {
            expect(await allowOriginFor(app, "http://localhost:5174")).toBeUndefined();
        });
    });
});

describe("API security headers", () => {
    test("JSON responses carry a deny-everything content security policy", async () => {
        const app = require("../src/app");
        const res = await request(app).get("/api/v1/health");
        expect(res.headers["content-security-policy"]).toBe(
            "default-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'"
        );
        expect(res.headers["x-frame-options"]).toBe("DENY");
    });
});

describe("publicCache: headers, stampedes and targeted clearing", () => {
    const { cacheStats } = require("../src/middleware/publicCache");

    const makeSlowApp = (delayMs = 50) => {
        let calls = 0;
        const app = express();
        app.use(clearCacheOnWrite);
        app.use(publicCache({ ttlMs: 60000 }));
        app.get("/slow", async (req, res) => {
            calls += 1;
            await new Promise((r) => setTimeout(r, delayMs));
            res.json({ calls });
        });
        app.post("/cart/items", (req, res) => res.status(201).json({ ok: true }));
        app.post("/seller/products", (req, res) => res.status(201).json({ ok: true }));
        return { app, calls: () => calls };
    };

    test("public answers say how long browsers may keep them", async () => {
        const { app } = makeSlowApp(0);
        const res = await request(app).get("/slow?h=1");
        expect(res.headers["cache-control"]).toBe("public, max-age=60, stale-while-revalidate=120");
    });

    test("identical requests arriving together hit the database once", async () => {
        const { app, calls } = makeSlowApp(80);
        const results = await Promise.all([1, 2, 3, 4].map(() => request(app).get("/slow?s=1")));
        expect(calls()).toBe(1);
        expect(results.every((r) => r.body.calls === 1)).toBe(true);
        expect(results.filter((r) => r.headers["x-cache"] === "HIT-SHARED")).toHaveLength(3);
    });

    test("an answer made for one customer is never given to another", async () => {
        const app = express();
        app.use(publicCache({ ttlMs: 60000 }));
        const answer = async (req, res) => {
            req.user = { id: req.headers.authorization };
            await new Promise((r) => setTimeout(r, 30));
            res.json({ owner: req.user.id });
        };
        app.get("/p1/reviews/mine", answer);
        app.get("/p1/other", answer);

        for (const path of ["/p1/reviews/mine", "/p1/other"]) {
            const ask = (who) => request(app).get(path).set("Authorization", who);
            const together = await Promise.all([ask("anna"), ask("bala")]);
            expect(together.map((r) => r.body.owner)).toEqual(["anna", "bala"]);
            expect((await ask("chitra")).body.owner).toBe("chitra");
            expect(together[0].headers["cache-control"] || "").not.toContain("public");
        }
    });

    test("cart changes keep the catalogue cache; seller changes clear it", async () => {
        const { app, calls } = makeSlowApp(0);
        await request(app).get("/slow?w=1");
        await request(app).post("/cart/items");
        await request(app).get("/slow?w=1");
        expect(calls()).toBe(1);

        await request(app).post("/seller/products");
        await request(app).get("/slow?w=1");
        expect(calls()).toBe(2);
    });

    test("counts hits and misses", () => {
        const stats = cacheStats();
        expect(stats.hits).toBeGreaterThan(0);
        expect(stats.misses).toBeGreaterThan(0);
        expect(stats.hitRatio).toBeGreaterThan(0);
    });

    test("signed-in API answers are marked no-store", async () => {
        const app = require("../src/app");
        const res = await request(app).get("/api/v1/health");
        expect(res.headers["cache-control"]).toBe("no-store");
        expect(res.body.cache).toHaveProperty("hitRatio");
    });
});
