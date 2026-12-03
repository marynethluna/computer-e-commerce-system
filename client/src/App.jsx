import { lazy, Suspense } from "react";
import { Routes, Route, Navigate, useParams } from "react-router-dom";
import Layout from "./components/Layout";
import CustomerOnly from "./components/CustomerOnly";
import ChatWidget from "./components/ChatWidget";
import Home from "./pages/Home";
import Products from "./pages/Products";
import Category from "./pages/Category";
import ProductDetail from "./pages/ProductDetail";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Orders, { OrderDetail } from "./pages/Orders";
import { About, Faq, Contact, Privacy, Terms } from "./pages/Static";
import NotFound from "./pages/NotFound";
import AccountLayout from "./pages/account/AccountLayout";
import Overview from "./pages/account/Overview";
import OrdersTab from "./pages/account/OrdersTab";
import AddressesTab from "./pages/account/AddressesTab";
import CouponsTab from "./pages/account/CouponsTab";
import SupportTab from "./pages/account/SupportTab";
import ForgotPassword from "./pages/ForgotPassword";
import ProfileTab from "./pages/account/ProfileTab";

// Admin panel is code-split so shoppers never download it
const AdminApp = lazy(() => import("./admin/AdminApp"));
const AdminFallback = () => <div className="min-h-screen bg-canvas" />;

// Legacy Project B URLs (cpu.php, gpu.php …) → new category routes
const LegacyCategory = () => (
  <Navigate to={`/category/${useParams().page.replace(".php", "")}`} replace />
);

/** Route map mirrors Project A's routes/web.php storefront section. */
export default function App() {
  return (
    <>
      <Routes>
        <Route
          path="admin/*"
          element={
            <Suspense fallback={<AdminFallback />}>
              <AdminApp />
            </Suspense>
          }
        />
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="products" element={<Products />} />
          <Route path="category/:cat" element={<Category />} />
          <Route path="product/:slug" element={<ProductDetail />} />
          {/* customer-only pages – "Access denied" in a tab that is being used as the admin */}
          <Route element={<CustomerOnly />}>
            <Route path="cart" element={<Cart />} />
            <Route path="checkout" element={<Checkout />} />
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route path="forgot-password" element={<ForgotPassword />} />
            <Route path="reset-password" element={<ForgotPassword />} />
            <Route path="account" element={<AccountLayout />}>
              <Route index element={<Overview />} />
              <Route path="orders" element={<OrdersTab />} />
              <Route path="addresses" element={<AddressesTab />} />
              <Route path="coupons" element={<CouponsTab />} />
              <Route path="support" element={<SupportTab />} />
              <Route path="profile" element={<ProfileTab />} />
            </Route>
            <Route path="orders" element={<Orders />} />
            <Route path="orders/:orderNumber" element={<OrderDetail />} />
          </Route>
          <Route path="about" element={<About />} />
          <Route path="faq" element={<Faq />} />
          <Route path="contact" element={<Contact />} />
          <Route
            path="contact-support"
            element={<Navigate to="/contact" replace />}
          />
          <Route path="privacy" element={<Privacy />} />
          <Route path="terms" element={<Terms />} />
          <Route path=":page" element={<LegacyOrNotFound />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      {/* HEXORA AI Shopping Assistant – floating "Chat with us" launcher, shown on the home page only */}
      <ChatWidget />
    </>
  );
}

function LegacyOrNotFound() {
  const { page } = useParams();
  return /^(cpu|gpu|monitor|ram|mouse|keyboard|headset)\.php$/.test(page) ? (
    <LegacyCategory />
  ) : (
    <NotFound />
  );
}
