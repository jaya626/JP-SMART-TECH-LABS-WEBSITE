
import { Routes, Route } from "react-router-dom";

// Layouts
import Navbar from "./components/layout/Navbar";
import SellerLayout from "./components/seller/SellerLayout";
import ProtectedRoute from "./components/ProtectedRoute";

// Customer Pages
import HomePage from "./pages/HomePage";
import AboutPage from "./pages/AboutPage";
import ProductsPage from "./pages/ProductsPage";
import ServicesPage from "./pages/ServicesPage";
import ServiceDetailPage from "./pages/ServiceDetailPage";
import ContactPage from "./pages/ContactPage";
import ProductDetailsPage from "./pages/ProductDetailsPage";
import CartPage from "./pages/CartPage";
import WishlistPage from "./pages/WishlistPage";
import CheckoutPage from "./pages/CheckoutPage";
import Login from "./pages/Login";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import MaterialsPage from "./pages/MaterialsPage";
import TermsConditionsPage from "./pages/TermsConditionsPage";

// Customer Account
import CustomerAccountPage from "./pages/customer/CustomerAccountPage";

// Payment Pages
import PaymentSuccessPage from "./pages/PaymentSuccessPage";
import PaymentFailedPage from "./pages/PaymentFailedPage";
import PaymentProcessingPage from "./pages/PaymentProcessingPage";
import NotFoundPage from "./pages/NotFoundPage";

// Seller Pages
import SellerDashboard from "./pages/seller/SellerDashboard";
import SellerProducts from "./pages/seller/SellerProducts";
import SellerCategories from "./pages/seller/SellerCategories";
import SellerCoupons from "./pages/seller/SellerCoupons";
import SellerInbox from "./pages/seller/SellerInbox";
import SellerOrders from "./pages/seller/SellerOrders";
import SellerInventory from "./pages/seller/SellerInventory";
import SellerAnalytics from "./pages/seller/SellerAnalytics";
import SellerPayments from "./pages/seller/SellerPayments";
import SellerSettings from "./pages/seller/SellerSettings";
import SellerReviews from "./pages/seller/SellerReviews";
import SellerStoreManagement from "./pages/seller/SellerStoreManagement";
import SellerCustomStudio from "./pages/seller/SellerCustomStudio";

// Registration
import CreateAccountPage from "./pages/CreateAccountPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";
import AuthCallbackPage from "./pages/AuthCallbackPage";

function App() {
  return (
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
  );
}

export default App;

