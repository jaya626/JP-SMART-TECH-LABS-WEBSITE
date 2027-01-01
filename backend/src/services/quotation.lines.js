const { supabaseAdmin } = require("../database/supabase");
const ApiError = require("../utils/ApiError");
const { withImageUrls } = require("../modules/products/product-image.service");

// ==========================================
// QUOTATION LINES
// A quotation is kept in service_requests.requirements.quotation:
//   lines              [{ name, material, quantity, unitPaise, weightGrams,
//                         imagePath, productId, hideImage }]
//   deliveryChargePaise, validUntil, message, terms, wastagePercent
//   response           the customer's answer (written by the database)
// weightGrams is the weight of the whole line, not of one piece.
// checkout_calculate() (migration 053) reads the same lines.
// ==========================================

const BUCKET = "service-attachments";
const LINK_SECONDS = 60 * 60;
const MAX_LINES = 30;
const MAX_UNIT_PAISE = 100000000;
const MAX_TOTAL_PAISE = 1000000000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Everything of a request, including the seller's pictures, is in here.
const requestFolder = (userId, requestId) => `${userId}/${requestId}/`;
const quotationImageFolder = (userId, requestId) => `${requestFolder(userId, requestId)}quotation/`;
// Where the customise page's picture of a request's models is kept.
const modelPicturePath = (userId, requestId) => `${requestFolder(userId, requestId)}model-picture.jpg`;

// The only pictures a quotation may show: the seller's for this request, and
// the one the customise page made.
const isQuotationImage = (path, userId, requestId) =>
    typeof path === "string" && !path.includes("..") &&
    (path.startsWith(quotationImageFolder(userId, requestId)) || path === modelPicturePath(userId, requestId));

// path -> short-lived link. A page without its pictures is better than none.
const signImages = async (paths) => {
    const wanted = [...new Set(paths.filter(Boolean))];
    if (!wanted.length) return {};

    const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrls(wanted, LINK_SECONDS);
    if (error) console.error("[QUOTATION] Pictures not loaded:", error.message);
    return Object.fromEntries((data || []).filter(({ signedUrl }) => signedUrl).map(({ path, signedUrl }) => [path, signedUrl]));
};

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

const whole = (value, min, max, message) => {
    const number = Number(value);
    if (!Number.isInteger(number) || number < min || number > max) throw new ApiError(400, message);
    return number;
};

// What the seller filled in, checked: { quotation, totalPaise }.
const readQuotation = (input, request, wastagePercent) => {
    if (!Array.isArray(input.lines) || !input.lines.length || input.lines.length > MAX_LINES) {
        throw new ApiError(400, `A quotation needs 1 to ${MAX_LINES} items.`);
    }

    const lines = input.lines.map((line, index) => {
        const name = text(line?.name, 200);
        const which = `Item ${index + 1}`;
        if (!name) throw new ApiError(400, `${which} needs a name.`);

        const weight = Number(line.weightGrams);
        const material = text(line.material, 100);
        return {
            name,
            quantity: whole(line.quantity, 1, 100000, `${which}: the quantity must be a whole number from 1.`),
            unitPaise: whole(line.unitPaise, 0, MAX_UNIT_PAISE, `${which}: enter a valid price.`),
            ...(material && { material }),
            ...(weight > 0 && weight <= 10000000 && { weightGrams: Math.round(weight * 100) / 100 }),
            ...(isQuotationImage(line.imagePath, request.user_id, request.id) && { imagePath: line.imagePath }),
            ...(UUID.test(line.productId || "") && { productId: line.productId }),
            ...(line.hideImage === true && { hideImage: true })
        };
    });

    const itemsPaise = lines.reduce((sum, line) => sum + line.quantity * line.unitPaise, 0);
    const deliveryChargePaise = whole(input.deliveryChargePaise ?? 0, 0, MAX_UNIT_PAISE, "Enter a valid delivery charge.");
    const totalPaise = itemsPaise + deliveryChargePaise;
    if (itemsPaise <= 0) throw new ApiError(400, "Enter the price of the items.");
    if (totalPaise > MAX_TOTAL_PAISE) throw new ApiError(400, "The total of this quotation is too high.");

    const validUntil = input.validUntil ? new Date(input.validUntil) : null;
    if (validUntil && !(validUntil > new Date())) throw new ApiError(400, "The valid until date must be in the future.");

    const message = text(input.message, 1000);
    const terms = (Array.isArray(input.terms) ? input.terms : []).map((term) => text(term, 300)).filter(Boolean).slice(0, 10);

    return {
        totalPaise,
        quotation: {
            lines,
            deliveryChargePaise,
            validUntil: validUntil ? validUntil.toISOString() : null,
            wastagePercent,
            ...(message && { message }),
            ...(terms.length && { terms })
        }
    };
};

// The lines of a saved quotation; null for one from before it had lines.
const savedLines = (request) => {
    const lines = request.requirements?.quotation?.lines;
    return Array.isArray(lines) && lines.length ? lines : null;
};

const imagePathsOf = (request) => (savedLines(request) || [])
    .map(({ imagePath }) => imagePath)
    .filter((path) => isQuotationImage(path, request.user_id, request.id));

// The pictures of several quotations: the seller's by path, and the shop photo
// of each product by its id.
const loadLineImages = async (requests) => {
    const ids = [...new Set(requests.flatMap((request) => savedLines(request) || []).map((line) => line.productId).filter(Boolean))];
    const [links, { data: products }] = await Promise.all([
        signImages(requests.flatMap(imagePathsOf)),
        ids.length
            ? supabaseAdmin.from("products").select("id, product_images ( storage_path, is_primary, sort_order )").in("id", ids)
            : { data: [] }
    ]);
    const photos = (products || []).map(({ id, product_images: images }) => [id, withImageUrls(images)[0]?.image_url]);
    return { ...links, ...Object.fromEntries(photos) };
};

// The same lines for the cart and My Requests. Older quotations are one line.
const publicLines = (request, links = {}) => {
    const delivery = Math.max(0, Number(request.requirements?.quotation?.deliveryChargePaise) || 0);
    const lines = savedLines(request)
        || [{ name: request.title, quantity: 1, unitPaise: Number(request.quoted_price_paise) - delivery }];
    return lines.map((line) => ({
        name: line.name,
        material: line.material || null,
        quantity: line.quantity,
        unit_price_paise: line.unitPaise,
        line_total_paise: line.quantity * line.unitPaise,
        weight_grams: line.weightGrams || null,
        product_id: line.productId || null,
        image_url: links[line.imagePath] || (line.hideImage ? null : links[line.productId]) || null
    }));
};

module.exports = {
    BUCKET,
    quotationImageFolder,
    modelPicturePath,
    isQuotationImage,
    signImages,
    readQuotation,
    savedLines,
    imagePathsOf,
    loadLineImages,
    publicLines
};
