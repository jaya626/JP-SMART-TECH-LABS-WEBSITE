const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { notifyStoreOfEnquiry, notifyStoreOfCustomRequest } = require("../../services/orderEmails");

// Public submissions are inserted with the service role: the table has no
// INSERT policy, so visitors can never write to it directly.
const createContactMessage = async ({
    name,
    email,
    phone,
    subject,
    message,
    userId = null
}) => {
    // No .select(): the backend only needs INSERT (migration 031),
    // never read access to stored messages.
    const { error } = await supabaseAdmin
        .from("contact_messages")
        .insert({
            name,
            email,
            phone: phone || null,
            subject,
            message,
            user_id: userId
        });

    if (error) {
        console.error("[CREATE CONTACT MESSAGE ERROR]:", error.code, error.message);
        throw new ApiError(500, "Unable to send your message. Please try again.");
    }

    notifyStoreOfEnquiry({ name, subject });

    return { created: true };
};

// ------------------------------------------
// Quote and bulk order requests in the seller inbox
// ------------------------------------------

// Columns added by migration 038; before it, file the message without them.
const isMissingColumn = (error) => ["PGRST204", "42703"].includes(error?.code);

const clip = (value, max) => {
    const text = String(value ?? "").trim();
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

const cleanPhone = (value) => {
    const phone = String(value || "").replace(/[\s()-]/g, "");
    return /^\+?[0-9]{7,15}$/.test(phone) ? phone : null;
};

// Readable summary of a request for the inbox (the full request, with any
// attachment, stays in Custom Studio).
const describeRequest = (request, input, isBulk) => {
    const lines = [
        `${isBulk ? "Bulk order enquiry" : "Custom print quote request"} ${request.request_number}`,
        "",
        clip(input.description, 3000)
    ];

    const details = [
        ["Product", input.productName],
        ["Company", input.companyName],
        ["GSTIN", input.gstin],
        ["Delivery city", input.deliveryCity],
        ["Quantity", input.quantity],
        ["Material", input.material],
        ["Colour", input.color],
        ["Infill", input.infill !== undefined && input.infill !== "" ? `${input.infill}%` : null],
        ["Layer height", input.layerHeight ? `${input.layerHeight} mm` : null],
        ["Needed by", input.requiredDate],
        ["Budget", input.budgetRupees ? `Rs. ${input.budgetRupees}` : null],
        ["Reference link", input.referenceLink],
        ["Notes", input.notes]
    ].filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "");

    if (details.length) {
        lines.push("", ...details.map(([label, value]) => `${label}: ${clip(value, 500)}`));
    }

    lines.push("", "Full request and attachment: Seller > Custom Studio.");
    return lines.join("\n");
};

// Never throws: the customer's request is already saved, so a problem here
// is only logged.
const fileRequestInInbox = async ({ request, user, input }) => {
    try {
        const isBulk = input.service === "bulk-order";
        const row = {
            name: clip(user.name || input.companyName || user.email?.split("@")[0] || "Customer", 120),
            email: String(user.email || "").trim().toLowerCase(),
            phone: cleanPhone(input.phone),
            subject: clip(`${isBulk ? "Bulk order" : "Quote request"}: ${request.title}`, 200),
            message: describeRequest(request, input, isBulk),
            user_id: user.id
        };

        if (!row.email) return;

        let { error } = await supabaseAdmin
            .from("contact_messages")
            .insert({ ...row, source: isBulk ? "bulk" : "quote", service_request_id: request.id });

        if (error && isMissingColumn(error)) {
            ({ error } = await supabaseAdmin.from("contact_messages").insert(row));
        }

        if (error) console.error("[INBOX] Request not filed:", error.code, error.message);

        notifyStoreOfCustomRequest({ request, name: row.name, isBulk });
    } catch (error) {
        console.error("[INBOX] Request not filed:", error?.message);
    }
};

module.exports = { createContactMessage, fileRequestInInbox, describeRequest };
