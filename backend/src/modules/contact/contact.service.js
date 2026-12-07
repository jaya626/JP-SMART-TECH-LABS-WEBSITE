const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");

// Public submissions are inserted with the service role: the table has no
// INSERT policy, so visitors can never write to it directly.
const createContactMessage = async ({
    name,
    email,
    phone,
    subject,
    message,
    userId = null
}) => {
    // No .select(): the backend only needs INSERT (migration 031),
    // never read access to stored messages.
    const { error } = await supabaseAdmin
        .from("contact_messages")
        .insert({
            name,
            email,
            phone: phone || null,
            subject,
            message,
            user_id: userId
        });

    if (error) {
        console.error("[CREATE CONTACT MESSAGE ERROR]:", error.code, error.message);
        throw new ApiError(500, "Unable to send your message. Please try again.");
    }

    return { created: true };
};

module.exports = { createContactMessage };
