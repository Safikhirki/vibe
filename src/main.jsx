import React, { useEffect } from "react";
import { createRoot } from "react-dom/client";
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
import "./index.css";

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
        <Header />
        <ToastBanner />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/product/:id" element={<ProductDetail />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/track" element={<TrackOrderPage />} />
          <Route path="/track/:orderNumber" element={<TrackOrderPage />} />
          <Route path="/admin" element={<AdminDashboard />} />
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