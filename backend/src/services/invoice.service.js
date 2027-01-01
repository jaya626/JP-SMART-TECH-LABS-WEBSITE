const { supabaseAdmin } = require("../database/supabase");
const ApiError = require("../utils/ApiError");
const { withImageUrls } = require("../modules/products/product-image.service");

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
    order_items ( id, product_id, product_name, product_sku, material_name, quantity, unit_price_paise, line_total_paise ),
    shipments ( courier_provider, courier_metadata, tracking_number, awb_number, shipped_at, estimated_delivery_at, delivered_at )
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

// Order JP270101-48213 -> INV/JP/26-27/270101-48213. The same rule as the
// database (migration 046), which saves the number when an order is confirmed.
const invoiceNumberFor = (order) => {
    // Shifted to India time, then read as UTC.
    const date = new Date(new Date(order.placed_at || order.created_at).getTime() + 5.5 * 60 * 60 * 1000);
    // The Indian financial year starts on 1 April.
    const start = date.getUTCFullYear() - (date.getUTCMonth() < 3 ? 1 : 0);
    const year = [start, start + 1].map((value) => String(value % 100).padStart(2, "0")).join("-");
    return `INV/JP/${year}/${order.order_number.replace(/^JP-?/, "")}`;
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

// HSN codes, weights and photos from the products.
const loadProducts = async (productIds) => {
    const ids = [...new Set(productIds.filter(Boolean))];
    if (ids.length === 0) return {};

    const { data } = await supabaseAdmin
        .from("products")
        .select("id, specifications, weight_grams, product_images ( storage_path, is_primary, sort_order )")
        .in("id", ids);

    return Object.fromEntries((data || []).map((row) => [row.id, row]));
};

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
    addressLine1: address.address_line1 || "",
    addressLine2: address.address_line2 || "",
    city: address.city || "",
    state: address.state || "",
    pincode: address.postal_code || "",
    country: address.country || "India"
});

const buildInvoice = (order, issuer, products, customer = {}, invoiceNumber = invoiceNumberFor(order)) => {
    const address = order.shipping_address || {};
    const shipment = (order.shipments || [])[0] || null;
    const items = (order.order_items || []).map((item) => {
        const product = products[item.product_id] || {};
        return {
            name: item.product_name,
            sku: item.product_sku || "",
            material: item.material_name || "",
            hsn: String(specificationHsn(product.specifications) || issuer.defaultHsn || ""),
            quantity: item.quantity,
            unitPaise: Number(item.unit_price_paise),
            amountPaise: Number(item.line_total_paise),
            weightGrams: (Number(product.weight_grams) || 0) * item.quantity,
            imageUrl: primaryImage(product)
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
        paymentMethod: order.payment_method || "online",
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
            ? "Cancelled orders have no invoice."
            : "The invoice is ready once the store confirms your order.");
    }

    const [issuer, products, invoiceNumber] = await Promise.all([
        loadIssuer(),
        loadProducts((data.order_items || []).map((item) => item.product_id)),
        loadInvoiceNumber(data)
    ]);

    return buildInvoice(data, issuer, products, {}, invoiceNumber);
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
    if (data.status === "cancelled") throw new ApiError(400, "Cancelled orders have no invoice.");

    const [issuer, products, profile, invoiceNumber] = await Promise.all([
        loadIssuer(),
        loadProducts((data.order_items || []).map((item) => item.product_id)),
        supabaseAdmin.from("profiles").select("full_name, email, phone").eq("id", data.user_id).maybeSingle(),
        loadInvoiceNumber(data)
    ]);

    const customer = profile?.data
        ? { name: profile.data.full_name, email: profile.data.email, phone: profile.data.phone }
        : {};

    return buildInvoice(data, issuer, products, customer, invoiceNumber);
};

// ---------- custom print requests ----------

// The customer has agreed to the price.
const BILLED_REQUEST_STATUSES = ["approved", "in_progress", "completed"];
const ATTACHMENT_BUCKET = "service-attachments";
const PICTURE_LINK_SECONDS = 5 * 60;

const REQUEST_COLUMNS = `
    id, request_number, user_id, title, requirements, quoted_price_paise,
    status, quoted_at, submitted_at, created_at
`;

// Where the customise page's picture of a request's models is kept.
const modelPicturePath = (userId, requestId) => `${userId}/${requestId}/model-picture.jpg`;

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

const withoutExtension = (name) => String(name || "").replace(/\.[A-Za-z0-9]{2,4}$/, "");

const buildCustomInvoice = (request, issuer, { customer = {}, address = {}, product = null, imageUrl = null } = {}) => {
    const requirements = request.requirements || {};
    const bulk = requirements.bulk || null;
    const files = Array.isArray(requirements.files) ? requirements.files : [];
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
    const materials = [...new Set(parts.map((part) => part.material).filter(Boolean))];

    const title = request.title.replace(/^3D print:\s*/i, "");
    // The customise page calls several files "3D print: 3 models".
    const name = /^\d+ models$/.test(title) && parts.length ? parts.map((part) => part.name).join(", ") : title;
    const registered = Boolean(issuer.gstin) && issuer.gstRate > 0;
    const buyer = buyerOf(address, customer);

    return {
        kind: "custom",
        invoiceNumber: invoiceNumberFor({ order_number: request.request_number, placed_at: request.quoted_at, created_at: request.submitted_at }),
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
            organisation: bulk?.companyName || "",
            gstin: bulk?.gstin || ""
        },
        placeOfSupply: address.state || "",
        requiredDate: requirements.requiredDate || null,
        items: [{
            name,
            sku: "",
            material: materials.join(", ") || requirements.material || "",
            hsn: String(specificationHsn(product?.specifications) || issuer.defaultHsn || ""),
            quantity: parts.length
                ? parts.reduce((sum, part) => sum + part.quantity, 0)
                : Number(requirements.quantity) || 1,
            amountPaise: printPaise,
            weightGrams,
            supportGrams,
            // Bulk orders are for a shop product, so they show its photo.
            imageUrl: imageUrl || primaryImage(product),
            parts
        }],
        subtotalPaise: printPaise,
        shippingPaise: deliveryPaise,
        discountPaise: 0,
        totalPaise,
        tax: registered ? taxBreakup(totalPaise, issuer.gstRate, issuer.state, address.state) : null,
        amountInWords: amountInWords(totalPaise),
        totalWeightGrams: weightGrams,
        shipment: null
    };
};

const loadCustomInvoice = async (request, addressClient) => {
    if (!request) throw new ApiError(404, "Request not found");
    if (!BILLED_REQUEST_STATUSES.includes(request.status) || !(Number(request.quoted_price_paise) > 0)) {
        throw new ApiError(400, "The bill is ready once the quotation is approved.");
    }

    const productId = request.requirements?.bulk?.productId;
    const [issuer, products, profile, address, imageUrl] = await Promise.all([
        loadIssuer(),
        loadProducts([productId]),
        supabaseAdmin.from("profiles").select("full_name, email, phone").eq("id", request.user_id).maybeSingle(),
        loadDefaultAddress(addressClient, request.user_id),
        loadModelPicture(request)
    ]);

    const customer = profile?.data
        ? { name: profile.data.full_name, email: profile.data.email, phone: profile.data.phone }
        : {};

    return buildCustomInvoice(request, issuer, { customer, address, product: products[productId] || null, imageUrl });
};

// Customer: their own custom print request.
const getCustomerRequestInvoice = async (supabase, userId, requestId) => {
    const { data, error } = await supabase
        .from("service_requests")
        .select(REQUEST_COLUMNS)
        .eq("id", requestId)
        .eq("user_id", userId)
        .maybeSingle();

    if (error) throw new ApiError(500, "Unable to load the request");
    return loadCustomInvoice(data, supabase);
};

// Seller: any custom print request.
const getSellerRequestInvoice = async (supabase, requestId) => {
    const { data, error } = await supabase
        .from("service_requests")
        .select(REQUEST_COLUMNS)
        .eq("id", requestId)
        .maybeSingle();

    if (error) throw new ApiError(500, "Unable to load the request");
    return loadCustomInvoice(data, supabaseAdmin);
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
    buildCustomInvoice,
    getCustomerRequestInvoice,
    getSellerRequestInvoice
};
