
const { createClient } = require("@supabase/supabase-js");
const env = require("../config/env");

// ==========================================
// VALIDATE SUPABASE CONFIGURATION
// ==========================================

if (!env.SUPABASE_URL) {
    throw new Error("SUPABASE_URL is missing from environment variables");
}

if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing from environment variables");
}

// ==========================================
// INITIALIZE SUPABASE ADMIN CLIENT
// ==========================================

const supabaseAdmin = createClient(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
            detectSessionInUrl: false
        }
    }
);

// ==========================================
// EXPORT CLIENT
// ==========================================

module.exports = {
    supabaseAdmin
};
