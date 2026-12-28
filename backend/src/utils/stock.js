const { supabaseAdmin } = require("../database/supabase");

// Units that can still be ordered: { productId: number }. Products without
// stock tracking are left out (no limit). Read with the service role, as
// customers cannot open the inventory table. A problem means "no limit
// known": checkout still checks the stock.
const getAvailableStock = async (productIds) => {
    const ids = [...new Set((productIds || []).filter(Boolean))];
    if (ids.length === 0) return {};

    const { data, error } = await supabaseAdmin
        .from("inventory")
        .select("product_id, quantity_on_hand, quantity_reserved")
        .in("product_id", ids)
        .eq("track_inventory", true);

    if (error) {
        console.error("[STOCK] Not loaded:", error.code, error.message);
        return {};
    }

    return Object.fromEntries((data || []).map((row) => [
        row.product_id,
        Math.max(0, Number(row.quantity_on_hand) - Number(row.quantity_reserved))
    ]));
};

module.exports = { getAvailableStock };
