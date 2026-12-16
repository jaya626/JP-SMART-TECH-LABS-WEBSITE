
import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";

// Layouts
import Navbar from "./components/layout/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import ScrollToTop from "./components/common/ScrollToTop";
import RouteMeta from "./components/common/RouteMeta";

// Customer Pages
const HomePage = lazy(() => import("./pages/HomePage"));
const AboutPage = lazy(() => import("./pages/AboutPage"));
const ProductsPage = lazy(() => import("./pages/ProductsPage"));
const ServicesPage = lazy(() => import("./pages/ServicesPage"));
const ServiceDetailPage = lazy(() => import("./pages/ServiceDetailPage"));
const ContactPage = lazy(() => import("./pages/ContactPage"));
const ProductDetailsPage = lazy(() => import("./pages/ProductDetailsPage"));
const CartPage = lazy(() => import("./pages/CartPage"));
const WishlistPage = lazy(() => import("./pages/WishlistPage"));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage"));
const Login = lazy(() => import("./pages/Login"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const MaterialsPage = lazy(() => import("./pages/MaterialsPage"));
const TermsConditionsPage = lazy(() => import("./pages/TermsConditionsPage"));
const QuotePage = lazy(() => import("./pages/QuotePage"));
const CustomizationPage = lazy(() => import("./pages/CustomizationPage"));
const GalleryPage = lazy(() => import("./pages/GalleryPage"));
const BulkOrderPage = lazy(() => import("./pages/BulkOrderPage"));
const PrivacyPolicyPage = lazy(() => import("./pages/PrivacyPolicyPage"));

// Customer Account
const CustomerAccountPage = lazy(() => import("./pages/customer/CustomerAccountPage"));

// Payment Pages
const PaymentSuccessPage = lazy(() => import("./pages/PaymentSuccessPage"));
const PaymentFailedPage = lazy(() => import("./pages/PaymentFailedPage"));
const PaymentProcessingPage = lazy(() => import("./pages/PaymentProcessingPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

// Seller Pages
// Seller panel: none of it is downloaded by shoppers.
const SellerLayout = lazy(() => import("./components/seller/SellerLayout"));
const SellerDashboard = lazy(() => import("./pages/seller/SellerDashboard"));
const SellerProducts = lazy(() => import("./pages/seller/SellerProducts"));
const SellerCategories = lazy(() => import("./pages/seller/SellerCategories"));
const SellerCoupons = lazy(() => import("./pages/seller/SellerCoupons"));
const SellerInbox = lazy(() => import("./pages/seller/SellerInbox"));
const SellerOrders = lazy(() => import("./pages/seller/SellerOrders"));
const SellerInventory = lazy(() => import("./pages/seller/SellerInventory"));
const SellerAnalytics = lazy(() => import("./pages/seller/SellerAnalytics"));
const SellerPayments = lazy(() => import("./pages/seller/SellerPayments"));
const SellerSettings = lazy(() => import("./pages/seller/SellerSettings"));
const SellerReviews = lazy(() => import("./pages/seller/SellerReviews"));
const SellerStoreManagement = lazy(() => import("./pages/seller/SellerStoreManagement"));
const SellerCustomStudio = lazy(() => import("./pages/seller/SellerCustomStudio"));

// Registration
const CreateAccountPage = lazy(() => import("./pages/CreateAccountPage"));
const VerifyEmailPage = lazy(() => import("./pages/VerifyEmailPage"));
const AuthCallbackPage = lazy(() => import("./pages/AuthCallbackPage"));

// Each page is its own chunk, so visitors only download the pages they open.
function PageLoader() {
  return (
    <div className="route-loader" role="status" aria-live="polite">
      <span className="route-loader-spinner" aria-hidden="true" />
      <span className="route-loader-text">Loading...</span>
    </div>
  );
}

function App() {
  return (
    <Suspense fallback={<PageLoader />}>
    <ScrollToTop />
    <RouteMeta />
    <Routes>
      {/* PUBLIC CUSTOMER WEBSITE */}

      <Route path="/" element={<HomePage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/shop" element={<ProductsPage />} />
      <Route
        path="/product/:productId"
        element={<ProductDetailsPage />}
      />
      <Route path="/materials" element={<MaterialsPage />} />
      <Route path="/quote" element={<QuotePage />} />
      <Route path="/customize" element={<CustomizationPage />} />
      <Route path="/gallery" element={<GalleryPage />} />
      <Route path="/bulk-order" element={<BulkOrderPage />} />
      <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
      <Route
        path="/terms-and-conditions"
        element={<TermsConditionsPage />}
      />
      {/* CUSTOMER-ONLY CART AND WISHLIST */}
      <Route element={<ProtectedRoute allowedRoles={["customer"]} />}>
        <Route path="/cart" element={<CartPage />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
      </Route>

      {/* CUSTOMER ACCOUNT - CUSTOMER ROLE ONLY */}

      <Route element={<ProtectedRoute allowedRoles={["customer"]} />}>
        <Route
          path="/customer-account"
          element={<CustomerAccountPage />}
        />
      </Route>

      {/* PAYMENT ROUTES */}

      <Route
        path="/payment-processing"
        element={<PaymentProcessingPage />}
      />
      <Route
        path="/payment-success"
        element={<PaymentSuccessPage />}
      />
      <Route
        path="/payment-failed"
        element={<PaymentFailedPage />}
      />

      {/* LOGIN */}

      <Route
        path="/login"
        element={
          <>
            <Navbar />
            <Login />
          </>
        }
      />

      {/* PASSWORD RECOVERY */}

      <Route
        path="/forgot-password"
        element={
          <>
            <Navbar />
            <ForgotPasswordPage />
          </>
        }
      />

      <Route
        path="/reset-password"
        element={
          <>
            <Navbar />
            <ResetPasswordPage />
          </>
        }
      />

      {/* REGISTRATION */}

      <Route
        path="/register"
        element={<CreateAccountPage />}
      />

      <Route
        path="/auth/callback"
        element={
          <>
            <Navbar />
            <AuthCallbackPage />
          </>
        }
      />

      <Route
        path="/verify-email"
        element={
          <>
            <Navbar />
            <VerifyEmailPage />
          </>
        }
      />

      {/* PUBLIC SERVICES */}

      <Route path="/services" element={<ServicesPage />} />
      <Route
        path="/services/:serviceSlug"
        element={<ServiceDetailPage />}
      />
      <Route path="/contact" element={<ContactPage />} />

      {/* SELLER ACCOUNT - SELLER ROLE ONLY */}

      <Route element={<ProtectedRoute allowedRoles={["seller"]} />}>
        <Route path="/seller" element={<SellerLayout />}>
          <Route index element={<SellerDashboard />} />
          <Route path="dashboard" element={<SellerDashboard />} />
          <Route path="products" element={<SellerProducts />} />
          <Route path="categories" element={<SellerCategories />} />
          <Route path="coupons" element={<SellerCoupons />} />
          <Route path="inbox" element={<SellerInbox />} />
          <Route path="orders" element={<SellerOrders />} />
          <Route path="inventory" element={<SellerInventory />} />
          <Route path="analytics" element={<SellerAnalytics />} />
          <Route path="payments" element={<SellerPayments />} />
          <Route path="settings" element={<SellerSettings />} />
          <Route path="reviews" element={<SellerReviews />} />
          <Route
            path="store-management"
            element={<SellerStoreManagement />}
          />
          <Route
            path="custom-studio"
            element={<SellerCustomStudio />}
          />
        </Route>
      </Route>

      {/* ANY OTHER ADDRESS */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  );
}

export default App;

