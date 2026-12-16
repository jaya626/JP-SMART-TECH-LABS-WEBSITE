const crypto = require("crypto");
const path = require("path");

const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { isEmailConfigured, sendNotificationEmail } = require("../../services/email.service");
const { fileRequestInInbox } = require("../contact/contact.service");

const BUCKET = "service-attachments";

const LIST_SELECT = `
    id, request_number, title, description, requirements, attachment_path,
    estimated_budget_paise, quoted_price_paise, status, rejection_reason,
    submitted_at, quoted_at, completed_at, created_at
`;

// CR-261212-7K3QX: date plus 5 random characters.
const newRequestNumber = (now = new Date()) => {
    const date = now.toISOString().slice(2, 10).replace(/-/g, "");
    const random = crypto.randomBytes(4).readUInt32BE(0).toString(36).toUpperCase().padStart(5, "0").slice(-5);
    return `CR-${date}-${random}`;
};

// Keeps letters, digits, dots, dashes and underscores.
const safeFileName = (name) => {
    const extension = path.extname(name || "").toLowerCase();
    const base = path.basename(name || "file", path.extname(name || ""))
        .replace(/[^A-Za-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "file";

    return `${base}${extension}`;
};

const dbFail = (error, message) => {
    console.error(`[SERVICE REQUEST] ${message}:`, error?.code, error?.message);

    if (error?.code === "42501") {
        throw new ApiError(403, "Only customer accounts can send custom requests");
    }

    throw new ApiError(500, message);
};

const createServiceRequest = async (supabase, user, input, file) => {
    const requestId = crypto.randomUUID();
    let attachmentPath = null;

    // Storage rules only allow files inside the customer's own folder.
    if (file) {
        attachmentPath = `${user.id}/${requestId}/${safeFileName(file.originalname)}`;

        const { error: uploadError } = await supabase.storage
            .from(BUCKET)
            .upload(attachmentPath, file.buffer, {
                contentType: file.mimetype || "application/octet-stream",
                upsert: false
            });

        if (uploadError) dbFail(uploadError, "Unable to upload your file");
    }

    const requirements = {
        service: input.service || null,
        material: input.material || null,
        color: input.color || null,
        quantity: input.quantity || 1,
        infill: input.infill ?? null,
        layerHeight: input.layerHeight ?? null,
        notes: input.notes || null,
        requiredDate: input.requiredDate || null,
        estimatePaise: input.estimatePaise ?? null,
        fileName: file ? file.originalname : null,
        fileSize: file ? file.size : null
    };

    if (input.service === "bulk-order") {
        requirements.bulk = {
            productId: input.productId || null,
            productName: input.productName || null,
            companyName: input.companyName || null,
            gstin: input.gstin || null,
            deliveryCity: input.deliveryCity || null,
            phone: input.phone || null
        };
    }

    const { data, error } = await supabase
        .from("service_requests")
        .insert({
            id: requestId,
            request_number: newRequestNumber(),
            user_id: user.id,
            title: input.title,
            description: input.description,
            requirements,
            attachment_path: attachmentPath,
            estimated_budget_paise:
                input.budgetRupees !== undefined && input.budgetRupees !== null && input.budgetRupees !== ""
                    ? Math.round(Number(input.budgetRupees) * 100)
                    : null
        })
        .select(LIST_SELECT)
        .single();

    if (error) {
        // Remove the uploaded file so it isn't left without a request.
        if (attachmentPath) {
            await supabaseAdmin.storage.from(BUCKET).remove([attachmentPath]).catch(() => {});
        }

        dbFail(error, "Unable to send your request");
    }

    // Also show it in Seller > Inbox.
    await fileRequestInInbox({ request: data, user, input });

    if (isEmailConfigured() && user.email) {
        sendNotificationEmail({
            to: user.email,
            fullName: user.name,
            subject: `We received your request ${data.request_number}`,
            heading: input.service === "bulk-order" ? "Thanks for your bulk order enquiry" : "Thanks for your custom request",
            message:
                `We've received "${data.title}" (${data.request_number}).\n\n` +
                (input.service === "bulk-order"
                    ? "We'll send you a quotation with bulk pricing, usually within 1-2 working days."
                    : "Our team will review it and send you a quotation, usually within 1-2 working days."),
            actionLabel: "View my requests",
            actionPath: "/customer-account?section=requests"
        }).catch((emailError) => console.error("[SERVICE REQUEST] Email not sent:", emailError?.message));
    }

    return data;
};

const listMyServiceRequests = async (supabase, userId) => {
    const { data, error } = await supabase
        .from("service_requests")
        .select(LIST_SELECT)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100);

    if (error) dbFail(error, "Unable to load your requests");

    return data || [];
};

module.exports = {
    newRequestNumber,
    safeFileName,
    createServiceRequest,
    listMyServiceRequests
};
