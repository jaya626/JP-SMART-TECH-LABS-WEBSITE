import TermsConditionsPage from './pages/TermsConditionsPage';

import { Routes, Route } from "react-router-dom";

// Pages
import HomePage from "./pages/HomePage";
import ProductsPage from "./pages/ProductsPage";
import ServicesPage from "./pages/ServicesPage";
import MaterialsPage from "./pages/MaterialsPage";
import ServiceDetailPage from "./pages/ServiceDetailPage";
import ContactPage from "./pages/ContactPage";
import ProductDetailsPage from "./pages/ProductDetailsPage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import PaymentSuccessPage from "./pages/PaymentSuccessPage";
import PaymentFailedPage from "./pages/PaymentFailedPage";
import PaymentProcessingPage from "./pages/PaymentProcessingPage";

function App() {
  return (
    <Routes>
      {/* Home */}
      <Route path="/" element={<HomePage />} />

      {/* Shop */}
      <Route path="/shop" element={<ProductsPage />} />

      {/* Product Details */}
      <Route
        path="/product/:productId"
        element={<ProductDetailsPage />}
      />

      {/* Cart */}
      <Route path="/cart" element={<CartPage />} />

      {/* Checkout */}
      <Route path="/checkout" element={<CheckoutPage />} />

      {/* Payment */}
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

      {/* Services */}
      <Route path="/services" element={<ServicesPage />} />
<Route path="/materials" element={<MaterialsPage />} />

      <Route
        path="/services/:serviceSlug"
        element={<ServiceDetailPage />}
      />

      {/* Contact */}
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/terms-and-conditions" element={<TermsConditionsPage />} />`r`n</Routes>
  );
}

export default App;


