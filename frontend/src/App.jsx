
import { Suspense, useEffect, useState } from "react";
import { createRoutesFromElements, Route, useRoutes } from "react-router-dom";

import useCardTilt from "./hooks/useCardTilt";
import usePageTurn from "./hooks/usePageTurn";
import usePrefetch from "./hooks/usePrefetch";
import { lazyPage } from "./lib/lazyPage";
import "./styles/motion.css";

// Layouts
import Navbar from "./components/layout/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import ScrollToTop from "./components/common/ScrollToTop";
import RouteMeta from "./components/common/RouteMeta";

// Pages most visitors open next; preloaded in the background once the
// first page has rendered, so moving between them shows no loading state.
const loadHome = () => import("./pages/HomePage");
const loadProducts = () => import("./pages/ProductsPage");
const loadProductDetails = () => import("./pages/ProductDetailsPage");
const loadServices = () => import("./pages/ServicesPage");
const loadCustomization = () => import("./pages/CustomizationPage");
const loadContact = () => import("./pages/ContactPage");
const loadCart = () => import("./pages/CartPage");
const PRELOAD_PAGES = [
  loadHome,
  loadProducts,
  loadProductDetails,
  loadServices,
  loadCustomization,
  loadContact,
  loadCart,
];

// Customer Pages
const HomePage = lazyPage(loadHome);
const AboutPage = lazyPage(() => import("./pages/AboutPage"));
const ProductsPage = lazyPage(loadProducts);
const ServicesPage = lazyPage(loadServices);
const ServiceDetailPage = lazyPage(() => import("./pages/ServiceDetailPage"));
const ContactPage = lazyPage(loadContact);
const ProductDetailsPage = lazyPage(loadProductDetails);
const CartPage = lazyPage(loadCart);
const WishlistPage = lazyPage(() => import("./pages/WishlistPage"));
const CheckoutPage = lazyPage(() => import("./pages/CheckoutPage"));
const Login = lazyPage(() => import("./pages/Login"));
const ForgotPasswordPage = lazyPage(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazyPage(() => import("./pages/ResetPasswordPage"));
const MaterialsPage = lazyPage(() => import("./pages/MaterialsPage"));
const TermsConditionsPage = lazyPage(() => import("./pages/TermsConditionsPage"));
const QuotePage = lazyPage(() => import("./pages/QuotePage"));
const CustomizationPage = lazyPage(loadCustomization);
const GalleryPage = lazyPage(() => import("./pages/GalleryPage"));
const BulkOrderPage = lazyPage(() => import("./pages/BulkOrderPage"));
const PrivacyPolicyPage = lazyPage(() => import("./pages/PrivacyPolicyPage"));

// Customer Account
const CustomerAccountPage = lazyPage(() => import("./pages/customer/CustomerAccountPage"));

// Payment Pages
const PaymentSuccessPage = lazyPage(() => import("./pages/PaymentSuccessPage"));
const PaymentFailedPage = lazyPage(() => import("./pages/PaymentFailedPage"));
const PaymentProcessingPage = lazyPage(() => import("./pages/PaymentProcessingPage"));
const UnsubscribePage = lazyPage(() => import("./pages/UnsubscribePage"));
const NotFoundPage = lazyPage(() => import("./pages/NotFoundPage"));

// Seller Pages
// Seller panel: none of it is downloaded by shoppers.
const SellerLayout = lazyPage(() => import("./components/seller/SellerLayout"));
const SellerDashboard = lazyPage(() => import("./pages/seller/SellerDashboard"));
const SellerProducts = lazyPage(() => import("./pages/seller/SellerProducts"));
const SellerCategories = lazyPage(() => import("./pages/seller/SellerCategories"));
const SellerCoupons = lazyPage(() => import("./pages/seller/SellerCoupons"));
const SellerInbox = lazyPage(() => import("./pages/seller/SellerInbox"));
const SellerOrders = lazyPage(() => import("./pages/seller/SellerOrders"));
const SellerInventory = lazyPage(() => import("./pages/seller/SellerInventory"));
const SellerAnalytics = lazyPage(() => import("./pages/seller/SellerAnalytics"));
const SellerPayments = lazyPage(() => import("./pages/seller/SellerPayments"));
const SellerSettings = lazyPage(() => import("./pages/seller/SellerSettings"));
const SellerReviews = lazyPage(() => import("./pages/seller/SellerReviews"));
const SellerStoreManagement = lazyPage(() => import("./pages/seller/SellerStoreManagement"));
const SellerCustomStudio = lazyPage(() => import("./pages/seller/SellerCustomStudio"));

// Registration
const CreateAccountPage = lazyPage(() => import("./pages/CreateAccountPage"));
const VerifyEmailPage = lazyPage(() => import("./pages/VerifyEmailPage"));
const AddPhonePage = lazyPage(() => import("./pages/AddPhonePage"));
const AuthCallbackPage = lazyPage(() => import("./pages/AuthCallbackPage"));

// Each page is its own chunk, so visitors only download the pages they open.
// Fast loads show nothing; a slow one shows a thin bar at the top, not a
// blank "Loading" screen.
const LOADER_DELAY_MS = 400;

function PageLoader() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), LOADER_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div className="route-loader" role="status" aria-live="polite">
      <span className="route-loader-bar" aria-hidden="true" />
      <span className="sr-only">Loading page</span>
    </div>
  );
}

function usePreloadPages() {
  useEffect(() => {
    const preload = () => PRELOAD_PAGES.forEach((load) => load().catch(() => {}));
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(preload, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(preload, 2500);
    return () => clearTimeout(timer);
  }, []);
}

const ROUTES = createRoutesFromElements(
  <>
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
    <Route path="/bulk-order/custom" element={<BulkOrderPage />} />
    <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
    <Route
      path="/terms-and-conditions"
      element={<TermsConditionsPage />}
    />
    {/* CART: customers and signed-out visitors (guest cart) */}
    <Route element={<ProtectedRoute allowedRoles={["customer"]} allowGuests />}>
      <Route path="/cart" element={<CartPage />} />
    </Route>

    {/* CUSTOMER-ONLY WISHLIST AND CHECKOUT */}
    <Route element={<ProtectedRoute allowedRoles={["customer"]} />}>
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

    {/* After Google sign-in: the phone number Google does not share */}
    <Route element={<ProtectedRoute allowedRoles={["customer"]} withoutPhone />}>
      <Route path="/add-phone" element={<AddPhonePage />} />
    </Route>

    {/* PAYMENT ROUTES */}

    <Route
      path="/payment-processing"
      element={<PaymentProcessingPage />}
    />
    <Route element={<ProtectedRoute allowedRoles={["customer"]} />}>
      <Route
        path="/payment-success"
        element={<PaymentSuccessPage />}
      />
    </Route>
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

    <Route path="/unsubscribe" element={<UnsubscribePage />} />

    {/* PUBLIC SERVICES */}

    <Route path="/services" element={<ServicesPage />} />
    <Route
      path="/services/:serviceSlug"
      element={<ServiceDetailPage />}
    />
    <Route path="/contact" element={<ContactPage />} />

    {/* SELLER ACCOUNT - SELLERS AND ADMINS */}

    <Route element={<ProtectedRoute allowedRoles={["seller", "admin"]} />}>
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
  </>
);

function App() {
  usePreloadPages();
  usePrefetch();
  useCardTilt();

  const { location, type, slow } = usePageTurn(ROUTES);
  const page = useRoutes(ROUTES, location);

  return (
    <Suspense fallback={<PageLoader />}>
      <ScrollToTop location={location} type={type} />
      <RouteMeta />
      {slow && <PageLoader />}
      {page}
    </Suspense>
  );
}

export default App;
