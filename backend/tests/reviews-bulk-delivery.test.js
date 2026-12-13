// Review photos and videos, bulk order enquiries, and own delivery while
// Shadowfax is on hold.

const express = require("express");
const request = require("supertest");

const mockUpload = jest.fn();
const mockRemove = jest.fn();
let mockClient;

jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: {
        storage: {
            from: jest.fn(() => ({
                upload: mockUpload,
                remove: mockRemove,
                getPublicUrl: (path) => ({ data: { publicUrl: `https://cdn.test/review-media/${path}` } })
            }))
        }
    },
    createSupabaseAuthClient: jest.fn(() => mockClient),
    createSupabaseUserClient: jest.fn()
}));

jest.mock("../src/middleware/authenticate", () => (req, res, next) => {
    req.user = { id: "11111111-1111-4111-8111-111111111111" };
    req.supabase = mockClient;
    next();
});

jest.mock("../src/middleware/authorize", () => () => (req, res, next) => next());

const errorHandler = require("../src/middleware/errorHandler");
const validateRequest = require("../src/middleware/validateRequest");
const reviewRoutes = require("../src/modules/products/product-review.routes");
const { createServiceRequestValidator } = require("../src/modules/services/serviceRequest.validators");
const { updateOrderStatusValidator, updateShipmentValidator } = require("../src/modules/seller/seller.validators");

const USER = "11111111-1111-4111-8111-111111111111";
const PRODUCT = "22222222-2222-4222-8222-222222222222";

const app = express();
app.use(express.json());
app.use("/products", reviewRoutes);
app.use(errorHandler);

const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockUpload.mockResolvedValue({ error: null });
    mockRemove.mockResolvedValue({ error: null });
});

afterEach(() => console.error.mockRestore());

// rpc("my_product_review") then rpc("submit_product_review")
const clientWith = ({ canReview = true, existing = null, submit } = {}) => ({
    rpc: jest.fn((name, args) => {
        if (name === "my_product_review") {
            return Promise.resolve({ data: { can_review: canReview, review: existing }, error: null });
        }
        return Promise.resolve(
            submit || { data: { id: "r1", rating: args.p_rating, media: args.p_media, status: "pending" }, error: null }
        );
    })
});

// ==========================================
// REVIEW PHOTOS AND VIDEOS
// ==========================================

describe("review media", () => {
    test("uploads photos into the customer's folder and saves them with the review", async () => {
        mockClient = clientWith();

        const response = await request(app)
            .post(`/products/${PRODUCT}/reviews`)
            .field("rating", "5")
            .field("review", "Lovely finish and fast delivery")
            .attach("images", jpg, "front.jpg")
            .attach("images", png, "side.png");

        expect(response.status).toBe(201);
        expect(mockUpload).toHaveBeenCalledTimes(2);
        expect(mockUpload.mock.calls[0][0]).toMatch(new RegExp(`^${USER}/${PRODUCT}/[0-9a-f-]+\\.jpg$`));

        const submitted = mockClient.rpc.mock.calls.find(([name]) => name === "submit_product_review")[1];
        expect(submitted.p_media).toHaveLength(2);
        expect(submitted.p_media.every((item) => item.type === "image")).toBe(true);
        expect(response.body.data.media[0].url).toMatch(/^https:\/\/cdn\.test\/review-media\//);
    });

    test("a text-only edit keeps the current photos", async () => {
        mockClient = clientWith();

        const response = await request(app)
            .post(`/products/${PRODUCT}/reviews`)
            .send({ rating: 4, review: "Updated my thoughts on it" });

        expect(response.status).toBe(201);
        expect(mockUpload).not.toHaveBeenCalled();
        const submitted = mockClient.rpc.mock.calls.find(([name]) => name === "submit_product_review")[1];
        expect(submitted.p_media).toBeNull();
    });

    test("removing a photo deletes it from storage", async () => {
        const old = [
            { path: `${USER}/${PRODUCT}/a.jpg`, type: "image" },
            { path: `${USER}/${PRODUCT}/b.jpg`, type: "image" }
        ];
        mockClient = clientWith({ existing: { id: "r1", media: old } });

        const response = await request(app)
            .post(`/products/${PRODUCT}/reviews`)
            .field("rating", "4")
            .field("review", "Keeping only one photo")
            .field("keepMedia", JSON.stringify([old[0].path]));

        expect(response.status).toBe(201);
        expect(mockRemove).toHaveBeenCalledWith([old[1].path]);
    });

    test("nothing is uploaded for a customer who has not received the product", async () => {
        mockClient = clientWith({ canReview: false });

        const response = await request(app)
            .post(`/products/${PRODUCT}/reviews`)
            .field("rating", "5")
            .field("review", "Trying to review early")
            .attach("images", jpg, "a.jpg");

        expect(response.status).toBe(400);
        expect(response.body.message).toMatch(/delivered/);
        expect(mockUpload).not.toHaveBeenCalled();
    });

    test("refuses more than one video", async () => {
        mockClient = clientWith();

        const response = await request(app)
            .post(`/products/${PRODUCT}/reviews`)
            .field("rating", "5")
            .field("review", "Two videos attached here")
            .attach("video", jpg, "a.mp4")
            .attach("video", jpg, "b.mp4");

        expect(response.status).toBe(400);
        expect(mockUpload).not.toHaveBeenCalled();
    });

    test("refuses files that are not photos or videos", async () => {
        mockClient = clientWith();

        const response = await request(app)
            .post(`/products/${PRODUCT}/reviews`)
            .field("rating", "5")
            .field("review", "Attaching a program file")
            .attach("images", jpg, "virus.exe");

        expect(response.status).toBe(400);
        expect(response.body.message).toMatch(/JPG, PNG or WebP/);
    });

    test("uploaded files are removed when the review can't be saved", async () => {
        mockClient = clientWith({
            submit: { data: null, error: { code: "P0001", message: "A review attachment is not valid." } }
        });

        const response = await request(app)
            .post(`/products/${PRODUCT}/reviews`)
            .field("rating", "5")
            .field("review", "This one fails to save")
            .attach("images", jpg, "a.jpg");

        expect(response.status).toBe(400);
        expect(mockRemove).toHaveBeenCalledWith([expect.stringMatching(new RegExp(`^${USER}/`))]);
    });

    test("public reviews come back with file URLs", async () => {
        mockClient = {
            rpc: jest.fn().mockResolvedValue({
                data: {
                    summary: { count: 1 },
                    reviews: [{ id: "r1", media: [{ path: "u/p/x.mp4", type: "video" }] }]
                },
                error: null
            })
        };

        const response = await request(app).get(`/products/${PRODUCT}/reviews`);

        expect(response.status).toBe(200);
        expect(response.body.data.reviews[0].media[0]).toEqual({
            path: "u/p/x.mp4",
            type: "video",
            url: "https://cdn.test/review-media/u/p/x.mp4"
        });
    });
});

// ==========================================
// BULK ORDERS
// ==========================================

describe("bulk order enquiries", () => {
    const rules = express();
    rules.use(express.json());
    rules.post("/r", createServiceRequestValidator, validateRequest, (req, res) => res.json(req.body));

    const bulk = {
        title: "Bulk order: Desk organiser",
        description: "Corporate gifts for our team",
        service: "bulk-order"
    };

    test("accepts a bulk enquiry and normalises the GSTIN", async () => {
        const response = await request(rules).post("/r").send({
            ...bulk,
            quantity: "250",
            gstin: "29abcde1234f1z5",
            phone: "9876543210",
            productId: PRODUCT
        });

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ quantity: 250, gstin: "29ABCDE1234F1Z5" });
    });

    test.each([
        [{ ...bulk, quantity: "5" }, "quantity"],
        [{ ...bulk, quantity: "19" }, "quantity"],
        [{ ...bulk }, "service"],
        [{ ...bulk, quantity: "50", gstin: "12345" }, "gstin"],
        [{ ...bulk, quantity: "50", phone: "12345" }, "phone"],
        [{ ...bulk, quantity: "500000" }, "quantity"]
    ])("rejects %j", async (body, field) => {
        const response = await request(rules).post("/r").send(body);
        expect(response.status).toBe(400);
        expect(response.body.errors.map((error) => error.field)).toContain(field);
    });

    test("ordinary custom requests can still be a single piece", async () => {
        const response = await request(rules).post("/r").send({
            title: "Bracket",
            description: "One replacement bracket",
            quantity: "1"
        });

        expect(response.status).toBe(200);
    });
});

// ==========================================
// OWN DELIVERY (SHADOWFAX ON HOLD)
// ==========================================

describe("delivery while Shadowfax is on hold", () => {
    const rules = express();
    rules.use(express.json());
    rules.patch("/orders/:orderId/status", updateOrderStatusValidator, (req, res) => res.json(req.body));
    rules.patch("/orders/:orderId/shipment", updateShipmentValidator, (req, res) => res.json(req.body));

    const ORDER = "33333333-3333-4333-8333-333333333333";

    test("Shadowfax is refused as coming soon", async () => {
        const response = await request(rules)
            .patch(`/orders/${ORDER}/status`)
            .send({ status: "shipped", shipment: { courierProvider: "shadowfax", trackingNumber: "SF1" } });

        expect(response.status).toBe(400);
        expect(response.body.errors[0].message).toMatch(/coming soon/i);
    });

    test.each(["self", "other"])("%s delivery is accepted", async (courierProvider) => {
        const response = await request(rules)
            .patch(`/orders/${ORDER}/status`)
            .send({ status: "shipped", shipment: { courierProvider, courierName: "DTDC" } });

        expect(response.status).toBe(200);
    });

    test("Shadowfax can't be set on an existing shipment either", async () => {
        const response = await request(rules)
            .patch(`/orders/${ORDER}/shipment`)
            .send({ courierProvider: "shadowfax" });

        expect(response.status).toBe(400);
    });
});
