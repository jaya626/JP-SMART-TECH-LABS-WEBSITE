// Quote and bulk order requests are also filed in the seller inbox.
beforeAll(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterAll(() => console.error.mockRestore());

const mockInserts = [];
let mockFailFirst = null;

jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: {
        from: () => ({
            insert: async (row) => {
                mockInserts.push(row);
                if (mockFailFirst) {
                    const error = mockFailFirst;
                    mockFailFirst = null;
                    return { error };
                }
                return { error: null };
            }
        })
    }
}));

const { fileRequestInInbox, describeRequest } = require("../src/modules/contact/contact.service");

const request = { id: "8d1f6a6e-1111-4c4c-9a9a-123456789abc", request_number: "SR261215-ABCDE", title: "Phone stands" };
const user = { id: "user-1", email: "Buyer@Example.com", name: "Asha" };

beforeEach(() => {
    mockInserts.length = 0;
    mockFailFirst = null;
});

describe("Requests in the seller inbox", () => {
    test("a bulk order is filed with its source, link and contact details", async () => {
        await fileRequestInInbox({
            request,
            user,
            input: { service: "bulk-order", description: "Need 200 stands", quantity: 200, companyName: "Acme", phone: "+91 98765 43210" }
        });

        expect(mockInserts).toHaveLength(1);
        expect(mockInserts[0]).toMatchObject({
            name: "Asha",
            email: "buyer@example.com",
            phone: "+919876543210",
            subject: "Bulk order: Phone stands",
            source: "bulk",
            service_request_id: request.id,
            user_id: "user-1"
        });
        expect(mockInserts[0].message).toMatch(/SR261215-ABCDE/);
        expect(mockInserts[0].message).toMatch(/Company: Acme/);
        expect(mockInserts[0].message).toMatch(/Quantity: 200/);
    });

    test("a quote request is filed as a quote", async () => {
        await fileRequestInInbox({ request, user, input: { service: "3d-printing", description: "One bracket" } });

        expect(mockInserts[0]).toMatchObject({ subject: "Quote request: Phone stands", source: "quote", phone: null });
    });

    test("before migration 038 it is filed without the new columns", async () => {
        mockFailFirst = { code: "PGRST204", message: "Could not find the 'source' column" };

        await fileRequestInInbox({ request, user, input: { service: "bulk-order", description: "x" } });

        expect(mockInserts).toHaveLength(2);
        expect(mockInserts[1]).not.toHaveProperty("source");
        expect(mockInserts[1]).not.toHaveProperty("service_request_id");
    });

    test("a database error never fails the customer's request", async () => {
        mockFailFirst = { code: "42501", message: "permission denied" };

        await expect(fileRequestInInbox({ request, user, input: { description: "x" } })).resolves.toBeUndefined();
        expect(mockInserts).toHaveLength(1);
    });

    test("the summary skips empty details", () => {
        const text = describeRequest(request, { description: "Hello", material: "", notes: "Rush" }, false);

        expect(text).toMatch(/Custom print quote request SR261215-ABCDE/);
        expect(text).toMatch(/Notes: Rush/);
        expect(text).not.toMatch(/Material:/);
    });
});
