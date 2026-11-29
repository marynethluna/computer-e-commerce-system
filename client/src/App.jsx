import { Routes, Route, Navigate, useParams } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import Products from './pages/Products';
import Category from './pages/Category';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import Login from './pages/Login';
import Register from './pages/Register';
import Orders, { OrderDetail } from './pages/Orders';
import { About, Faq, Contact, Privacy, Terms } from './pages/Static';
import NotFound from './pages/NotFound';

// Legacy Project B URLs (cpu.php, gpu.php …) → new category routes
const LegacyCategory = () => <Navigate to={`/category/${useParams().page.replace('.php', '')}`} replace />;

/** Route map mirrors Project A's routes/web.php storefront section. */
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="products" element={<Products />} />
        <Route path="category/:cat" element={<Category />} />
        <Route path="product/:slug" element={<ProductDetail />} />
        <Route path="cart" element={<Cart />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:orderNumber" element={<OrderDetail />} />
        <Route path="about" element={<About />} />
        <Route path="faq" element={<Faq />} />
        <Route path="contact" element={<Contact />} />
        <Route path="contact-support" element={<Navigate to="/contact" replace />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="terms" element={<Terms />} />
        <Route path=":page" element={<LegacyOrNotFound />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

function LegacyOrNotFound() {
  const { page } = useParams();
  return /^(cpu|gpu|monitor|ram|mouse|keyboard|headset)\.php$/.test(page) ? <LegacyCategory /> : <NotFound />;
}
