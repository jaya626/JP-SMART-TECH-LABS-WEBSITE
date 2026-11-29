
import { Routes, Route } from "react-router-dom";

import HomePage from "./pages/HomePage";
import ProductsPage from "./pages/ProductsPage";
import ServicesPage from "./pages/ServicesPage";
import ServiceDetailPage from "./pages/ServiceDetailPage";
import ContactPage from "./pages/ContactPage";
import ProductDetailsPage from "./pages/ProductDetailsPage";
import CartPage from "./pages/CartPage";

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />

      {/* Shop */}
      <Route path="/shop" element={<ProductsPage />} />
      <Route
       path="/product/:productId"
       element={<ProductDetailsPage />}
       />

       <Route path="/cart" element={<CartPage />} />
       

      {/* Services */}
      <Route path="/services" element={<ServicesPage />} />
      <Route
        path="/services/:serviceSlug"
        element={<ServiceDetailPage />}
      />

      {/* Contact */}
      <Route path="/contact" element={<ContactPage />} />
    </Routes>
  );
}

export default App;
