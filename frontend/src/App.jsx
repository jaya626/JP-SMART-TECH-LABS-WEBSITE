import { Routes, Route } from "react-router-dom";

import HomePage from "./pages/HomePage";
import AboutPage from "./pages/AboutPage";
import CustomerAccountPage from "./pages/customer/CustomerAccountPage";

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route
        path="/customer-account"
        element={<CustomerAccountPage />}
      />
    </Routes>
  );
}

export default App;
