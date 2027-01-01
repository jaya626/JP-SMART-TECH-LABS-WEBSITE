
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";

import { queryClient } from "./lib/queryClient";
import { keepCatalog } from "./lib/savedCatalog";
import { prefetchCategories } from "./queries/catalog";

import App from "./App";
import Analytics from "./components/common/Analytics";
import CookieConsent from "./components/common/CookieConsent";
import "./styles/theme.css";
import "./styles/global.css";

keepCatalog(queryClient);
if (/^\/(shop\/?)?$/.test(window.location.pathname)) prefetchCategories(queryClient);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
        <CookieConsent />
        <Analytics />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
