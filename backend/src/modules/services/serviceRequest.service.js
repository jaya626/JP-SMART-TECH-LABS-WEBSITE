const crypto = require("crypto");
const path = require("path");

const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { isEmailConfigured, sendNotificationEmail } = require("../../services/email.service");
const { modelPicturePath } = require("../../services/invoice.service");
const { loadLineImages, publicLines } = require("../../services/quotation.lines");
const { notifyStoreOfQuotationChanges } = require("../../services/orderEmails");
const { ordersOfRequests } = require("./requestOrders");
const rpcError = require("../../utils/rpcError");
const { fileRequestInInbox } = require("../contact/contact.service");
const customPrintPricing = require("../customPrint/customPrint.pricing");

const BUCKET = "service-attachments";
const MAX_PICTURE_BYTES = 2 * 1024 * 1024;

const LIST_SELECT = `
    id, request_number, title, description, requirements, attachment_path,
    estimated_budget_paise, quoted_price_paise, status, rejection_reason,
    submitted_at, quoted_at, completed_at, created_at
`;

// CR-261212-7K3QX: date (India time) plus 5 random characters.
const newRequestNumber = (now = new Date()) => {
    const date = new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(2, 10).replace(/-/g, "");
    const random = crypto.randomBytes(4).readUInt32BE(0).toString(36).toUpperCase().padStart(5, "0").slice(-5);
    return `CR-${date}-${random}`;
};

// The storage bucket accepts these types; ZIP and 3D files are stored as
// plain binary, whatever type the browser gave them.
const STORED_AS_IS = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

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

// Per-file settings sent by the customise page (JSON text in "parts"),
// matched to the uploaded files by position. Unknown fields are dropped.
const readParts = (raw, count) => {
    if (!raw) return [];
    let list;
    try {
        list = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
        return [];
    }
    if (!Array.isArray(list)) return [];

    const num = (value, min, max) => {
        const number = Number(value);
        return Number.isFinite(number) && number >= min && number <= max ? number : null;
    };
    const str = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : null);

    return list.slice(0, Math.max(count, 0)).map((part) => ({
        material: str(part?.material, 50),
        color: str(part?.color, 40),
        quantity: num(part?.quantity, 1, 100000) ?? 1,
        infill: num(part?.infill, 0, 100),
        layerHeight: num(part?.layerHeight, 0.04, 1),
        nozzle: num(part?.nozzle, 0.1, 1.2),
        weightGrams: num(part?.weightGrams, 0, 1000000),
        supportGrams: num(part?.supportGrams, 0, 1000000),
        printSeconds: num(part?.printSeconds, 0, 10000000),
        pricePaise: num(part?.pricePaise, 0, 1000000000),
        // "bambu" when Bambu Studio sliced it, "estimate" for the browser guess.
        source: part?.source === "bambu" ? "bambu" : "estimate"
    }));
};

// The products of a bulk order with their shop price now and the seller's bulk
// discount for that quantity. All looked up here: the browser only says which
// products and how many.
const loadBulkItems = async (items) => {
    const [{ data: products, error }, { data: setting }] = await Promise.all([
        supabaseAdmin
            .from("products")
            .select("id, name, base_price_paise, sale_price_paise")
            .in("id", items.map((item) => item.productId))
            .eq("status", "active"),
        supabaseAdmin.from("store_settings").select("value").eq("key", customPrintPricing.SETTING_KEY).maybeSingle()
    ]);
    if (error) dbFail(error, "Unable to load the products");

    const byId = new Map((products || []).map((product) => [product.id, product]));
    const { bulkTiers } = customPrintPricing.normalize(setting?.value);

    return items.map(({ productId, quantity }) => {
        const product = byId.get(productId);
        if (!product) throw new ApiError(400, "A product you chose is no longer available. Please remove it and try again.");

        const base = Number(product.base_price_paise);
        const sale = Number(product.sale_price_paise);
        const pricePaise = sale > 0 && sale < base ? sale : base;
        const discountPercent = bulkTiers.reduce((best, tier) => (quantity >= tier.minQty ? Math.max(best, tier.percent) : best), 0);
        return {
            productId,
            name: product.name,
            quantity,
            pricePaise,
            discountPercent,
            totalPaise: Math.round(pricePaise * quantity * (1 - discountPercent / 100))
        };
    });
};

// Keeps the customise page's picture of the models for the bill. The request
// matters more than its picture, so a problem here is only logged.
const storePicture = async (supabase, userId, requestId, picture) => {
    if (!picture || picture.size > MAX_PICTURE_BYTES || !/\.jpe?g$/i.test(picture.originalname || "")) return null;

    const picturePath = modelPicturePath(userId, requestId);
    const { error } = await supabase.storage
        .from(BUCKET)
        .upload(picturePath, picture.buffer, { contentType: "image/jpeg", upsert: false });

    if (error) console.error("[SERVICE REQUEST] Model picture not saved:", error.message);
    return error ? null : picturePath;
};

// files: one uploaded file, a list of them, or nothing.
// picture: the customise page's JPG of the models, if any.
const createServiceRequest = async (supabase, user, input, files, picture = null) => {
    const requestId = crypto.randomUUID();
    // Before any upload, so a product that is gone leaves no files behind.
    const items = input.service === "bulk-order" && Array.isArray(input.items) ? await loadBulkItems(input.items) : [];
    if (items.length) {
        input.quantity = items.reduce((sum, item) => sum + item.quantity, 0);
        input.productId = items[0].productId;
        input.productName = items.map((item) => `${item.name} x ${item.quantity}`).join(", ");
        input.estimatePaise = items.reduce((sum, item) => sum + item.totalPaise, 0);
    }
    const uploads = (Array.isArray(files) ? files : files ? [files] : []).filter(Boolean);
    const storedFiles = [];

    // Storage rules only allow files inside the customer's own folder.
    // Each file gets its own numbered folder so equal names never clash.
    for (const [index, file] of uploads.entries()) {
        const filePath = uploads.length === 1
            ? `${user.id}/${requestId}/${safeFileName(file.originalname)}`
            : `${user.id}/${requestId}/${index + 1}/${safeFileName(file.originalname)}`;

        const { error: uploadError } = await supabase.storage
            .from(BUCKET)
            .upload(filePath, file.buffer, {
                contentType: STORED_AS_IS.includes(file.mimetype) ? file.mimetype : "application/octet-stream",
                upsert: false
            });

        if (uploadError) {
            if (storedFiles.length) {
                await supabaseAdmin.storage.from(BUCKET).remove(storedFiles.map((item) => item.path)).catch(() => {});
            }
            dbFail(uploadError, "Unable to upload your file");
        }

        storedFiles.push({ name: file.originalname, path: filePath, size: file.size });
    }

    const attachmentPath = storedFiles[0]?.path || null;
    const file = uploads[0] || null;
    const parts = readParts(input.parts, storedFiles.length);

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

    // Several models: every file with its own settings and Bambu figures.
    if (storedFiles.length > 1 || parts.length > 0) {
        requirements.files = storedFiles.map((item, index) => ({ ...item, ...(parts[index] || {}) }));
    }

    const picturePath = await storePicture(supabase, user.id, requestId, picture);
    if (picturePath) requirements.picturePath = picturePath;
    const storedPaths = [...storedFiles.map((item) => item.path), picturePath].filter(Boolean);

    if (input.service === "bulk-order") {
        requirements.bulk = {
            productId: input.productId || null,
            productName: input.productName || null,
            companyName: input.companyName || null,
            gstin: input.gstin || null,
            deliveryCity: input.deliveryCity || null,
            phone: input.phone || null,
            referenceLink: input.referenceLink || null,
            ...(items.length ? { items } : {})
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
        // Remove the uploaded files so they aren't left without a request.
        if (storedPaths.length) {
            await supabaseAdmin.storage.from(BUCKET).remove(storedPaths).catch(() => {});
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

    const requests = (data || []).map((request) => ({ ...request, user_id: userId }));
    const ids = requests.map((request) => request.id);
    const [orders, links, { data: inCart }] = await Promise.all([
        ordersOfRequests(supabase, ids),
        loadLineImages(requests),
        ids.length
            ? supabase.from("cart_items").select("service_request_id").in("service_request_id", ids)
            : { data: [] }
    ]);
    const cart = new Set((inCart || []).map((item) => item.service_request_id));

    return requests.map(({ user_id: _userId, ...request }, index) => ({
        ...request,
        order: orders[request.id] || null,
        in_cart: cart.has(request.id),
        quotation_lines: request.quoted_price_paise > 0 ? publicLines(requests[index], links) : []
    }));
};

// The customer's answer to a quotation: into the cart, or back to the seller
// with what should change. The database checks everything (migration 053).
const respondToQuotation = async (supabase, requestId, { accept, message = null }) => {
    const { data, error } = await supabase.rpc("respond_to_quotation", {
        p_request_id: requestId,
        p_accept: accept,
        p_message: message
    });
    if (error) throw rpcError(error, accept ? "Unable to add the quotation to your cart" : "Unable to send your message", "053");

    if (!accept) notifyStoreOfQuotationChanges(data, message);
    return data;
};

module.exports = {
    readParts,
    newRequestNumber,
    safeFileName,
    createServiceRequest,
    listMyServiceRequests,
    respondToQuotation
};
