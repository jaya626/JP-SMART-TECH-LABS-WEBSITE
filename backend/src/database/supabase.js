const { createClient } = require("@supabase/supabase-js");
const env = require("../config/env");

if (!env.SUPABASE_URL) throw new Error("SUPABASE_URL is missing");
if (!env.SUPABASE_ANON_KEY) throw new Error("SUPABASE_ANON_KEY is missing");
if (!env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing");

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

const createSupabaseAuthClient = () => createClient(
    env.SUPABASE_URL,
    env.SUPABASE_ANON_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
            detectSessionInUrl: false
        }
    }
);

const createSupabaseUserClient = (accessToken) => {
    if (!accessToken) {
        throw new Error("Customer access token is required");
    }

    return createClient(
        env.SUPABASE_URL,
        env.SUPABASE_ANON_KEY,
        {
            auth: {
                autoRefreshToken: false,
                persistSession: false,
                detectSessionInUrl: false
            },
            global: {
                headers: {
                    Authorization: `Bearer ${accessToken}`
                }
            }
        }
    );
};

module.exports = {
    supabaseAdmin,
    createSupabaseAuthClient,
    createSupabaseUserClient
};
