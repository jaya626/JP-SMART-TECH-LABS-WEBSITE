const contactService = require("./contact.service");
const { supabaseAdmin } = require("../../database/supabase");

const SUCCESS_MESSAGE =
    "Thank you! Your message has been sent. We will get back to you soon.";

// Links the message to the signed-in user when a valid token is sent.
// Login is not required, and a bad token is simply ignored.
const getOptionalUserId = async (req) => {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) return null;

    try {
        const { data, error } = await supabaseAdmin.auth.getUser(
            authHeader.substring(7).trim()
        );

        return error ? null : data?.user?.id || null;
    } catch {
        return null;
    }
};

// POST /api/v1/contact
const createMessage = async (req, res, next) => {
    try {
        // Honeypot filled: answer as if it worked, store nothing.
        if (req.body.website) {
            return res.status(201).json({ success: true, message: SUCCESS_MESSAGE });
        }

        await contactService.createContactMessage({
            name: req.body.name,
            email: req.body.email,
            phone: req.body.phone,
            subject: req.body.subject,
            message: req.body.message,
            userId: await getOptionalUserId(req)
        });

        return res.status(201).json({
            success: true,
            message: SUCCESS_MESSAGE
        });
    } catch (error) {
        next(error);
    }
};

module.exports = { createMessage };
