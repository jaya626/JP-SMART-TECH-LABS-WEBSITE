const crypto = require("crypto");

const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { fail, requireRow } = require("./seller.helpers");
const customPrintPricing = require("../customPrint/customPrint.pricing");
const { buildRequestDocument, isReferenceFile, withoutExtension, productMaterial } = require("../../services/invoice.service");
const { notifyQuotationSent } = require("../../services/orderEmails");
const {
    BUCKET, quotationImageFolder, modelPicturePath, signImages, readQuotation, savedLines, imagePathsOf
} = require("../../services/quotation.lines");

// ==========================================
// QUOTATIONS (Custom Studio)
// "Respond" opens a quotation filled in from what the customer sent
// (getDraft). The seller changes what is needed, looks at the PDF
// (preview) and sends it. The customer finds it in My Requests.
// ==========================================

// Until the customer agrees, the price can change.
const QUOTABLE = ["submitted", "under_review", "quoted"];
const VALID_DAYS = 7;
const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const loadRequest = async (supabase, requestId) => {
    const { data, error } = await supabase
        .from("service_requests")
        .select("id, request_number, user_id, title, requirements, quoted_price_paise, status, quoted_at, submitted_at, created_at")
        .eq("id", requestId)
        .maybeSingle();

    if (error) fail(error, "Unable to load custom request");
    return requireRow(data, "Custom request not found");
};

const loadPricing = async () => {
    const { data, error } = await supabaseAdmin
        .from("store_settings")
        .select("value")
        .eq("key", customPrintPricing.SETTING_KEY)
        .maybeSingle();

    if (error) console.error("[QUOTATION] Custom print pricing not loaded:", error.code, error.message);
    return customPrintPricing.normalize(data?.value);
};

const requireQuotable = (request) => {
    if (!QUOTABLE.includes(request.status)) {
        throw new ApiError(400, `A ${request.status.replace(/_/g, " ")} request can't get a new quotation.`);
    }
};

const perPiece = (totalPaise, quantity) => Math.round((Number(totalPaise) || 0) / quantity);

// The first version of the lines, from what the customer sent.
const draftLines = (request, products = {}) => {
    const requirements = request.requirements || {};
    const bulkItems = Array.isArray(requirements.bulk?.items) ? requirements.bulk.items : [];
    if (bulkItems.length) {
        return bulkItems.map(({ productId, name, quantity, totalPaise }) => ({
            name,
            quantity,
            unitPaise: perPiece(totalPaise, quantity),
            material: productMaterial(products[productId]),
            weightGrams: (Number(products[productId]?.weight_grams) || 0) * quantity || null,
            productId
        }));
    }

    const picture = requirements.picturePath === modelPicturePath(request.user_id, request.id) ? requirements.picturePath : null;
    const files = (Array.isArray(requirements.files) ? requirements.files : []).filter((file) => !isReferenceFile(file));
    if (files.length) {
        return files.map((file, index) => {
            const quantity = Number(file.quantity) || 1;
            return {
                name: withoutExtension(file.name),
                quantity,
                unitPaise: perPiece(file.pricePaise, quantity),
                material: file.material || requirements.material || "",
                weightGrams: Math.round((Number(file.weightGrams) || 0) * quantity * 100) / 100 || null,
                // One picture shows all the models together.
                imagePath: index ? null : picture
            };
        });
    }

    const productId = requirements.bulk?.productId || null;
    const quantity = Number(requirements.quantity) || 1;
    return [{
        name: request.title.replace(/^(3D print|Bulk order):\s*/i, ""),
        quantity,
        unitPaise: 0,
        material: requirements.material || productMaterial(products[productId]),
        weightGrams: null,
        imagePath: picture,
        productId
    }];
};

const getDraft = async (supabase, requestId) => {
    const request = await loadRequest(supabase, requestId);
    requireQuotable(request);

    const saved = request.requirements?.quotation || {};
    const pricing = await loadPricing();
    const { document, products } = await buildRequestDocument(request);
    const links = await signImages([
        ...imagePathsOf(request),
        request.requirements?.picturePath === modelPicturePath(request.user_id, request.id) ? request.requirements.picturePath : null
    ]);
    const stillValid = saved.validUntil && new Date(saved.validUntil) > new Date();
    const isOld = !savedLines(request) && Number(request.quoted_price_paise) > 0;
    const lines = savedLines(request) || draftLines(request, products);
    // A quotation from before it had lines: its price on the first line.
    if (isOld && lines.length === 1) {
        lines[0].unitPaise = perPiece(Number(request.quoted_price_paise) - (Number(saved.deliveryChargePaise) || 0), lines[0].quantity);
    }

    return {
        quotationNumber: document.quotationNumber,
        seller: document.seller,
        buyer: document.buyer,
        lines: lines.map((line) => ({
            ...line,
            imageUrl: links[line.imagePath] || null,
            productImageUrl: products[line.productId]?.imageUrl || null
        })),
        deliveryChargePaise: saved.deliveryChargePaise ?? pricing.deliveryChargePaise,
        validUntil: stillValid ? saved.validUntil : new Date(Date.now() + VALID_DAYS * 24 * 60 * 60 * 1000).toISOString(),
        wastagePercent: pricing.wastagePercent,
        message: saved.message || "",
        terms: saved.terms || null,
        response: saved.response || null
    };
};

// The quotation as the customer will get it, without saving anything.
const preview = async (supabase, requestId, input) => {
    const request = await loadRequest(supabase, requestId);
    requireQuotable(request);
    const { quotation, totalPaise } = readQuotation(input, request, (await loadPricing()).wastagePercent);

    const { document } = await buildRequestDocument({
        ...request,
        quoted_at: new Date().toISOString(),
        quoted_price_paise: totalPaise,
        requirements: { ...request.requirements, quotation }
    });
    return document;
};

const send = async (supabase, userId, requestId, input) => {
    const request = await loadRequest(supabase, requestId);
    requireQuotable(request);
    const { quotation, totalPaise } = readQuotation(input, request, (await loadPricing()).wastagePercent);

    const { data, error } = await supabase
        .from("service_requests")
        .update({
            status: "quoted",
            quoted_at: new Date().toISOString(),
            quoted_price_paise: totalPaise,
            requirements: { ...request.requirements, quotation },
            assigned_to: userId
        })
        .eq("id", requestId)
        // The customer may have ordered while the seller was typing.
        .in("status", QUOTABLE)
        .select("*");

    if (error) fail(error, "Unable to send the quotation");
    if (!data?.length) throw new ApiError(409, "This request has changed. Refresh the page and try again.");

    notifyQuotationSent(data[0]);
    return data[0];
};

const uploadImage = async (supabase, requestId, file) => {
    if (!file) throw new ApiError(400, "Choose a picture to add");
    const request = await loadRequest(supabase, requestId);
    requireQuotable(request);

    const path = `${quotationImageFolder(request.user_id, request.id)}${crypto.randomUUID()}.${EXTENSIONS[file.mimetype]}`;
    const { error } = await supabaseAdmin.storage
        .from(BUCKET)
        .upload(path, file.buffer, { contentType: file.mimetype, upsert: false });
    if (error) fail(error, "Unable to upload the picture");

    return { imagePath: path, imageUrl: (await signImages([path]))[path] || null };
};

module.exports = { draftLines, getDraft, preview, send, uploadImage };
