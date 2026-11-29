import { Router } from 'express';
import * as products from '../controllers/productController.js';
import * as cart from '../controllers/cartController.js';
import * as auth from '../controllers/authController.js';
import * as checkout from '../controllers/checkoutController.js';
import * as orders from '../controllers/orderController.js';
import * as coupons from '../controllers/couponController.js';
import * as reviews from '../controllers/reviewController.js';
import { getHome } from '../controllers/homeController.js';
import { getSession } from '../controllers/sessionController.js';
import { customerAuth } from '../middleware/customerAuth.js';

const r = Router();

r.get('/health', (_req, res) => res.json({ ok: true }));
r.get('/session', getSession);
r.get('/home', getHome);

/* ── Products (Project B data) ── order matters: /category/:cat before /:id */
r.get('/categories', products.getCategories);
r.get('/brands', products.getBrands);
r.get('/products', products.getProducts);
r.get('/products/category/:cat', products.getProductsByCategory);
r.get('/products/:id', products.getProductById);

/* ── Reviews (JanShop reviews table: completed-order buyers only) ── */
r.get('/products/:id/reviews', reviews.listReviews);
r.post('/products/:id/reviews', customerAuth, reviews.createReview);

/* ── Cart (Project A routes/web.php, 1:1) – public, session-based ── */
r.get('/cart', cart.index); //                  GET  /cart
r.get('/cart/count', cart.count);
r.get('/cart/clear', cart.clear); //            GET  /cart/clear
r.post('/cart/add', cart.add); //               POST /cart/add
r.post('/cart-ajax', cart.ajax); //             POST /cart-ajax
r.get('/cart-actions.php', cart.add); //        legacy aliases kept from Project A
r.post('/cart-actions.php', cart.add);
r.post('/cart-actions-ajax.php', cart.ajax);

/* ── Auth (session, Project A AuthController) ── */
r.post('/auth/login', auth.login);
r.post('/auth/register', auth.register);
r.get('/auth/logout', auth.logout);
r.post('/auth/logout', auth.logout);

/* ── customer.auth protected ── */
r.get('/checkout', customerAuth, checkout.index);
r.post('/checkout', customerAuth, checkout.store);
r.get('/orders', customerAuth, orders.myOrders);
r.get('/orders/:orderNumber', customerAuth, orders.showOrder);
r.post('/orders/:orderNumber/receive', customerAuth, orders.receiveOrder);
r.post('/coupons/claim', customerAuth, coupons.claim);

export default r;
