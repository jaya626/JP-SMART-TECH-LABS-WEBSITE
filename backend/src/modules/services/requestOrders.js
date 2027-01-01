// The order each custom request became, once its quotation was accepted and
// ordered: { requestId: { id, order_number, status } }. Cancelled orders and
// online checkouts that were never paid don't count.
const ordersOfRequests = async (supabase, requestIds) => {
    if (!requestIds.length) return {};

    const { data, error } = await supabase
        .from("order_items")
        .select("service_request_id, orders ( id, order_number, status, payment_method, payment_status )")
        .in("service_request_id", requestIds);

    // The lists are more useful without the order than not at all.
    if (error) console.error("[SERVICE REQUEST] Orders not loaded:", error.code, error.message);

    return Object.fromEntries((data || [])
        .filter(({ orders: order }) => order && order.status !== "cancelled"
            && !(order.payment_method === "online" && order.payment_status === "pending"))
        .map(({ service_request_id: id, orders: order }) =>
            [id, { id: order.id, order_number: order.order_number, status: order.status }]));
};

module.exports = { ordersOfRequests };
