const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { notifyOrderStatus, notifyRefund } = require("../../services/orderEmails");
const rpcError = require("../../utils/rpcError");
const { customizationItems } = require("../products/product-customization");
const { isOwnPath, signFiles, signDownload } = require("../cart/customization.files");
const { fail, requireRow, getProfilesByIds, isMissingTable, customerName } = require("./seller.helpers");

// Orders count as revenue once paid, unless cancelled. A refunded order
// stays in: its refund is subtracted separately, so leaving the sale out
// would count the refund twice.
const PAID_STATUSES = ["paid", "partially_refunded", "refunded"];

// Money that arrived, including payments refunded later.
const COLLECTED_STATUSES = ["captured", "partially_refunded", "refunded"];

const isRevenueOrder = (order) =>
    PAID_STATUSES.includes(order.payment_status) && order.status !== "cancelled";

// ==========================================
// ORDERS
// ==========================================

const ORDER_SELECT = `
    id, order_number, user_id, status, payment_status, currency,
    subtotal_paise, tax_paise, shipping_paise, discount_paise, total_paise,
    shipping_address, customer_notes, cancellation_reason, cancelled_at,
    placed_at, created_at, updated_at,
    order_items ( id, product_id, product_name, product_sku, material_name, quantity, unit_price_paise, line_total_paise, customization ),
    order_status_history ( id, previous_status, new_status, notes, changed_by, created_at ),
    shipments ( id, shipment_number, courier_provider, courier_metadata, tracking_number, awb_number, shipment_status, shipped_at, estimated_delivery_at, delivered_at, created_at ),
    payments ( id, razorpay_payment_id, amount_paise, payment_status, payment_method, paid_at )
`;

const withCustomers = async (orders) => {
    const profiles = await getProfilesByIds(orders.map((order) => order.user_id));

    return orders.map((order) => ({
        ...order,
        customer: {
            name: customerName(profiles[order.user_id], order.shipping_address?.full_name),
            email: profiles[order.user_id]?.email || null,
            phone: profiles[order.user_id]?.phone || order.shipping_address?.phone || null
        }
    }));
};

// orders.payment_method comes with migration 034; read it when it exists.
const ORDER_SELECT_WITH_METHOD = ORDER_SELECT.replace("payment_status, currency,", "payment_status, payment_method, currency,");

const selectOrders = async (build) => {
    let result = await build(ORDER_SELECT_WITH_METHOD);
    if (result.error?.code === "42703") result = await build(ORDER_SELECT);
    return result;
};

const listOrders = async (supabase) => {
    const { data, error } = await selectOrders((columns) => supabase
        .from("orders")
        .select(columns)
        .order("placed_at", { ascending: false })
        .limit(500));

    if (error) fail(error, "Unable to load orders");

    return withCustomers(data || []);
};

const getOrder = async (supabase, orderId) => {
    const { data, error } = await selectOrders((columns) => supabase
        .from("orders")
        .select(columns)
        .eq("id", orderId)
        .maybeSingle());

    if (error) fail(error, "Unable to load order");

    const [order] = await withCustomers([requireRow(data, "Order not found")]);
    return order;
};

// Viewing and download links (valid for one hour) for the photos and videos
// the customer sent with a personalised order.
const getOrderCustomizationFiles = async (supabase, orderId) => {
    const { data, error } = await supabase
        .from("orders")
        .select("id, user_id, order_items ( id, customization )")
        .eq("id", orderId)
        .maybeSingle();

    if (error) fail(error, "Unable to load the customer's files");
    const order = requireRow(data, "Order not found");

    const files = (order.order_items || []).flatMap((line) =>
        customizationItems(line.customization)
            .filter((item) => isOwnPath(order.user_id, item?.path))
            .map((item) => ({ ...item, order_item_id: line.id }))
    );

    const links = await signFiles(files.map((file) => file.path));

    return Promise.all(files.map(async (file) => ({
        order_item_id: file.order_item_id,
        field_id: file.field_id,
        url: links[file.path] || null,
        download_url: await signDownload(file.path, file.name)
    })));
};

// Allowed fulfilment steps.
const ORDER_TRANSITIONS = {
    pending: ["confirmed", "cancelled"],
    confirmed: ["processing", "cancelled"],
    processing: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: [],
    cancelled: []
};

const updateOrderStatus = async (supabase, userId, orderId, { status, note, cancellationReason, shipment }) => {
    const { data: existing, error: readError } = await supabase
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .maybeSingle();

    if (readError) fail(readError, "Unable to load order");
    const order = requireRow(existing, "Order not found");

    if (order.status === status) {
        throw new ApiError(400, `The order is already ${status}.`);
    }

    if (!(ORDER_TRANSITIONS[order.status] || []).includes(status)) {
        throw new ApiError(400, `A ${order.status} order cannot be marked ${status}.`);
    }

    // Cash on Delivery orders are paid at the door, so they can be confirmed unpaid.
    if (status === "confirmed" && order.payment_status !== "paid" && order.payment_method !== "cod") {
        throw new ApiError(400, "Only paid orders can be confirmed.");
    }

    if (status === "cancelled" && !cancellationReason) {
        throw new ApiError(400, "Give a reason for cancelling the order.");
    }

    // Own delivery (the default) needs no tracking number; a courier does.
    if (status === "shipped" && shipment?.courierProvider === "other" && !shipment?.trackingNumber) {
        throw new ApiError(400, "Add the courier tracking number to mark the order shipped.");
    }

    const changes = { status };
    if (status === "cancelled") {
        changes.cancellation_reason = cancellationReason;
        changes.cancelled_at = new Date().toISOString();
    }

    // Only move from the status we read, so two people cannot both change it.
    const { data: updated, error: updateError } = await supabase
        .from("orders")
        .update(changes)
        .eq("id", orderId)
        .eq("status", order.status)
        .select("id");

    if (updateError) fail(updateError, "Unable to update order status");
    if (!updated || updated.length === 0) {
        throw new ApiError(409, "The order was changed by someone else. Refresh and try again.");
    }

    const { error: historyError } = await supabase
        .from("order_status_history")
        .insert({
            order_id: orderId,
            previous_status: order.status,
            new_status: status,
            changed_by: userId,
            notes: note || cancellationReason || null
        });

    if (historyError) fail(historyError, "Order updated, but the status history could not be saved");

    if (status === "shipped") {
        await saveShipment(supabase, orderId, order.order_number, {
            courierProvider: "self",
            ...shipment,
            shipmentStatus: shipment?.courierProvider === "other" ? "in_transit" : "out_for_delivery",
            markShipped: true
        });
    }

    if (status === "delivered") {
        await supabase
            .from("shipments")
            .update({ shipment_status: "delivered", delivered_at: new Date().toISOString() })
            .eq("order_id", orderId)
            .neq("shipment_status", "delivered");
    }

    // Tell the customer (not awaited: an email problem never blocks the update).
    notifyOrderStatus(order.user_id, order, status, {
        shipment: status === "shipped" ? { courierProvider: "self", ...shipment } : shipment,
        reason: cancellationReason,
        // A paid order still has to be refunded; the email must say so.
        refundDue: ["paid", "partially_refunded"].includes(order.payment_status),
        refundPaise: order.payment_status === "paid" ? order.total_paise : null
    });

    return getOrder(supabase, orderId);
};

// Creates or updates the order's shipment (one shipment per order here).
const saveShipment = async (supabase, orderId, orderNumber, input) => {
    const { data: existing, error: readError } = await supabase
        .from("shipments")
        .select("id")
        .eq("order_id", orderId)
        .order("created_at", { ascending: true })
        .limit(1);

    if (readError) fail(readError, "Unable to load shipment");

    const row = {};
    // The database knows "shadowfax" and "other"; own delivery is stored as
    // "other" with delivery_mode "self" until a courier integration exists.
    if (input.courierProvider !== undefined) {
        const selfDelivery = input.courierProvider === "self";
        row.courier_provider = "other";
        row.courier_metadata = selfDelivery
            ? { delivery_mode: "self" }
            : { delivery_mode: "courier", courier_name: input.courierName || null };
    }
    if (input.trackingNumber !== undefined) row.tracking_number = input.trackingNumber || null;
    if (input.awbNumber !== undefined) row.awb_number = input.awbNumber || null;
    if (input.shipmentStatus !== undefined) row.shipment_status = input.shipmentStatus;
    if (input.estimatedDeliveryAt !== undefined) row.estimated_delivery_at = input.estimatedDeliveryAt || null;
    if (input.markShipped) row.shipped_at = new Date().toISOString();
    if (input.shipmentStatus === "delivered") row.delivered_at = new Date().toISOString();

    const query = existing && existing.length > 0
        ? supabase.from("shipments").update(row).eq("id", existing[0].id).select("*")
        : supabase.from("shipments").insert({
            ...row,
            order_id: orderId,
            shipment_number: `SHP-${orderNumber}`,
            courier_provider: row.courier_provider || "other"
        }).select("*");

    const { data, error } = await query;
    if (error) fail(error, "Unable to save shipment details");

    return requireRow(data, "Shipment not found");
};

const updateShipment = async (supabase, orderId, input) => {
    const { data: order, error } = await supabase
        .from("orders")
        .select("id, order_number")
        .eq("id", orderId)
        .maybeSingle();

    if (error) fail(error, "Unable to load order");
    requireRow(order, "Order not found");

    await saveShipment(supabase, orderId, order.order_number, input);
    return getOrder(supabase, orderId);
};

// ==========================================
// PAYMENTS
// ==========================================

const listPayments = async (supabase) => {
    const { data, error } = await supabase
        .from("payments")
        .select(`
            id, order_id, payment_provider, razorpay_order_id, razorpay_payment_id,
            amount_paise, currency, payment_status, payment_method, gateway_metadata,
            failure_reason, paid_at, created_at,
            orders ( id, order_number, user_id, total_paise, shipping_address ),
            refunds ( id, amount_paise, refund_status, refund_reason, requested_at, processed_at )
        `)
        .order("created_at", { ascending: false })
        .limit(1000);

    if (error) fail(error, "Unable to load payments");

    const profiles = await getProfilesByIds((data || []).map((payment) => payment.orders?.user_id));

    const payments = (data || []).map((payment) => {
        const metadata = payment.gateway_metadata || {};
        const profile = profiles[payment.orders?.user_id] || {};

        return {
            ...payment,
            // Razorpay's fee already includes the GST on it.
            fee_paise: Number(metadata.fee || 0),
            tax_on_fee_paise: Number(metadata.tax || 0),
            customer: {
                name: customerName(profile, payment.orders?.shipping_address?.full_name),
                email: profile.email || null
            }
        };
    });

    const captured = payments.filter((payment) => COLLECTED_STATUSES.includes(payment.payment_status));
    const sum = (rows, pick) => rows.reduce((total, row) => total + Number(pick(row) || 0), 0);
    const refunded = sum(payments.flatMap((payment) => payment.refunds || []).filter((refund) => refund.refund_status === "processed"), (refund) => refund.amount_paise);

    return {
        payments,
        summary: {
            collected_paise: sum(captured, (payment) => payment.amount_paise),
            fees_paise: sum(captured, (payment) => payment.fee_paise),
            refunded_paise: refunded,
            successful: captured.length,
            pending: payments.filter((payment) => ["created", "authorized"].includes(payment.payment_status)).length,
            failed: payments.filter((payment) => payment.payment_status === "failed").length
        }
    };
};

// ==========================================
// EXPENSES
// ==========================================

const listExpenses = async (supabase, { from, to } = {}) => {
    let query = supabase
        .from("business_expenses")
        .select("*")
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(2000);

    if (from) query = query.gte("expense_date", from);
    if (to) query = query.lte("expense_date", to);

    const { data, error } = await query;
    if (isMissingTable(error)) return [];
    if (error) fail(error, "Unable to load expenses");

    return data || [];
};

const toExpenseRow = (input) => {
    const map = {
        category: "category",
        description: "description",
        amountPaise: "amount_paise",
        expenseDate: "expense_date",
        paymentMethod: "payment_method",
        vendor: "vendor",
        notes: "notes"
    };

    const row = {};
    for (const [key, column] of Object.entries(map)) {
        if (input[key] !== undefined) row[column] = input[key] === "" ? null : input[key];
    }
    return row;
};

const createExpense = async (supabase, userId, input) => {
    const { data, error } = await supabase
        .from("business_expenses")
        .insert({ ...toExpenseRow(input), created_by: userId })
        .select("*")
        .single();

    if (error) fail(error, "Unable to save expense");
    return data;
};

const updateExpense = async (supabase, expenseId, input) => {
    const row = toExpenseRow(input);
    if (Object.keys(row).length === 0) throw new ApiError(400, "No expense changes were provided");

    const { data, error } = await supabase
        .from("business_expenses")
        .update(row)
        .eq("id", expenseId)
        .select("*");

    if (error) fail(error, "Unable to update expense");
    return requireRow(data, "Expense not found");
};

const deleteExpense = async (supabase, expenseId) => {
    const { data, error } = await supabase
        .from("business_expenses")
        .delete()
        .eq("id", expenseId)
        .select("id");

    if (error) fail(error, "Unable to delete expense");
    requireRow(data, "Expense not found");
    return { id: expenseId, deleted: true };
};

// ==========================================
// ANALYTICS
// ==========================================

// Reports follow the Indian calendar; the server's own clock runs in UTC.
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const INDIA = { timeZone: "Asia/Kolkata" };

// Midnight in India on the given date (month 0 = January; overflow is fine).
const indiaDate = (year, month, day = 1) => new Date(Date.UTC(year, month, day) - INDIA_OFFSET_MS);

const indiaParts = (date) => {
    const shifted = new Date(date.getTime() + INDIA_OFFSET_MS);
    return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth(), day: shifted.getUTCDate(), weekday: shifted.getUTCDay() };
};

const dateKey = (date) => new Date(date.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);

// Time buckets for the chosen period, oldest first.
const buildBuckets = (period, now = new Date()) => {
    const { year, month, day, weekday } = indiaParts(now);
    const buckets = [];

    if (period === "weekly") {
        // Last 12 weeks, weeks starting Monday.
        const monday = day - ((weekday + 6) % 7);

        for (let i = 11; i >= 0; i -= 1) {
            const from = indiaDate(year, month, monday - i * 7);
            const to = indiaDate(year, month, monday - i * 7 + 7);
            buckets.push({ label: from.toLocaleDateString("en-IN", { ...INDIA, day: "numeric", month: "short" }), from, to });
        }
    } else if (period === "yearly") {
        for (let i = 4; i >= 0; i -= 1) {
            buckets.push({ label: String(year - i), from: indiaDate(year - i, 0), to: indiaDate(year - i + 1, 0) });
        }
    } else {
        for (let i = 11; i >= 0; i -= 1) {
            const from = indiaDate(year, month - i);
            const to = indiaDate(year, month - i + 1);
            buckets.push({ label: from.toLocaleDateString("en-IN", { ...INDIA, month: "short", year: "2-digit" }), from, to });
        }
    }

    return buckets;
};

const findBucket = (buckets, date) =>
    buckets.find((bucket) => date >= bucket.from && date < bucket.to);

const INVENTORY_EXPENSE_CATEGORY = "Raw Materials";

// Catalogue with cost prices; cost_price_paise only exists after migration 033.
const loadCatalogueCosts = async () => {
    const run = (columns) => supabaseAdmin
        .from("products")
        .select(columns)
        .neq("status", "archived");

    let { data, error } = await run("id, name, sku, cost_price_paise, base_price_paise, sale_price_paise, status, categories ( name )");

    if (error?.code === "42703") {
        ({ data, error } = await run("id, name, sku, base_price_paise, sale_price_paise, status, categories ( name )"));
    }

    if (error) fail(error, "Unable to load products");
    return data || [];
};

// Money figures (all paise):
//   gross sales = item subtotals; net sales = gross - discounts - refunds
//   revenue     = net sales + shipping charged (tax is excluded: it is owed to the government)
//   gross profit = revenue - cost of goods; net profit = gross profit - operating expenses
const getAnalytics = async (supabase, { period = "monthly" } = {}) => {
    const buckets = buildBuckets(period);
    const rangeStart = buckets[0].from;
    const rangeEnd = buckets[buckets.length - 1].to;

    const { data: orders, error: orderError } = await supabase
        .from("orders")
        .select(`
            id, order_number, status, payment_status, subtotal_paise, shipping_paise, tax_paise,
            discount_paise, total_paise, placed_at,
            order_items ( product_id, product_name, quantity, line_total_paise )
        `)
        .gte("placed_at", rangeStart.toISOString())
        .lt("placed_at", rangeEnd.toISOString())
        .limit(5000);

    if (orderError) fail(orderError, "Unable to load sales data");

    const { data: refundRows, error: refundError } = await supabase
        .from("refunds")
        .select("id, amount_paise, refund_status, refund_reason, requested_at, processed_at, payments ( order_id, payment_method, orders ( order_number, placed_at, status ) )")
        .eq("refund_status", "processed")
        .gte("processed_at", rangeStart.toISOString())
        .lt("processed_at", rangeEnd.toISOString())
        .limit(2000);

    if (refundError) fail(refundError, "Unable to load refunds");

    const expenses = await listExpenses(supabase, { from: dateKey(rangeStart), to: dateKey(new Date(rangeEnd.getTime() - 1)) });
    const products = await loadCatalogueCosts();

    const productMap = Object.fromEntries(products.map((product) => [product.id, product]));

    const series = buckets.map((bucket) => ({
        label: bucket.label,
        revenue_paise: 0,
        cost_paise: 0,
        expenses_paise: 0,
        refunds_paise: 0,
        orders: 0
    }));

    const totals = {
        gross_sales_paise: 0,
        discount_paise: 0,
        shipping_paise: 0,
        tax_paise: 0,
        refunds_paise: 0,
        cost_paise: 0,
        expenses_paise: 0,
        orders: 0,
        units: 0
    };

    const performance = {};
    const sales = [];
    let missingCostUnits = 0;

    for (const order of orders || []) {
        if (!isRevenueOrder(order)) continue;

        const index = buckets.indexOf(findBucket(buckets, new Date(order.placed_at)));
        if (index < 0) continue;

        const revenue = Number(order.subtotal_paise) - Number(order.discount_paise) + Number(order.shipping_paise);
        series[index].revenue_paise += revenue;
        series[index].orders += 1;

        totals.gross_sales_paise += Number(order.subtotal_paise);
        totals.discount_paise += Number(order.discount_paise);
        totals.shipping_paise += Number(order.shipping_paise);
        totals.tax_paise += Number(order.tax_paise);
        totals.orders += 1;

        let orderUnits = 0;

        for (const item of order.order_items || []) {
            const product = productMap[item.product_id];
            const unitCost = product?.cost_price_paise;
            const quantity = Number(item.quantity);
            orderUnits += quantity;

            if (unitCost == null) missingCostUnits += quantity;
            const cost = Number(unitCost || 0) * quantity;
            series[index].cost_paise += cost;
            totals.cost_paise += cost;

            const key = item.product_id || item.product_name;
            performance[key] ??= {
                product_id: item.product_id,
                name: product?.name || item.product_name,
                sku: product?.sku || null,
                category: product?.categories?.name || null,
                units: 0,
                revenue_paise: 0,
                cost_paise: 0,
                cost_known: unitCost != null
            };
            performance[key].units += quantity;
            performance[key].revenue_paise += Number(item.line_total_paise);
            performance[key].cost_paise += cost;
        }

        totals.units += orderUnits;

        sales.push({
            order_id: order.id,
            order_number: order.order_number,
            placed_at: order.placed_at,
            status: order.status,
            units: orderUnits,
            subtotal_paise: Number(order.subtotal_paise),
            discount_paise: Number(order.discount_paise),
            shipping_paise: Number(order.shipping_paise),
            tax_paise: Number(order.tax_paise),
            total_paise: Number(order.total_paise)
        });
    }

    const refunds = (refundRows || []).map((refund) => ({
        id: refund.id,
        order_number: refund.payments?.orders?.order_number || null,
        order_date: refund.payments?.orders?.placed_at || null,
        payment_method: refund.payments?.payment_method || null,
        amount_paise: Number(refund.amount_paise),
        reason: refund.refund_reason,
        requested_at: refund.requested_at,
        processed_at: refund.processed_at
    }));

    // A cancelled order never counted as a sale, so its refund is listed but
    // not subtracted.
    const saleRefunds = refunds.filter((refund, index) => refundRows[index].payments?.orders?.status !== "cancelled");

    for (const refund of saleRefunds) {
        const index = buckets.indexOf(findBucket(buckets, new Date(refund.processed_at)));
        if (index >= 0) series[index].refunds_paise += refund.amount_paise;
        totals.refunds_paise += refund.amount_paise;
    }

    const expenseByCategory = {};
    for (const expense of expenses) {
        const index = buckets.indexOf(findBucket(buckets, new Date(`${expense.expense_date}T00:00:00+05:30`)));
        if (index >= 0) series[index].expenses_paise += Number(expense.amount_paise);
        totals.expenses_paise += Number(expense.amount_paise);
        expenseByCategory[expense.category] = (expenseByCategory[expense.category] || 0) + Number(expense.amount_paise);
    }

    // Refunds reduce the period they were paid in.
    for (const row of series) row.revenue_paise -= row.refunds_paise;

    totals.net_sales_paise = totals.gross_sales_paise - totals.discount_paise - totals.refunds_paise;
    totals.revenue_paise = totals.net_sales_paise + totals.shipping_paise;
    totals.gross_profit_paise = totals.revenue_paise - totals.cost_paise;
    // Raw material purchases become stock; their cost is counted through cost
    // of goods when sold, so only operating expenses reduce net profit.
    totals.inventory_purchases_paise = expenseByCategory[INVENTORY_EXPENSE_CATEGORY] || 0;
    totals.operating_expenses_paise = totals.expenses_paise - totals.inventory_purchases_paise;
    totals.net_profit_paise = totals.gross_profit_paise - totals.operating_expenses_paise;
    totals.average_order_paise = totals.orders ? Math.round((totals.revenue_paise + totals.refunds_paise) / totals.orders) : 0;

    return {
        period,
        range: { from: rangeStart.toISOString(), to: rangeEnd.toISOString() },
        cost_prices_available: products.length === 0 || "cost_price_paise" in products[0],
        series,
        totals,
        missing_cost_units: missingCostUnits,
        products: Object.values(performance).sort((a, b) => b.revenue_paise - a.revenue_paise),
        catalogue: products.map((product) => ({
            id: product.id,
            name: product.name,
            sku: product.sku,
            category: product.categories?.name || null,
            price_paise: Number(product.sale_price_paise ?? product.base_price_paise),
            cost_price_paise: product.cost_price_paise ?? null
        })),
        sales,
        refunds,
        expenses,
        expense_by_category: Object.entries(expenseByCategory)
            .map(([category, amount_paise]) => ({ category, amount_paise }))
            .sort((a, b) => b.amount_paise - a.amount_paise)
    };
};

// ==========================================
// DASHBOARD
// ==========================================

const countRows = async (supabase, table, apply) => {
    let query = supabase.from(table).select("*", { count: "exact", head: true });
    if (apply) query = apply(query);
    const { count, error } = await query;
    if (error) fail(error, `Unable to count ${table}`);
    return count || 0;
};

const getDashboard = async (supabase) => {
    const now = new Date();
    const yearAgo = buildBuckets("monthly", now)[0].from;

    const [{ data: orders, error: orderError }, inventory, catalogue] = await Promise.all([
        supabase
            .from("orders")
            .select("id, order_number, user_id, status, payment_status, subtotal_paise, discount_paise, shipping_paise, total_paise, shipping_address, placed_at, order_items ( quantity )")
            .gte("placed_at", yearAgo.toISOString())
            .order("placed_at", { ascending: false })
            .limit(5000),
        supabase
            .from("inventory")
            .select("product_id, quantity_on_hand, quantity_reserved, low_stock_threshold, track_inventory"),
        supabaseAdmin.from("products").select("id, name, sku, status")
    ]);

    if (orderError) fail(orderError, "Unable to load orders");
    if (inventory.error) fail(inventory.error, "Unable to load stock levels");
    if (catalogue.error) fail(catalogue.error, "Unable to load products");

    const [newMessages, pendingReviews, openRequests, activeCoupons] = await Promise.all([
        countRows(supabase, "contact_messages", (query) => query.eq("status", "new")),
        countRows(supabase, "product_reviews", (query) => query.eq("status", "pending")),
        countRows(supabase, "service_requests", (query) => query.in("status", ["submitted", "under_review", "quoted", "approved", "in_progress"])),
        countRows(supabase, "coupons", (query) => query.eq("is_active", true))
    ]);

    const products = catalogue.data || [];
    const productMap = Object.fromEntries(products.map((product) => [product.id, product]));
    const stockMap = Object.fromEntries((inventory.data || []).map((row) => [row.product_id, row]));

    const sellable = products.filter((product) => product.status === "active");
    const lowStock = sellable
        .map((product) => {
            const row = stockMap[product.id];
            const available = row ? row.quantity_on_hand - row.quantity_reserved : 0;
            return {
                id: product.id,
                name: product.name,
                sku: product.sku,
                available,
                threshold: row?.low_stock_threshold ?? 5,
                tracked: row ? row.track_inventory : true,
                has_record: Boolean(row)
            };
        })
        .filter((item) => item.tracked && item.available <= item.threshold)
        .sort((a, b) => a.available - b.available);

    // Monthly revenue for the last 12 months.
    const months = buildBuckets("monthly", now);
    // orders = paid orders (revenue); placed = every order placed, paid or not.
    const revenueByMonth = months.map((month) => ({ label: month.label, revenue_paise: 0, orders: 0, placed: 0 }));

    for (const order of orders || []) {
        if (order.status !== "cancelled") {
            const placedIndex = months.indexOf(findBucket(months, new Date(order.placed_at)));
            if (placedIndex >= 0) revenueByMonth[placedIndex].placed += 1;
        }
        if (!isRevenueOrder(order)) continue;
        const index = months.indexOf(findBucket(months, new Date(order.placed_at)));
        if (index >= 0) {
            // Same revenue definition as analytics: excludes tax.
            revenueByMonth[index].revenue_paise +=
                Number(order.subtotal_paise) - Number(order.discount_paise) + Number(order.shipping_paise);
            revenueByMonth[index].orders += 1;
        }
    }

    const thisMonth = revenueByMonth[revenueByMonth.length - 1];
    const lastMonth = revenueByMonth[revenueByMonth.length - 2];

    const statusCounts = {};
    for (const order of orders || []) {
        statusCounts[order.status] = (statusCounts[order.status] || 0) + 1;
    }

    const recent = await withCustomers((orders || []).slice(0, 6));

    return {
        revenue: {
            this_month_paise: thisMonth.revenue_paise,
            last_month_paise: lastMonth.revenue_paise,
            last_12_months_paise: revenueByMonth.reduce((sum, month) => sum + month.revenue_paise, 0),
            by_month: revenueByMonth
        },
        orders: {
            total: (orders || []).length,
            // Every order placed this month (cash on delivery ones are not paid yet).
            this_month: thisMonth.placed,
            last_month: lastMonth.placed,
            paid_this_month: thisMonth.orders,
            by_status: statusCounts,
            awaiting_action: (statusCounts.pending || 0) + (statusCounts.confirmed || 0) + (statusCounts.processing || 0)
        },
        products: {
            total: products.filter((product) => product.status !== "archived").length,
            active: sellable.length,
            draft: products.filter((product) => product.status === "draft").length,
            without_stock_record: sellable.filter((product) => !stockMap[product.id]).length
        },
        low_stock: lowStock.slice(0, 8),
        low_stock_count: lowStock.length,
        attention: {
            new_messages: newMessages,
            pending_reviews: pendingReviews,
            open_custom_requests: openRequests,
            active_coupons: activeCoupons
        },
        recent_orders: recent.map((order) => ({
            id: order.id,
            order_number: order.order_number,
            customer: order.customer.name,
            status: order.status,
            payment_status: order.payment_status,
            total_paise: order.total_paise,
            items: (order.order_items || []).reduce((sum, item) => sum + Number(item.quantity), 0),
            placed_at: order.placed_at
        })),
        product_names: Object.fromEntries(Object.entries(productMap).map(([id, product]) => [id, product.name]))
    };
};

// ==========================================
// REFUND AN ONLINE PAYMENT (migration 035)
// Razorpay sends the money back; the database records it and updates the
// payment and order. Before Razorpay is called, the database is asked to
// validate a zero refund, which fails safely and proves migration 035 is
// applied, so a refund can never be issued without being recorded.
// ==========================================

const ACTIVE_REFUND = ["processing", "processed"];

const refundOrder = async (supabase, orderId, { amountPaise, reason } = {}) => {
    // Required lazily: checkout pulls in the Razorpay SDK.
    const checkout = require("../checkout/checkout.service");

    if (!checkout.isRazorpayConfigured()) {
        throw new ApiError(400, "Online refunds need the Razorpay keys to be set on the server.");
    }

    const { data: order, error: orderError } = await supabase
        .from("orders")
        .select("id, order_number, user_id, payment_status")
        .eq("id", orderId)
        .maybeSingle();

    if (orderError) fail(orderError, "Unable to load order");
    requireRow(order, "Order not found");

    const { data: payments, error: paymentError } = await supabase
        .from("payments")
        .select("id, razorpay_payment_id, amount_paise, payment_status, refunds ( amount_paise, refund_status )")
        .eq("order_id", orderId)
        .in("payment_status", ["captured", "partially_refunded"])
        .order("paid_at", { ascending: false })
        .limit(1);

    if (paymentError) fail(paymentError, "Unable to load the payment");

    const payment = payments?.[0];

    if (!payment?.razorpay_payment_id) {
        throw new ApiError(400, "This order has no captured online payment to refund.");
    }

    const alreadyRefunded = (payment.refunds || [])
        .filter((refund) => ACTIVE_REFUND.includes(refund.refund_status))
        .reduce((total, refund) => total + Number(refund.amount_paise || 0), 0);
    const remaining = Number(payment.amount_paise) - alreadyRefunded;
    const amount = amountPaise ? Number(amountPaise) : remaining;

    if (remaining <= 0) {
        throw new ApiError(400, "This payment has already been fully refunded.");
    }

    if (!Number.isInteger(amount) || amount <= 0 || amount > remaining) {
        throw new ApiError(400, `You can refund up to ${remaining} paise on this order.`);
    }

    // Safe check that the database can record the refund.
    const { error: probeError } = await supabase.rpc("seller_record_refund", {
        p_order_id: orderId,
        p_amount_paise: 0,
        p_reason: null,
        p_razorpay_refund_id: null,
        p_refund_status: "processed",
        p_gateway_metadata: {}
    });

    if (probeError && probeError.code !== "P0001") {
        throw rpcError(probeError, "Unable to refund", "035");
    }

    let gatewayRefund;
    try {
        gatewayRefund = await checkout.razorpay().payments.refund(payment.razorpay_payment_id, {
            amount,
            notes: { order_number: order.order_number, reason: (reason || "").slice(0, 200) }
        });
    } catch (gatewayError) {
        const description = gatewayError?.error?.description || gatewayError?.message;
        console.error("[REFUND] Razorpay refund failed:", description);
        throw new ApiError(502, `Razorpay could not process the refund${description ? `: ${description}` : "."}`);
    }

    const { data: recorded, error: recordError } = await supabase.rpc("seller_record_refund", {
        p_order_id: orderId,
        p_amount_paise: amount,
        p_reason: reason || null,
        p_razorpay_refund_id: gatewayRefund.id,
        p_refund_status: gatewayRefund.status === "processed" ? "processed" : "processing",
        p_gateway_metadata: { speed: gatewayRefund.speed_processed || null, status: gatewayRefund.status || null }
    });

    if (recordError) {
        console.error("[REFUND] Issued at Razorpay but not recorded:", gatewayRefund.id, recordError.code, recordError.message);
        throw new ApiError(
            500,
            `The refund was sent by Razorpay (ID ${gatewayRefund.id}) but could not be saved here. Please note this ID.`
        );
    }

    notifyRefund(order.user_id, order, amount);

    return { ...recorded, razorpay_refund_id: gatewayRefund.id };
};

module.exports = {
    refundOrder,
    ORDER_TRANSITIONS,
    listOrders,
    getOrder,
    getOrderCustomizationFiles,
    updateOrderStatus,
    updateShipment,
    listPayments,
    listExpenses,
    createExpense,
    updateExpense,
    deleteExpense,
    getAnalytics,
    getDashboard,
    buildBuckets
};
