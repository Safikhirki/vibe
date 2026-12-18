import React, { useEffect } from "react";
import { createRoot } from "react-dom/client";
import * as Sentry from "@sentry/react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { StoreProvider } from "./context/StoreContext";
import { Header, Footer, ToastBanner } from "./components/Layout";
import {
  Home,
  Shop,
  ProductDetail,
  Cart,
  Wishlist,
  Checkout,
  Empty,
} from "./pages/Storefront";
import { AccountPage, TrackOrderPage } from "./pages/Account";
import { AdminDashboard } from "./pages/AdminDashboard";
import { InvoicePage } from "./pages/InvoicePage";
import { GatewaySandboxPage } from "./pages/GatewaySandboxPage";
import { OrderConfirmPage } from "./pages/OrderConfirmPage";
import { PolicyPage } from "./pages/Policies";
import { Analytics } from "./components/Analytics";
import "./index.css";

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.MODE,
  });
}

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);
  return null;
}

function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Analytics />
        <Header />
        <ToastBanner />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/category/:slug" element={<Shop />} />
          <Route path="/product/:slugAndId" element={<ProductDetail />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/checkout/gateway" element={<GatewaySandboxPage />} />
          <Route path="/invoice/:orderNumber" element={<InvoicePage />} />
          <Route path="/confirm-order/:token" element={<OrderConfirmPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/track" element={<TrackOrderPage />} />
          <Route path="/track/:orderNumber" element={<TrackOrderPage />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/privacy" element={<PolicyPage kind="privacy" />} />
          <Route path="/terms" element={<PolicyPage kind="terms" />} />
          <Route path="/returns" element={<PolicyPage kind="returns" />} />
          <Route path="/cookies" element={<PolicyPage kind="cookies" />} />
          <Route
            path="*"
            element={
              <Empty
                icon="🧭"
                title="Page not found"
                sub="Let's get you back to the good stuff."
              />
            }
          />
        </Routes>
        <Footer />
      </BrowserRouter>
    </StoreProvider>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);