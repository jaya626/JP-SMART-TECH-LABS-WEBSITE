const { supabaseAdmin } = require("../database/supabase");
const ApiError = require("../utils/ApiError");
const { withImageUrls } = require("../modules/products/product-image.service");
const { modelPicturePath, signImages, isQuotationImage, savedLines, imagePathsOf } = require("./quotation.lines");
const { DEFAULTS: PRINT_PRICING } = require("../modules/customPrint/customPrint.pricing");

// ==========================================
// ORDER INVOICES AND SHIPPING LABELS
// Builds the data for a bill (customer and seller) and a parcel label
// (seller). The PDF itself is drawn in the browser.
//
// Two kinds of bill:
//   order   shop products, each with its primary photo
//   custom  a custom print request the customer agreed to, with the picture
//           the customise page made of the models (see serviceRequest.service)
//
// Prices in this store include GST. When the seller has set a GSTIN and a
// GST rate (Seller > Settings > Business), the invoice shows the taxable
// value and CGST + SGST (same state) or IGST (other state), worked back
// from the tax-inclusive total.
// ==========================================

const INVOICE_STATUSES = ["confirmed", "processing", "shipped", "delivered"];

const ORDER_COLUMNS = `
    id, order_number, user_id, status, payment_status, payment_method, currency,
    subtotal_paise, tax_paise, shipping_paise, discount_paise, total_paise,
    shipping_address, placed_at, created_at,
    order_items ( id, product_id, product_name, product_sku, material_name, quantity, unit_price_paise, line_total_paise, customization ),
    shipments ( courier_provider, courier_metadata, tracking_number, awb_number, shipped_at, estimated_delivery_at, delivered_at ),
    payments ( razorpay_payment_id, payment_status, payment_method )
`;

// ---------- amount in words (Indian numbering) ----------

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

const belowHundred = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);

const belowThousand = (n) => {
    const hundreds = Math.floor(n / 100);
    const rest = n % 100;
    return [hundreds ? `${ONES[hundreds]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
};

const numberToWords = (value) => {
    let n = Math.floor(Math.abs(value));
    if (n === 0) return "Zero";

    const parts = [];
    const crore = Math.floor(n / 10000000);
    n %= 10000000;
    const lakh = Math.floor(n / 100000);
    n %= 100000;
    const thousand = Math.floor(n / 1000);
    n %= 1000;

    if (crore) parts.push(`${numberToWords(crore)} Crore`);
    if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
    if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
    if (n) parts.push(belowThousand(n));
    return parts.join(" ");
};

const amountInWords = (paise) => {
    const rupees = Math.floor(paise / 100);
    const rest = paise % 100;
    return `Rupees ${numberToWords(rupees)}${rest ? ` and ${numberToWords(rest)} Paise` : ""} Only`;
};

// ---------- GST split of a tax-inclusive amount ----------

const normaliseState = (state) => String(state || "").trim().toLowerCase().replace(/\s+/g, " ");

const taxBreakup = (totalPaise, ratePercent, sellerState, buyerState) => {
    const taxable = Math.round((totalPaise * 100) / (100 + ratePercent));
    const tax = totalPaise - taxable;
    const sameState = Boolean(sellerState) && normaliseState(sellerState) === normaliseState(buyerState);

    if (sameState) {
        const cgst = Math.floor(tax / 2);
        return { type: "CGST_SGST", ratePercent, taxablePaise: taxable, cgstPaise: cgst, sgstPaise: tax - cgst, igstPaise: 0, taxPaise: tax };
    }

    return { type: "IGST", ratePercent, taxablePaise: taxable, cgstPaise: 0, sgstPaise: 0, igstPaise: tax, taxPaise: tax };
};

// ---------- data loading ----------

const loadIssuer = async () => {
    const { data, error } = await supabaseAdmin
        .from("store_settings")
        .select("key, value")
        .in("key", ["business", "store_profile"]);

    if (error && !["42P01", "PGRST205"].includes(error.code)) {
        console.error("[INVOICE] Store details not loaded:", error.code, error.message);
        throw new ApiError(500, "Unable to load the store details");
    }

    const byKey = Object.fromEntries((data || []).map((row) => [row.key, row.value || {}]));
    const business = byKey.business || {};
    const profile = byKey.store_profile || {};

    return {
        name: business.businessName || profile.storeName || "JP SMART TECH LABS",
        gstin: business.gstin || "",
        address: business.address || "",
        city: business.city || "",
        state: business.state || "",
        pincode: business.pincode || "",
        country: business.country || "India",
        email: profile.supportEmail || "",
        phone: profile.supportPhone || "",
        website: business.website || profile.storeUrl || "",
        gstRate: Number(business.gstRate) || 0,
        defaultHsn: business.defaultHsn || ""
    };
};

// HSN from a product's specifications: a list of { label, value } rows, or
// { hsn } on older products.
const specificationHsn = (specifications) => {
    if (Array.isArray(specifications)) {
        return specifications.find((row) => /^hsn( code)?$/i.test(String(row?.label || "").trim()))?.value || "";
    }
    return specifications?.hsn || specifications?.HSN || "";
};

// Order JP270101-48213 -> BILL/JP/26-27/270101-48213. The same rule as the
// database (migration 052), which saves the number when an order is confirmed.
const invoiceNumberFor = (order, prefix = "BILL") => {
    // Shifted to India time, then read as UTC.
    const date = new Date(new Date(order.placed_at || order.created_at).getTime() + 5.5 * 60 * 60 * 1000);
    // The Indian financial year starts on 1 April.
    const start = date.getUTCFullYear() - (date.getUTCMonth() < 3 ? 1 : 0);
    const year = [start, start + 1].map((value) => String(value % 100).padStart(2, "0")).join("-");
    return `${prefix}/JP/${year}/${order.order_number.replace(/^JP-?/, "")}`;
};

// The number saved with the order; orders not confirmed yet have none.
const loadInvoiceNumber = async (order) => {
    const { data } = await supabaseAdmin
        .from("orders")
        .select("invoice_number")
        .eq("id", order.id)
        .maybeSingle();

    if (data?.invoice_number) return data.invoice_number;
    return order.status === "pending" ? `DRAFT-${order.order_number}` : invoiceNumberFor(order);
};

// HSN codes, weights, materials and photos from the products.
const loadProducts = async (productIds) => {
    const ids = [...new Set(productIds.filter(Boolean))];
    if (ids.length === 0) return {};

    const { data, error } = await supabaseAdmin
        .from("products")
        .select("id, specifications, weight_grams, product_images ( storage_path, is_primary, sort_order ), product_materials ( is_active, materials ( name ) )")
        .in("id", ids);

    if (error) console.error("[INVOICE] Product details not loaded:", error.code, error.message);

    return Object.fromEntries((data || []).map((row) => [row.id, row]));
};

// The materials the product is sold in, for order lines without one of their
// own (added from the shop page, where no material is chosen).
const productMaterial = (product) =>
    (product?.product_materials || [])
        .filter((row) => row.is_active !== false && row.materials?.name)
        .map((row) => row.materials.name)
        .join(", ");

// The account holder. The organisation comes with migration 051.
const loadCustomer = async (userId) => {
    const run = (columns) => supabaseAdmin.from("profiles").select(columns).eq("id", userId).maybeSingle();

    let { data, error } = await run("full_name, email, phone, organisation");
    if (error?.code === "42703") ({ data, error } = await run("full_name, email, phone"));
    if (error) console.error("[INVOICE] Customer not loaded:", error.code, error.message);

    return data
        ? { name: data.full_name, email: data.email, phone: data.phone, organisation: data.organisation }
        : {};
};

// Razorpay's ID of the payment that went through (none for Cash on Delivery).
const loadPayment = (order) =>
    (order.payments || []).find((payment) =>
        payment.razorpay_payment_id && ["captured", "refunded", "partially_refunded"].includes(payment.payment_status)) || null;

// The primary photo, or the first one when none is marked.
const primaryImage = (product) => withImageUrls(product?.product_images)[0]?.image_url || null;

const sellerOf = (issuer) => ({
    name: issuer.name,
    gstin: issuer.gstin,
    address: issuer.address,
    city: issuer.city,
    state: issuer.state,
    pincode: issuer.pincode,
    country: issuer.country,
    email: issuer.email,
    phone: issuer.phone,
    website: issuer.website
});

const buyerOf = (address, customer) => ({
    name: address.full_name || customer.name || "Customer",
    phone: address.phone || customer.phone || "",
    email: customer.email || "",
    organisation: customer.organisation || "",
    addressLine1: address.address_line1 || "",
    addressLine2: address.address_line2 || "",
    city: address.city || "",
    state: address.state || "",
    pincode: address.postal_code || "",
    country: address.country || "India"
});

// Lines ordered from a quotation keep its weight and picture.
const quotedLine = (item) => item.customization?.quotation || null;

const quotedImagePath = (item, userId) => {
    const quoted = quotedLine(item);
    return isQuotationImage(quoted?.imagePath, userId, quoted?.requestId) ? quoted.imagePath : null;
};

const buildInvoice = (order, issuer, products, customer = {}, invoiceNumber = invoiceNumberFor(order), links = {}) => {
    const address = order.shipping_address || {};
    const shipment = (order.shipments || [])[0] || null;
    const payment = order.payment_method === "cod" ? null : loadPayment(order);
    const items = (order.order_items || []).map((item) => {
        const quoted = quotedLine(item);
        const product = products[item.product_id || quoted?.productId] || {};
        return {
            name: item.product_name,
            sku: item.product_sku || "",
            material: item.material_name || productMaterial(product),
            hsn: String(specificationHsn(product.specifications) || issuer.defaultHsn || ""),
            quantity: item.quantity,
            unitPaise: Number(item.unit_price_paise),
            amountPaise: Number(item.line_total_paise),
            weightGrams: Number(quoted?.weightGrams) || (Number(product.weight_grams) || 0) * item.quantity,
            imageUrl: links[quotedImagePath(item, order.user_id)] || primaryImage(product)
        };
    });

    const totalPaise = Number(order.total_paise);
    const registered = Boolean(issuer.gstin) && issuer.gstRate > 0;

    return {
        kind: "order",
        invoiceNumber,
        invoiceDate: order.placed_at || order.created_at,
        orderId: order.id,
        orderNumber: order.order_number,
        orderStatus: order.status,
        paymentMethod: payment?.payment_method || order.payment_method || "online",
        paymentId: payment?.razorpay_payment_id || "",
        paymentStatus: order.payment_status,
        currency: order.currency || "INR",
        seller: sellerOf(issuer),
        buyer: buyerOf(address, customer),
        placeOfSupply: address.state || "",
        items,
        subtotalPaise: Number(order.subtotal_paise),
        shippingPaise: Number(order.shipping_paise),
        discountPaise: Number(order.discount_paise),
        totalPaise,
        tax: registered ? taxBreakup(totalPaise, issuer.gstRate, issuer.state, address.state) : null,
        amountInWords: amountInWords(totalPaise),
        totalWeightGrams: items.reduce((sum, item) => sum + item.weightGrams, 0),
        shipment: shipment
            ? {
                courier: shipment.courier_metadata?.courier_name
                    || (shipment.courier_metadata?.delivery_mode === "self" ? "Own delivery" : shipment.courier_provider || ""),
                trackingNumber: shipment.tracking_number || shipment.awb_number || "",
                shippedAt: shipment.shipped_at,
                estimatedDeliveryAt: shipment.estimated_delivery_at || null,
                deliveredAt: shipment.delivered_at || null
            }
            : null
    };
};

const loadOrderInvoice = async (order) => {
    const items = order.order_items || [];
    const [issuer, products, customer, invoiceNumber, links] = await Promise.all([
        loadIssuer(),
        loadProducts(items.map((item) => item.product_id || quotedLine(item)?.productId)),
        loadCustomer(order.user_id),
        loadInvoiceNumber(order),
        signImages(items.map((item) => quotedImagePath(item, order.user_id)))
    ]);

    return buildInvoice(order, issuer, products, customer, invoiceNumber, links);
};

// Customer: their own order, once it is confirmed.
const getCustomerInvoice = async (supabase, userId, orderId) => {
    const { data, error } = await supabase
        .from("orders")
        .select(ORDER_COLUMNS)
        .eq("id", orderId)
        .eq("user_id", userId)
        .maybeSingle();

    if (error) throw new ApiError(500, "Unable to load the order");
    if (!data) throw new ApiError(404, "Order not found");
    if (!INVOICE_STATUSES.includes(data.status)) {
        throw new ApiError(400, data.status === "cancelled"
            ? "Cancelled orders have no bill."
            : "The bill is ready once the store confirms your order.");
    }

    return loadOrderInvoice(data);
};

// Seller: any order except cancelled ones (invoice and parcel label).
const getSellerInvoice = async (supabase, orderId) => {
    const { data, error } = await supabase
        .from("orders")
        .select(ORDER_COLUMNS)
        .eq("id", orderId)
        .maybeSingle();

    if (error) throw new ApiError(500, "Unable to load the order");
    if (!data) throw new ApiError(404, "Order not found");
    if (data.status === "cancelled") throw new ApiError(400, "Cancelled orders have no bill.");

    return loadOrderInvoice(data);
};

// ---------- custom print requests ----------

// The customer has agreed to the price.
const BILLED_REQUEST_STATUSES = ["approved", "in_progress", "completed"];
// The price has been sent to the customer.
const QUOTED_REQUEST_STATUSES = ["quoted", ...BILLED_REQUEST_STATUSES];
const ATTACHMENT_BUCKET = "service-attachments";
const PICTURE_LINK_SECONDS = 5 * 60;

const REQUEST_COLUMNS = `
    id, request_number, user_id, title, requirements, quoted_price_paise,
    status, quoted_at, submitted_at, created_at
`;

// Customers can write their own request rows, so a link is only made for
// this request's own picture, never for whatever path the row names.
const loadModelPicture = async (request) => {
    const path = modelPicturePath(request.user_id, request.id);
    if (request.requirements?.picturePath !== path) return null;

    const { data, error } = await supabaseAdmin.storage
        .from(ATTACHMENT_BUCKET)
        .createSignedUrl(path, PICTURE_LINK_SECONDS);

    // A bill without its picture is better than no bill.
    if (error) console.error("[INVOICE] Model picture not loaded:", error.message);
    return data?.signedUrl || null;
};

const loadDefaultAddress = async (client, userId) => {
    const { data, error } = await client
        .from("addresses")
        .select("full_name, phone, address_line1, address_line2, city, state, postal_code, country")
        .eq("user_id", userId)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (error) console.error("[INVOICE] Customer address not loaded:", error.code, error.message);
    return data || {};
};

// Photos, videos and documents sent along to show what is wanted: not parts to print.
const isReferenceFile = (file) => /\.(jpe?g|png|webp|pdf|zip|mp4|mov|webm)$/i.test(file?.name || "");

const withoutExtension = (name) => String(name || "").replace(/\.[A-Za-z0-9]{2,5}$/, "");

// The quotation (quotation: true) and the bill of a request are the same
// document, apart from the number and what the quotation adds.
const buildCustomInvoice = (request, issuer, { customer = {}, address = {}, product = null, products = {}, imageUrl = null, quotation = false, links = {} } = {}) => {
    const requirements = request.requirements || {};
    const bulk = requirements.bulk || null;
    const files = (Array.isArray(requirements.files) ? requirements.files : []).filter((file) => !isReferenceFile(file));
    const bulkItems = Array.isArray(bulk?.items) ? bulk.items : [];
    const totalPaise = Number(request.quoted_price_paise);
    const deliveryPaise = Math.min(totalPaise, Math.max(0, Number(requirements.quotation?.deliveryChargePaise) || 0));
    const printPaise = totalPaise - deliveryPaise;

    const parts = files.map((file) => ({
        name: withoutExtension(file.name),
        material: file.material || "",
        quantity: Number(file.quantity) || 1,
        weightGrams: (Number(file.weightGrams) || 0) * (Number(file.quantity) || 1),
        supportGrams: file.supportGrams == null ? null : Number(file.supportGrams) * (Number(file.quantity) || 1)
    }));
    // A total is only true when every file was weighed.
    const weightGrams = parts.length && parts.every((part) => part.weightGrams > 0)
        ? Math.round(parts.reduce((sum, part) => sum + part.weightGrams, 0) * 100) / 100
        : 0;
    const supportGrams = weightGrams && parts.every((part) => part.supportGrams !== null)
        ? Math.round(parts.reduce((sum, part) => sum + part.supportGrams, 0) * 100) / 100
        : null;
    // Quotations from before the percentage was kept with them use the default.
    const wastagePercent = Math.min(100, Math.max(0, Number(requirements.quotation?.wastagePercent ?? PRINT_PRICING.wastagePercent) || 0));
    const materials = [...new Set(parts.map((part) => part.material).filter(Boolean))];

    const title = request.title.replace(/^(3D print|Bulk order):\s*/i, "");
    // The customise page calls several files "3D print: 3 models".
    const name = bulkItems.length > 1
        ? bulkItems.map((item) => `${item.name} x ${item.quantity}`).join(", ")
        : bulkItems[0]?.name || (/^\d+ models$/.test(title) && parts.length ? parts.map((part) => part.name).join(", ") : title);
    // A bulk order of several products lists each of their materials once.
    const productMaterials = [...new Set((bulkItems.length ? bulkItems.map((item) => products[item.productId]) : [product])
        .filter(Boolean).map(productMaterial).filter(Boolean))].join(", ");
    const registered = Boolean(issuer.gstin) && issuer.gstRate > 0;
    const buyer = buyerOf(address, customer);
    const numberAs = (prefix) => invoiceNumberFor({
        order_number: request.request_number.replace(/^CR-/, ""),
        placed_at: request.quoted_at,
        created_at: request.submitted_at
    }, prefix);

    const lines = savedLines(request);
    const hasProducts = Boolean(bulk?.productId) || Boolean(lines?.some((line) => line.productId));
    // Part of the quoted price, not an addition to it, so only the quotation
    // says it. Products listed in the shop have a set price: no wastage.
    const wastageOf = (weight) => (quotation && !hasProducts && weight > 0 && wastagePercent > 0
        ? { wastagePercent, wastageGrams: Math.round(weight * wastagePercent) / 100 }
        : {});
    const quotedItems = lines?.map((line) => {
        const shopProduct = products[line.productId] || null;
        return {
            name: line.name,
            sku: "",
            material: line.material || "",
            hsn: String(specificationHsn(shopProduct?.specifications) || issuer.defaultHsn || ""),
            quantity: line.quantity,
            unitPaise: line.unitPaise,
            amountPaise: line.quantity * line.unitPaise,
            weightGrams: line.weightGrams || 0,
            supportGrams: null,
            ...wastageOf(line.weightGrams),
            imageUrl: links[line.imagePath] || (line.hideImage ? null : primaryImage(shopProduct)),
            parts: []
        };
    });

    return {
        kind: "custom",
        // Custom prints are priced by weight, anything else by the piece.
        rateBy: !lines || (!hasProducts && lines.every((line) => line.weightGrams > 0)) ? "gram" : "piece",
        // Same form as an order's: CR-261212-7K3QX -> BILL/JP/26-27/261212-7K3QX,
        // and QUO/JP/26-27/261212-7K3QX for the quotation.
        ...(quotation
            ? { quotationNumber: numberAs("QUO"), validUntil: requirements.quotation?.validUntil || null }
            : { invoiceNumber: numberAs("BILL") }),
        invoiceDate: request.quoted_at || request.submitted_at || request.created_at,
        requestId: request.id,
        orderNumber: request.request_number,
        orderStatus: request.status,
        // Custom prints are paid outside the website, so it can't say.
        paymentMethod: null,
        paymentStatus: null,
        currency: "INR",
        seller: sellerOf(issuer),
        buyer: {
            ...buyer,
            phone: bulk?.phone || buyer.phone,
            organisation: bulk?.companyName || buyer.organisation,
            gstin: bulk?.gstin || ""
        },
        placeOfSupply: address.state || "",
        requiredDate: requirements.requiredDate || null,
        ...(quotation && requirements.quotation?.terms ? { terms: requirements.quotation.terms } : {}),
        items: quotedItems || [{
            name,
            sku: "",
            material: materials.join(", ") || requirements.material || productMaterials,
            hsn: String(specificationHsn(product?.specifications) || issuer.defaultHsn || ""),
            quantity: parts.length
                ? parts.reduce((sum, part) => sum + part.quantity, 0)
                : Number(requirements.quantity) || 1,
            amountPaise: printPaise,
            weightGrams,
            supportGrams,
            ...wastageOf(weightGrams),
            // Bulk orders are for a shop product, so they show its photo.
            // Quotations from before they had lines have no picture.
            imageUrl: quotation ? null : imageUrl || primaryImage(product),
            parts
        }],
        subtotalPaise: printPaise,
        shippingPaise: deliveryPaise,
        discountPaise: 0,
        totalPaise,
        tax: registered ? taxBreakup(totalPaise, issuer.gstRate, issuer.state, address.state) : null,
        amountInWords: amountInWords(totalPaise),
        totalWeightGrams: quotedItems ? quotedItems.reduce((sum, item) => sum + item.weightGrams, 0) : weightGrams,
        shipment: null
    };
};

// The data of a request's document, whatever its status, and the products in it.
const buildRequestDocument = async (request, addressClient = supabaseAdmin, quotation = true) => {
    const productId = request.requirements?.bulk?.productId;
    const bulkItems = request.requirements?.bulk?.items;
    const [issuer, products, customer, address, imageUrl, links] = await Promise.all([
        loadIssuer(),
        loadProducts([
            productId,
            ...(Array.isArray(bulkItems) ? bulkItems.map((item) => item?.productId) : []),
            ...(savedLines(request) || []).map((line) => line.productId)
        ]),
        loadCustomer(request.user_id),
        loadDefaultAddress(addressClient, request.user_id),
        loadModelPicture(request),
        signImages(imagePathsOf(request))
    ]);

    return {
        document: buildCustomInvoice(request, issuer, { customer, address, product: products[productId] || null, products, imageUrl, quotation, links }),
        products: Object.fromEntries(Object.entries(products).map(([id, product]) => [id, { ...product, imageUrl: primaryImage(product) }]))
    };
};

const loadCustomInvoice = async (request, addressClient, quotation) => {
    if (!request) throw new ApiError(404, "Request not found");

    const statuses = quotation ? QUOTED_REQUEST_STATUSES : BILLED_REQUEST_STATUSES;
    if (!statuses.includes(request.status) || !(Number(request.quoted_price_paise) > 0)) {
        throw new ApiError(400, quotation
            ? "There is no quotation for this request yet."
            : "The bill is ready once the quotation is approved.");
    }

    return (await buildRequestDocument(request, addressClient, quotation)).document;
};

// Customer: the bill, or the quotation, of their own custom print request.
const getCustomerRequestInvoice = async (supabase, userId, requestId, { quotation = false } = {}) => {
    const { data, error } = await supabase
        .from("service_requests")
        .select(REQUEST_COLUMNS)
        .eq("id", requestId)
        .eq("user_id", userId)
        .maybeSingle();

    if (error) throw new ApiError(500, "Unable to load the request");
    return loadCustomInvoice(data, supabase, quotation);
};

// Seller: the same for any custom print request.
const getSellerRequestInvoice = async (supabase, requestId, { quotation = false } = {}) => {
    const { data, error } = await supabase
        .from("service_requests")
        .select(REQUEST_COLUMNS)
        .eq("id", requestId)
        .maybeSingle();

    if (error) throw new ApiError(500, "Unable to load the request");
    return loadCustomInvoice(data, supabaseAdmin, quotation);
};

module.exports = {
    INVOICE_STATUSES,
    numberToWords,
    amountInWords,
    taxBreakup,
    buildInvoice,
    getCustomerInvoice,
    getSellerInvoice,
    modelPicturePath,
    isReferenceFile,
    withoutExtension,
    productMaterial,
    buildCustomInvoice,
    buildRequestDocument,
    getCustomerRequestInvoice,
    getSellerRequestInvoice
};
