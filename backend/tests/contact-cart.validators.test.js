const express = require("express");
const request = require("supertest");

const { createContactMessageValidator } = require("../src/modules/contact/contact.validators");
const {
    addCartItemValidator,
    updateCartItemValidator,
    cartItemIdValidator
} = require("../src/modules/cart/cart.validators");
const { wishlistProductIdValidator } = require("../src/modules/wishlist/wishlist.validators");

const app = express();
app.use(express.json());

const echo = (req, res) => res.status(200).json({ body: req.body });

app.post("/contact", createContactMessageValidator, echo);
app.post("/cart/items", addCartItemValidator, echo);
app.patch("/cart/items/:itemId", updateCartItemValidator, echo);
app.delete("/cart/items/:itemId", cartItemIdValidator, echo);
app.delete("/wishlist/items/:productId", wishlistProductIdValidator, echo);

const UUID = "3f2b8c1e-7a4d-4e8b-9c2a-1d5e6f7a8b9c";

const validContact = {
    name: "Test Person",
    email: "Person@Example.com",
    phone: "+91 98765 43210",
    subject: "Custom part",
    message: "I would like a quote for a 3D printed part."
};

describe("Contact form validation", () => {
    test("accepts a valid message and normalises email and phone", async () => {
        const response = await request(app).post("/contact").send(validContact);

        expect(response.statusCode).toBe(200);
        expect(response.body.body.email).toBe("person@example.com");
        expect(response.body.body.phone).toBe("+919876543210");
    });

    test("phone is optional", async () => {
        const response = await request(app)
            .post("/contact")
            .send({ ...validContact, phone: "" });

        expect(response.statusCode).toBe(200);
    });

    test.each([
        ["name", ""],
        ["email", "not-an-email"],
        ["phone", "abc"],
        ["subject", ""],
        ["message", "short"]
    ])("rejects an invalid %s", async (field, value) => {
        const response = await request(app)
            .post("/contact")
            .send({ ...validContact, [field]: value });

        expect(response.statusCode).toBe(400);
        expect(response.body.errors[0].field).toBe(field);
    });

    test("rejects an overly long message", async () => {
        const response = await request(app)
            .post("/contact")
            .send({ ...validContact, message: "x".repeat(5001) });

        expect(response.statusCode).toBe(400);
    });
});

describe("Cart and wishlist validation", () => {
    test("accepts a valid cart item", async () => {
        const response = await request(app)
            .post("/cart/items")
            .send({ productId: UUID, materialId: null, quantity: "2" });

        expect(response.statusCode).toBe(200);
        expect(response.body.body.quantity).toBe(2);
    });

    test("rejects an invalid product ID", async () => {
        const response = await request(app)
            .post("/cart/items")
            .send({ productId: "123" });

        expect(response.statusCode).toBe(400);
    });

    test("rejects a quantity over 99", async () => {
        const response = await request(app)
            .patch(`/cart/items/${UUID}`)
            .send({ quantity: 100 });

        expect(response.statusCode).toBe(400);
    });

    test("rejects a malformed cart item ID", async () => {
        const response = await request(app).delete("/cart/items/not-a-uuid");

        expect(response.statusCode).toBe(400);
    });

    test("rejects a malformed wishlist product ID", async () => {
        const response = await request(app).delete("/wishlist/items/not-a-uuid");

        expect(response.statusCode).toBe(400);
    });
});
