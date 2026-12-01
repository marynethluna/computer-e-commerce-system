import { Router } from 'express';
import * as products from '../controllers/productController.js';
import * as cart from '../controllers/cartController.js';
import * as auth from '../controllers/authController.js';
import * as checkout from '../controllers/checkoutController.js';
import * as orders from '../controllers/orderController.js';
import * as coupons from '../controllers/couponController.js';
import * as reviews from '../controllers/reviewController.js';
import { getHome } from '../controllers/homeController.js';
import { getSession, clearRecentSearches } from '../controllers/sessionController.js';
import * as account from '../controllers/accountController.js';
import * as support from '../controllers/supportController.js';
import * as notifications from '../controllers/notificationController.js';
import { customerAuth } from '../middleware/customerAuth.js';

const r = Router();

r.get('/health', (_req, res) => res.json({ ok: true }));
r.get('/session', getSession);
r.delete('/recent-searches', clearRecentSearches);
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
/* My Purchases – customers only reach their own orders (user_id from the session) */
r.get('/orders', customerAuth, orders.myOrders);
r.get('/orders/:orderNumber', customerAuth, orders.showOrder);
r.post('/orders/:orderNumber/pay', customerAuth, orders.payOrder);
r.post('/orders/:orderNumber/cancel', customerAuth, orders.cancelOrder);
r.post('/orders/:orderNumber/receive', customerAuth, orders.receiveOrder);
r.post('/orders/:orderNumber/reviews', customerAuth, orders.reviewItem);
r.get('/notifications', customerAuth, notifications.list);
r.post('/notifications/read-all', customerAuth, notifications.readAll);
r.post('/notifications/:id/read', customerAuth, notifications.read);
r.post('/coupons/claim', customerAuth, coupons.claim);

/* ── Customer dashboard (Project A ProfileController & friends) ── */
r.get('/account/overview', customerAuth, account.overview);
r.get('/account/profile', customerAuth, account.getProfile);
r.put('/account/profile', customerAuth, account.updateProfile);
r.post('/account/password', customerAuth, account.changePassword);
r.post('/account/avatar', customerAuth, account.uploadAvatar);
r.delete('/account/avatar', customerAuth, account.removeAvatar);
r.get('/account/coupons', customerAuth, account.myCoupons);
r.get('/addresses', customerAuth, account.listAddresses);
r.post('/addresses', customerAuth, account.createAddress);
r.put('/addresses/:id', customerAuth, account.updateAddress);
r.post('/addresses/:id/default', customerAuth, account.setDefaultAddress);
r.delete('/addresses/:id', customerAuth, account.deleteAddress);

/* ── Support (tickets, returns, feedback, live chat, FAQs) ── */
r.get('/faqs', support.listFaqs);
r.get('/feedback/options', support.feedbackOptions);
r.post('/feedback', support.createFeedback);
r.get('/chat', support.chatMessages);
r.post('/chat', support.chatSend);
r.get('/tickets/options', support.ticketOptions);
r.get('/tickets', customerAuth, support.listTickets);
r.post('/tickets', customerAuth, support.createTicket);
r.get('/tickets/:id', customerAuth, support.showTicket);
r.post('/tickets/:id/reply', customerAuth, support.replyTicket);
r.post('/tickets/:id/close', customerAuth, support.setTicketOpen(false));
r.post('/tickets/:id/reopen', customerAuth, support.setTicketOpen(true));
r.get('/returns/eligible', customerAuth, support.returnEligible);
r.get('/returns', customerAuth, support.listReturns);
r.post('/returns', customerAuth, support.createReturn);
r.post('/returns/:id/ship', customerAuth, support.returnStep('ship'));
r.post('/returns/:id/respond', customerAuth, support.returnStep('respond'));
r.get('/support/history', customerAuth, support.supportHistory);

export default r;
