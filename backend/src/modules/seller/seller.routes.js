const express = require("express");
const router = express.Router();

const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");
const { upload } = require("../../middleware/upload");

const catalog = require("./seller.catalog.service");
const engagement = require("./seller.engagement.service");
const quotations = require("./seller.quotation.service");
const sales = require("./seller.sales.service");
const store = require("./seller.store.service");
const banners = require("./seller.banners.service");
const announcements = require("./seller.announcements.service");
const notifications = require("../../services/sellerNotifications");
const { findChat } = require("../../services/telegram.service");
const devices = require("../../services/devicePush.service");
const { getSellerInvoice, getSellerRequestInvoice } = require("../../services/invoice.service");
const v = require("./seller.validators");
const { verifyFileSignatures } = require("../../utils/fileSignature");

// All seller routes need an active seller or admin account. The services
// use the signed-in user's Supabase client, so database permissions (RLS)
// apply as a second check.
router.use(authenticate, authorize("seller", "admin"));

// Wraps a service call: (req) => result, sent as { success, message, data }.
const handle = (message, run, status = 200) => async (req, res, next) => {
    try {
        const data = await run(req);
        res.status(status).json({ success: true, message, data });
    } catch (error) {
        next(error);
    }
};

// ---------- Dashboard ----------
router.get("/dashboard", handle("Dashboard loaded", (req) => sales.getDashboard(req.supabase)));

// ---------- Notifications ----------
router.get("/notifications", handle("Notifications loaded", (req) => notifications.listNotifications(req.supabase, req.user.id)));
router.post(
    "/notifications/read",
    v.readNotificationValidator,
    handle("Notifications updated", (req) => notifications.markRead(req.supabase, req.user.id, req.body?.id))
);
router.get("/notifications/channels", handle("Channels loaded", () => notifications.channelStatus()));
router.post(
    "/notifications/telegram/connect",
    v.connectTelegramValidator,
    handle("Telegram chat found", (req) => findChat(req.body.code))
);
router.post(
    "/notifications/test",
    v.testNotificationValidator,
    handle("Test sent", (req) => notifications.sendTest(req.user, req.body.channel))
);

// This phone or computer (push notifications)
router.get("/notifications/device-key", handle("Key loaded", () => devices.getPublicKey()));
router.post(
    "/notifications/devices",
    v.saveDeviceValidator,
    handle("Device notifications on", (req) => devices.saveDevice(req.user.id, req.body))
);
router.post(
    "/notifications/devices/remove",
    v.removeDeviceValidator,
    handle("Device notifications off", (req) => devices.removeDevice(req.user.id, req.body.endpoint))
);

// ---------- Products ----------
router.get("/products", handle("Products loaded", (req) => catalog.listProducts(req.supabase)));
router.patch(
    "/products/:productId/images/order",
    v.reorderImagesValidator,
    handle("Image order saved", (req) => catalog.reorderProductImages(req.params.productId, req.body.imageIds))
);

// ---------- Inventory ----------
router.get("/inventory", handle("Inventory loaded", (req) => catalog.listInventory(req.supabase, req.query)));
router.get(
    "/inventory/:productId/movements",
    v.productIdParamValidator,
    handle("Stock history loaded", (req) => catalog.getMovements(req.supabase, req.params.productId))
);
router.post(
    "/inventory/:productId/adjust",
    v.adjustStockValidator,
    handle("Stock updated", (req) => catalog.adjustStock(req.supabase, req.user.id, req.params.productId, req.body))
);
router.patch(
    "/inventory/:productId",
    v.inventorySettingsValidator,
    handle("Stock settings saved", (req) => catalog.updateInventorySettings(req.supabase, req.params.productId, req.body))
);

// ---------- Categories ----------
router.get("/categories", handle("Categories loaded", (req) => catalog.listCategories(req.supabase)));
router.post("/categories", v.createCategoryValidator, handle("Category created", (req) => catalog.createCategory(req.supabase, req.body), 201));
router.patch("/categories/:categoryId", v.updateCategoryValidator, handle("Category updated", (req) => catalog.updateCategory(req.supabase, req.params.categoryId, req.body)));
router.delete("/categories/:categoryId", v.categoryIdValidator, handle("Category deleted", (req) => catalog.deleteCategory(req.supabase, req.params.categoryId)));
router.post(
    "/categories/:categoryId/image",
    v.categoryIdValidator,
    upload.single("image"),
    verifyFileSignatures,
    handle("Category image uploaded", (req) => catalog.uploadCategoryImage(req.supabase, req.params.categoryId, req.file))
);

// ---------- Coupons ----------
router.get("/coupons", handle("Coupons loaded", (req) => engagement.listCoupons(req.supabase)));
router.post("/coupons", v.createCouponValidator, handle("Coupon created", (req) => engagement.createCoupon(req.supabase, req.body), 201));
router.patch("/coupons/:couponId", v.updateCouponValidator, handle("Coupon updated", (req) => engagement.updateCoupon(req.supabase, req.params.couponId, req.body)));
router.delete("/coupons/:couponId", v.couponIdValidator, handle("Coupon deleted", (req) => engagement.deleteCoupon(req.supabase, req.params.couponId)));

// ---------- Announcing a coupon or offer to customers ----------
router.get("/announcements", handle("Announcements loaded", () => announcements.getOverview()));
router.post(
    "/announcements",
    v.announceValidator,
    handle("Announcement sent", (req) => announcements.announce(
        req.supabase,
        req.user.id,
        req.body,
        // This API's own address, as the seller's browser reached it.
        `${req.protocol}://${req.get("host")}${req.baseUrl.replace(/\/seller$/, "")}`
    ))
);

// ---------- Home page offer banners (shown on the Coupons page) ----------
router.get("/banners", handle("Banners loaded", (req) => banners.listBanners(req.supabase)));
router.post(
    "/banners",
    upload.single("image"),
    verifyFileSignatures,
    v.createBannerValidator,
    handle("Banner saved", (req) => banners.createBanner(req.supabase, req.user.id, req.body, req.file), 201)
);
router.patch(
    "/banners/:bannerId",
    upload.single("image"),
    verifyFileSignatures,
    v.updateBannerValidator,
    handle("Banner updated", (req) => banners.updateBanner(req.supabase, req.params.bannerId, req.body, req.file))
);
router.delete("/banners/:bannerId", v.bannerIdValidator, handle("Banner deleted", (req) => banners.deleteBanner(req.supabase, req.params.bannerId)));

// ---------- Inbox ----------
router.get("/inbox", handle("Messages loaded", (req) => engagement.listMessages(req.supabase)));
router.patch("/inbox/:messageId", v.updateMessageValidator, handle("Message updated", (req) => engagement.updateMessage(req.supabase, req.user.id, req.params.messageId, req.body)));

// ---------- Reviews ----------
router.get("/reviews", handle("Reviews loaded", (req) => engagement.listReviews(req.supabase)));
router.patch("/reviews/:reviewId", v.updateReviewValidator, handle("Review updated", (req) => engagement.updateReview(req.supabase, req.params.reviewId, req.body)));

// ---------- Custom Studio ----------
router.get("/custom-requests", handle("Custom requests loaded", (req) => engagement.listCustomRequests(req.supabase)));
router.patch(
    "/custom-requests/:requestId",
    v.updateCustomRequestValidator,
    handle("Custom request updated", (req) => engagement.updateCustomRequest(req.supabase, req.user.id, req.params.requestId, req.body))
);
router.get(
    "/custom-requests/:requestId/invoice",
    v.customRequestIdValidator,
    handle("Bill ready", (req) => getSellerRequestInvoice(req.supabase, req.params.requestId))
);
router.get(
    "/custom-requests/:requestId/quotation",
    v.customRequestIdValidator,
    handle("Quotation ready", (req) => getSellerRequestInvoice(req.supabase, req.params.requestId, { quotation: true }))
);
router.get(
    "/custom-requests/:requestId/quotation/draft",
    v.customRequestIdValidator,
    handle("Quotation loaded", (req) => quotations.getDraft(req.supabase, req.params.requestId))
);
router.post(
    "/custom-requests/:requestId/quotation/preview",
    v.previewQuotationValidator,
    handle("Preview ready", (req) => quotations.preview(req.supabase, req.params.requestId, req.body))
);
router.post(
    "/custom-requests/:requestId/quotation/images",
    upload.single("image"),
    verifyFileSignatures,
    v.customRequestIdValidator,
    handle("Picture added", (req) => quotations.uploadImage(req.supabase, req.params.requestId, req.file), 201)
);
router.get(
    "/custom-requests/:requestId/attachment",
    v.customRequestIdValidator,
    handle("Download link created", (req) =>
        engagement.getRequestAttachmentUrl(req.supabase, req.params.requestId, Number.parseInt(req.query.file ?? "0", 10)))
);

// ---------- Orders ----------
router.get("/orders", handle("Orders loaded", (req) => sales.listOrders(req.supabase)));
router.get(
    "/orders/:orderId/invoice",
    v.orderIdValidator,
    handle("Bill ready", (req) => getSellerInvoice(req.supabase, req.params.orderId))
);
router.get("/orders/:orderId", v.orderIdValidator, handle("Order loaded", (req) => sales.getOrder(req.supabase, req.params.orderId)));
router.get(
    "/orders/:orderId/customization-files",
    v.orderIdValidator,
    handle("Customer files loaded", (req) => sales.getOrderCustomizationFiles(req.supabase, req.params.orderId))
);
router.patch(
    "/orders/:orderId/status",
    v.updateOrderStatusValidator,
    handle("Order status updated", (req) => sales.updateOrderStatus(req.supabase, req.user.id, req.params.orderId, req.body))
);
router.patch(
    "/orders/:orderId/shipment",
    v.updateShipmentValidator,
    handle("Shipment updated", (req) => sales.updateShipment(req.supabase, req.params.orderId, req.body))
);

router.post(
    "/orders/:orderId/refund",
    v.refundOrderValidator,
    handle("Refund issued", (req) => sales.refundOrder(req.supabase, req.params.orderId, req.body))
);

// ---------- Payments ----------
router.get("/payments", handle("Payments loaded", (req) => sales.listPayments(req.supabase)));

// ---------- Analytics and expenses ----------
router.get("/analytics", v.analyticsValidator, handle("Analytics loaded", (req) => sales.getAnalytics(req.supabase, req.query)));
router.get("/expenses", handle("Expenses loaded", (req) => sales.listExpenses(req.supabase, req.query)));
router.post("/expenses", v.createExpenseValidator, handle("Expense saved", (req) => sales.createExpense(req.supabase, req.user.id, req.body), 201));
router.patch("/expenses/:expenseId", v.updateExpenseValidator, handle("Expense updated", (req) => sales.updateExpense(req.supabase, req.params.expenseId, req.body)));
router.delete("/expenses/:expenseId", v.expenseIdValidator, handle("Expense deleted", (req) => sales.deleteExpense(req.supabase, req.params.expenseId)));

// ---------- Store settings ----------
router.get("/settings", handle("Settings loaded", (req) => store.getSettings(req.supabase)));
router.put(
    "/settings/:key",
    v.settingKeyValidator(store.SETTING_KEYS),
    handle("Settings saved", (req) => store.saveSetting(req.supabase, req.user.id, req.params.key, req.body))
);

// ---------- Delivery zones ----------
router.get("/delivery-zones", handle("Delivery locations loaded", (req) => store.listDeliveryZones(req.supabase)));
router.post("/delivery-zones", v.createZoneValidator, handle("Delivery location saved", (req) => store.createDeliveryZone(req.supabase, req.body), 201));
router.patch("/delivery-zones/:zoneId", v.updateZoneValidator, handle("Delivery location updated", (req) => store.updateDeliveryZone(req.supabase, req.params.zoneId, req.body)));
router.delete("/delivery-zones/:zoneId", v.zoneIdValidator, handle("Delivery location deleted", (req) => store.deleteDeliveryZone(req.supabase, req.params.zoneId)));

// ---------- Seller profile ----------
router.get("/profile", handle("Profile loaded", (req) => store.getSellerProfile(req.user.id)));
router.patch("/profile", v.updateSellerProfileValidator, handle("Profile updated", (req) => store.updateSellerProfile(req.user.id, req.body)));

module.exports = router;
