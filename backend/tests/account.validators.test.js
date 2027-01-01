const express = require("express");
const request = require("supertest");

const {
    updateProfileValidator,
    addressIdValidator,
    createAddressValidator,
    updateAddressValidator
} = require("../src/modules/account/account.validators");
const { changePasswordValidationRules } = require("../src/modules/auth/auth.validators");
const validateRequest = require("../src/middleware/validateRequest");

const app = express();
app.use(express.json());

const echo = (req, res) => res.status(200).json({ body: req.body });

app.patch("/profile", updateProfileValidator, echo);
app.post("/addresses", createAddressValidator, echo);
app.patch("/addresses/:addressId", updateAddressValidator, echo);
app.delete("/addresses/:addressId", addressIdValidator, echo);
app.post("/change-password", changePasswordValidationRules, validateRequest, echo);

const UUID = "3f2b8c1e-7a4d-4e8b-9c2a-1d5e6f7a8b9c";

const validAddress = {
    addressType: "home",
    fullName: "Test Person",
    phone: "+91 98765-43210",
    addressLine1: "12 Main Road",
    city: "Chennai",
    state: "Tamil Nadu",
    postalCode: "600 001"
};

const fieldsOf = (response) =>
    (response.body.errors || []).map((error) => error.field);

describe("Profile validation", () => {
    test("accepts a name and normalises the phone", async () => {
        const response = await request(app)
            .patch("/profile")
            .send({ fullName: "  Test Person ", phone: "+91 98765 43210" });

        expect(response.statusCode).toBe(200);
        expect(response.body.body.fullName).toBe("Test Person");
        expect(response.body.body.phone).toBe("+919876543210");
    });

    test("the organisation is optional, trimmed and can be removed", async () => {
        const send = (organisation) => request(app).patch("/profile")
            .send({ fullName: "Test Person", phone: "9876543210", organisation });

        expect((await send("  Asha Works ")).body.body.organisation).toBe("Asha Works");
        expect((await send("")).statusCode).toBe(200);
        expect(fieldsOf(await send("x".repeat(151)))).toContain("organisation");
    });

    test.each([
        [{ phone: "9876543210" }, "fullName"],
        [{ fullName: "A" }, "fullName"],
        [{ fullName: "Test Person", phone: "12345" }, "phone"],
        [{ fullName: "Test Person", phone: "" }, "phone"],
        [{ fullName: "Test Person" }, "phone"]
    ])("rejects %j", async (payload, field) => {
        const response = await request(app).patch("/profile").send(payload);

        expect(response.statusCode).toBe(400);
        expect(fieldsOf(response)).toContain(field);
    });
});

describe("Address validation", () => {
    test("accepts a valid address and normalises phone and PIN", async () => {
        const response = await request(app).post("/addresses").send(validAddress);

        expect(response.statusCode).toBe(200);
        expect(response.body.body.phone).toBe("+919876543210");
        expect(response.body.body.postalCode).toBe("600001");
    });

    test("accepts coordinates from live location", async () => {
        const response = await request(app)
            .post("/addresses")
            .send({ ...validAddress, latitude: 13.0827, longitude: 80.2707 });

        expect(response.statusCode).toBe(200);
        expect(response.body.body.latitude).toBeCloseTo(13.0827);
    });

    test.each([
        [{ addressType: "office" }, "addressType"],
        [{ postalCode: "012345" }, "postalCode"],
        [{ postalCode: "6000" }, "postalCode"],
        [{ phone: "abc" }, "phone"],
        [{ city: "" }, "city"],
        [{ latitude: 95, longitude: 80 }, "latitude"],
        [{ latitude: 13 }, ""]
    ])("rejects %j", async (change, field) => {
        const response = await request(app)
            .post("/addresses")
            .send({ ...validAddress, ...change });

        expect(response.statusCode).toBe(400);
        expect(fieldsOf(response)).toContain(field);
    });

    test("requires every mandatory field on create", async () => {
        const response = await request(app).post("/addresses").send({});

        expect(response.statusCode).toBe(400);
        expect(fieldsOf(response)).toEqual(
            expect.arrayContaining([
                "addressType",
                "fullName",
                "phone",
                "addressLine1",
                "city",
                "state",
                "postalCode"
            ])
        );
    });

    test("allows partial updates", async () => {
        const response = await request(app)
            .patch(`/addresses/${UUID}`)
            .send({ isDefault: true });

        expect(response.statusCode).toBe(200);
        expect(response.body.body.isDefault).toBe(true);
    });

    test("rejects an invalid address id", async () => {
        const response = await request(app).delete("/addresses/not-a-uuid");

        expect(response.statusCode).toBe(400);
        expect(fieldsOf(response)).toContain("addressId");
    });
});

describe("Change password validation", () => {
    const valid = {
        currentPassword: "OldPassword1",
        newPassword: "NewPassword2",
        confirmPassword: "NewPassword2"
    };

    test("accepts a valid change", async () => {
        const response = await request(app).post("/change-password").send(valid);
        expect(response.statusCode).toBe(200);
    });

    test.each([
        [{ currentPassword: "" }, "currentPassword"],
        [{ newPassword: "weak", confirmPassword: "weak" }, "newPassword"],
        [{ newPassword: "OldPassword1", confirmPassword: "OldPassword1" }, "newPassword"],
        [{ confirmPassword: "Different9" }, "confirmPassword"]
    ])("rejects %j", async (change, field) => {
        const response = await request(app)
            .post("/change-password")
            .send({ ...valid, ...change });

        expect(response.statusCode).toBe(400);
        expect(fieldsOf(response)).toContain(field);
    });
});
