const express = require("express");
const router = express.Router();

const { createSupabaseAuthClient, supabaseAdmin } = require("../../database/supabase");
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

// GET /api/v1/promotions/store
// What the public pages may say about the store. GST is mentioned only when
// invoices really show it: a GSTIN and a rate in Seller > Settings > Business.
router.get("/store", async (req, res, next) => {
    try {
        const { data, error } = await supabaseAdmin
            .from("store_settings")
            .select("value")
            .eq("key", "business")
            .maybeSingle();

        if (error) throw error;

        res.status(200).json({
            success: true,
            message: "Store details loaded",
            data: { gstInvoices: Boolean(data?.value?.gstin) && Number(data.value.gstRate) > 0 }
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
