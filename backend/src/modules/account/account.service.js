const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const rpcError = require("../../utils/rpcError");
const { notifyOrderStatus, notifyStoreOfCancellation } = require("../../services/orderEmails");

const PROFILE_COLUMNS =
    "id, full_name, email, phone, role, avatar_url, is_active, created_at, updated_at";

// The organisation comes with migration 051; before it, profiles load without.
const withOrganisation = async (run) => {
    const result = await run(`${PROFILE_COLUMNS}, organisation`);
    const missing = ["42703", "PGRST204"].includes(result.error?.code);
    return missing ? { ...(await run(PROFILE_COLUMNS)), organisationMissing: true } : result;
};

const ADDRESS_COLUMNS =
    "id, address_type, full_name, phone, address_line1, address_line2, " +
    "landmark, city, state, postal_code, country, is_default, created_at, updated_at";

const COORDINATE_COLUMNS = ", latitude, longitude";

// PostgREST reports a column that does not exist (migration 032 not applied).
const isMissingCoordinateColumn = (error) =>
    Boolean(
        error &&
        (error.code === "PGRST204" || error.code === "42703") &&
        /latitude|longitude/.test(error.message || "")
    );

// ==========================================
// PROFILE
// ==========================================

const getProfile = async (userId) => {
    const { data, error } = await withOrganisation((columns) => supabaseAdmin
        .from("profiles")
        .select(columns)
        .eq("id", userId)
        .maybeSingle());

    if (error) {
        throw new ApiError(500, "Unable to load your profile");
    }

    if (!data) {
        throw new ApiError(404, "Profile not found");
    }

    return data;
};

// Only the name, phone and organisation can be changed here. Email is the
// login identity and role/is_active are managed by staff.
// organisation: undefined leaves it as it is, empty removes it.
const updateProfile = async (userId, { fullName, phone, organisation }) => {
    const { data, error, organisationMissing } = await withOrganisation((columns) => supabaseAdmin
        .from("profiles")
        .update({
            full_name: fullName,
            phone,
            ...(organisation !== undefined && columns.includes("organisation") ? { organisation: organisation || null } : {})
        })
        .eq("id", userId)
        .select(columns)
        .maybeSingle());

    if (error) {
        throw new ApiError(500, "Unable to update your profile");
    }

    if (organisationMissing && organisation) {
        console.error("[PROFILE] Organisation not saved: run migration 051.");
        throw new ApiError(503, "Your organisation can't be saved yet. Your other details were saved.");
    }

    if (!data) {
        throw new ApiError(404, "Profile not found");
    }

    return data;
};

// ==========================================
// ADDRESSES (user client: RLS limits rows to the owner)
// ==========================================

const toAddressRow = (input) => {
    const map = {
        addressType: "address_type",
        fullName: "full_name",
        phone: "phone",
        addressLine1: "address_line1",
        addressLine2: "address_line2",
        landmark: "landmark",
        city: "city",
        state: "state",
        postalCode: "postal_code",
        isDefault: "is_default",
        latitude: "latitude",
        longitude: "longitude"
    };

    const row = {};

    for (const [key, column] of Object.entries(map)) {
        if (input[key] !== undefined) {
            row[column] = input[key] === "" ? null : input[key];
        }
    }

    return row;
};

const withoutCoordinates = ({ latitude, longitude, ...row }) => row;

// Runs a write, retrying without coordinates if the columns do not exist yet.
const writeAddress = async (run, row) => {
    let result = await run(row, ADDRESS_COLUMNS + COORDINATE_COLUMNS);

    if (isMissingCoordinateColumn(result.error)) {
        result = await run(withoutCoordinates(row), ADDRESS_COLUMNS);

        if (result.data) {
            result.data = { ...result.data, coordinates_saved: false };
        }
    }

    return result;
};

const listAddresses = async (supabase, userId) => {
    let result = await supabase
        .from("addresses")
        .select(ADDRESS_COLUMNS + COORDINATE_COLUMNS)
        .eq("user_id", userId)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false });

    if (isMissingCoordinateColumn(result.error)) {
        result = await supabase
            .from("addresses")
            .select(ADDRESS_COLUMNS)
            .eq("user_id", userId)
            .order("is_default", { ascending: false })
            .order("created_at", { ascending: false });
    }

    if (result.error) {
        throw new ApiError(500, "Unable to load your addresses");
    }

    return result.data || [];
};

const clearDefault = async (supabase, userId, exceptId = null) => {
    let query = supabase
        .from("addresses")
        .update({ is_default: false })
        .eq("user_id", userId)
        .eq("is_default", true);

    if (exceptId) {
        query = query.neq("id", exceptId);
    }

    const { error } = await query;

    if (error) {
        throw new ApiError(500, "Unable to update your default address");
    }
};

const createAddress = async (supabase, userId, input) => {
    const { count, error: countError } = await supabase
        .from("addresses")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);

    if (countError) {
        throw new ApiError(500, "Unable to save your address");
    }

    if (count >= 20) {
        throw new ApiError(400, "You can save up to 20 addresses");
    }

    // The first address is always the default.
    const isDefault = count === 0 ? true : Boolean(input.isDefault);

    if (isDefault && count > 0) {
        await clearDefault(supabase, userId);
    }

    const row = {
        ...toAddressRow(input),
        user_id: userId,
        is_default: isDefault
    };

    const { data, error } = await writeAddress(
        (values, columns) =>
            supabase.from("addresses").insert(values).select(columns).single(),
        row
    );

    if (error) {
        throw new ApiError(500, "Unable to save your address");
    }

    return data;
};

const findOwnAddress = async (supabase, userId, addressId) => {
    const { data, error } = await supabase
        .from("addresses")
        .select("id, is_default")
        .eq("id", addressId)
        .eq("user_id", userId)
        .maybeSingle();

    if (error) {
        throw new ApiError(500, "Unable to load the address");
    }

    if (!data) {
        throw new ApiError(404, "Address not found");
    }

    return data;
};

const updateAddress = async (supabase, userId, addressId, input) => {
    const existing = await findOwnAddress(supabase, userId, addressId);

    const row = toAddressRow(input);

    // The default address cannot be un-set directly; choose another instead.
    if (existing.is_default && row.is_default === false) {
        delete row.is_default;
    }

    if (row.is_default === true && !existing.is_default) {
        await clearDefault(supabase, userId, addressId);
    }

    if (Object.keys(row).length === 0) {
        throw new ApiError(400, "No address changes were provided");
    }

    const { data, error } = await writeAddress(
        (values, columns) =>
            supabase
                .from("addresses")
                .update(values)
                .eq("id", addressId)
                .eq("user_id", userId)
                .select(columns)
                .single(),
        row
    );

    if (error) {
        throw new ApiError(500, "Unable to update your address");
    }

    return data;
};

const setDefaultAddress = async (supabase, userId, addressId) => {
    await findOwnAddress(supabase, userId, addressId);
    await clearDefault(supabase, userId, addressId);

    const { error } = await supabase
        .from("addresses")
        .update({ is_default: true })
        .eq("id", addressId)
        .eq("user_id", userId);

    if (error) {
        throw new ApiError(500, "Unable to update your default address");
    }

    return { id: addressId, is_default: true };
};

const deleteAddress = async (supabase, userId, addressId) => {
    const existing = await findOwnAddress(supabase, userId, addressId);

    const { error } = await supabase
        .from("addresses")
        .delete()
        .eq("id", addressId)
        .eq("user_id", userId);

    if (error) {
        throw new ApiError(500, "Unable to delete the address");
    }

    // Promote the most recent remaining address to default.
    if (existing.is_default) {
        const { data: next } = await supabase
            .from("addresses")
            .select("id")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

        if (next) {
            await supabase
                .from("addresses")
                .update({ is_default: true })
                .eq("id", next.id)
                .eq("user_id", userId);
        }
    }

    return { id: addressId, deleted: true };
};

// ==========================================
// ORDERS (read-only; RLS limits rows to the owner)
// ==========================================

const listOrders = async (supabase, userId) => {
    // payment_method (Cash on Delivery / online) comes with migration 034.
    const run = (methodColumn) => supabase
        .from("orders")
        .select(`
            id, order_number, status, payment_status, ${methodColumn}currency,
            subtotal_paise, tax_paise, shipping_paise, discount_paise, total_paise,
            shipping_address, customer_notes, cancellation_reason, cancelled_at,
            placed_at, created_at, updated_at,
            order_items (
                id, product_id, product_name, material_name, quantity,
                unit_price_paise, line_total_paise, customization
            ),
            order_status_history ( new_status, notes, created_at ),
            shipments (
                courier_provider, courier_metadata, tracking_number, awb_number, shipment_status,
                shipped_at, estimated_delivery_at, delivered_at
            ),
            payments ( payment_method, payment_status, paid_at )
        `)
        .eq("user_id", userId)
        .order("placed_at", { ascending: false })
        .limit(100);

    let { data, error } = await run("payment_method, ");
    if (error?.code === "42703") ({ data, error } = await run(""));

    if (error) {
        throw new ApiError(500, "Unable to load your orders");
    }

    return data || [];
};

// ==========================================
// CANCEL AN UNPAID ORDER (migration 035)
// The database checks ownership, status and payment, and releases stock.
// ==========================================

const cancelOrder = async (supabase, userId, orderId, reason) => {
    const { data, error } = await supabase.rpc("customer_cancel_order", {
        p_order_id: orderId,
        p_reason: reason || null
    });

    if (error) throw rpcError(error, "Unable to cancel the order", "035");

    notifyOrderStatus(userId, data, "cancelled", {
        reason: reason || null,
        refundDue: Boolean(data?.refund_due),
        refundPaise: data?.total_paise
    });
    notifyStoreOfCancellation(data, reason || null);

    return data;
};

module.exports = {
    cancelOrder,
    getProfile,
    updateProfile,
    listAddresses,
    createAddress,
    updateAddress,
    setDefaultAddress,
    deleteAddress,
    listOrders
};
