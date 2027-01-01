
const express = require("express");
const router = express.Router();

const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");
const { upload } = require("../../middleware/upload");
const { verifyFileSignatures } = require("../../utils/fileSignature");

const productImageController = require("./product-image.controller");
const { productIdValidator, imageIdValidator } = require("./product.validators");

// All product image routes require seller/admin authentication
router.use(authenticate);
router.use(authorize("seller", "admin"));

// Upload multiple product images
router.post(
    "/:id/images",
    productIdValidator,
    upload.array("images", 5),
    verifyFileSignatures,
    productImageController.uploadProductImages
);

// Delete a product image
router.delete(
    "/:id/images/:imageId",
    productIdValidator,
    imageIdValidator,
    productImageController.deleteProductImageById
);

// Set primary product image
router.patch(
    "/:id/images/:imageId/primary",
    productIdValidator,
    imageIdValidator,
    productImageController.setPrimaryProductImage
);

module.exports = router;
