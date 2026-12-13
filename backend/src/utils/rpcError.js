const ApiError = require("./ApiError");

// Turns an error from a database function (supabase.rpc) into an ApiError.
// - P0001 (RAISE EXCEPTION): a message written for the user -> 400
// - function missing (migration not applied yet) -> 503
const rpcError = (error, fallback, migration) => {
    if (error?.code === "P0001") {
        return new ApiError(400, error.message);
    }

    if (["PGRST202", "42883"].includes(error?.code)) {
        return new ApiError(
            503,
            migration
                ? `${fallback}: this feature needs the latest database update (migration ${migration}).`
                : `${fallback}: this feature is not available yet.`
        );
    }

    console.error(`[RPC] ${fallback}:`, error?.code, error?.message);
    return new ApiError(500, fallback);
};

module.exports = rpcError;
