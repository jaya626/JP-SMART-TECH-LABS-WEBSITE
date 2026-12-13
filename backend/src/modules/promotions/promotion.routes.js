const express = require("express");
const router = express.Router();

const { createSupabaseAuthClient } = require("../../database/supabase");
const { listPublicBanners } = require("../seller/seller.banners.service");

// GET /api/v1/promotions/banners
// Active offer slides for the home page (public, cached briefly).
router.get("/banners", async (req, res, next) => {
    try {
        // public_promo_banners() is granted to anon/authenticated only
        // (migration 036), so call it with the anon key, not the service role.
        const data = await listPublicBanners(createSupabaseAuthClient());
        res.status(200).json({ success: true, message: "Offers loaded", data });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
