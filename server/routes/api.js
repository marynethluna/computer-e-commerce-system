import { Router } from 'express';
import * as products from '../controllers/productController.js';
import * as cart from '../controllers/cartController.js';
import * as auth from '../controllers/authController.js';
import * as pwReset from '../controllers/passwordResetController.js';
import * as checkout from '../controllers/checkoutController.js';
import * as orders from '../controllers/orderController.js';
import * as coupons from '../controllers/couponController.js';
import * as reviews from '../controllers/reviewController.js';
import { getHome } from '../controllers/homeController.js';
import { getSession, clearRecentSearches, forkSession } from '../controllers/sessionController.js';
import * as account from '../controllers/accountController.js';
import * as support from '../controllers/supportController.js';
import * as notifications from '../controllers/notificationController.js';
import * as assistant from '../controllers/assistantController.js';
import { customerAuth, notInAdminTab } from '../middleware/customerAuth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { ai } from '../config/ai.js';
import { mongoRepo } from '../services/mongoRepo.js';
import { refreshCartFromDb } from '../services/cartService.js';

/** Signed-in customers: re-read the saved cart first, so all tabs of the same customer show the same cart. */
const freshCart = (req, _res, next) => refreshCartFromDb(req.session, mongoRepo).then(() => next(), next);

const r = Router();

r.get('/health', (_req, res) => res.json({ ok: true }));
r.get('/session', freshCart, getSession);
r.post('/session/fork', forkSession); // duplicated browser tab → its own copy of the login (client/src/lib/tabSession.js)
r.delete('/recent-searches', clearRecentSearches);
r.get('/home', getHome);

/* ── Products (Project B data) ── order matters: /category/:cat before /:id */
r.get('/categories', products.getCategories);
r.get('/brands', products.getBrands);
r.get('/products', products.getProducts);
r.get('/products/category/:cat', products.getProductsByCategory);
r.get('/products/:id', products.getProductById);
r.post('/products/:id/notify', products.notifyWhenAvailable); // "Notify me when available" (guests too)

/* ── Reviews (JanShop reviews table: completed-order buyers only) ── */
r.get('/products/:id/reviews', reviews.listReviews);
r.post('/products/:id/reviews', customerAuth, reviews.createReview);

/* ── Cart (Project A routes/web.php, 1:1) – public, session-based ── */
r.get('/cart', notInAdminTab, freshCart, cart.index); //                  GET  /cart
r.get('/cart/count', notInAdminTab, freshCart, cart.count);
r.get('/cart/clear', notInAdminTab, freshCart, cart.clear); //            GET  /cart/clear
r.post('/cart/add', notInAdminTab, freshCart, cart.add); //               POST /cart/add
r.post('/cart-ajax', notInAdminTab, freshCart, cart.ajax); //             POST /cart-ajax
r.get('/cart-actions.php', notInAdminTab, freshCart, cart.add); //        legacy aliases kept from Project A
r.post('/cart-actions.php', notInAdminTab, freshCart, cart.add);
r.post('/cart-actions-ajax.php', notInAdminTab, freshCart, cart.ajax);

/* ── Auth (session, Project A AuthController) ── */
r.post('/auth/login', notInAdminTab, auth.login);
r.post('/auth/register', notInAdminTab, auth.register);
r.post('/auth/forgot', notInAdminTab, pwReset.forgotPassword);
r.post('/auth/reset/verify', notInAdminTab, pwReset.verifyReset);
r.post('/auth/reset', notInAdminTab, pwReset.resetPassword);
r.get('/auth/logout', auth.logout);
r.post('/auth/logout', auth.logout);

/* ── customer.auth protected ── */
r.get('/checkout', customerAuth, freshCart, checkout.index);
r.post('/checkout', customerAuth, freshCart, checkout.store);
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

/* ── Support (returns, feedback, live chat, FAQs) ── */
r.get('/faqs', support.listFaqs);
r.get('/feedback/options', support.feedbackOptions);
r.post('/feedback', support.createFeedback);
/* AI Shopping Assistant (Gemini RAG) – separate from the live-support chat below; open to guests and admin tabs
 * (read-only product advice), rate-limited per session + IP */
const askLimit = rateLimit({
  name: 'ai-ask',
  windows: () => [[60_000, ai.ratePerMin], [3_600_000, ai.ratePerHour]],
  message: "You're sending questions a bit fast – please wait a moment and try again.",
});
r.post('/chat/ask', askLimit, assistant.ask);
r.get('/chat', notInAdminTab, support.chatMessages);
r.post('/chat', notInAdminTab, support.chatSend);
r.get('/returns/eligible', customerAuth, support.returnEligible);
r.get('/returns', customerAuth, support.listReturns);
r.post('/returns', customerAuth, support.createReturn);
r.post('/returns/:id/ship', customerAuth, support.returnStep('ship'));
r.post('/returns/:id/respond', customerAuth, support.returnStep('respond'));

export default r;
