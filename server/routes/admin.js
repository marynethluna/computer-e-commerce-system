import { Router } from 'express';
import * as auth from '../controllers/admin/authController.js';
import * as dash from '../controllers/admin/dashboardController.js';
import * as catalog from '../controllers/admin/catalogController.js';
import * as ops from '../controllers/admin/ordersController.js';
import * as svc from '../controllers/admin/serviceController.js';
import * as restock from '../controllers/admin/restockController.js';
import { adminAuth } from '../middleware/adminAuth.js';

/** /api/admin/* – port of Project A's routes/web.php admin group (middleware 'admin.auth'). */
const r = Router();

r.post('/login', auth.login);
r.post('/logout', auth.logout);
r.get('/me', auth.me);

r.use(adminAuth);

r.put('/profile', auth.updateProfile);
r.post('/profile/avatar', auth.uploadAvatar);
r.delete('/profile/avatar', auth.removeAvatar);

r.get('/dashboard', dash.dashboard);
r.get('/reports', dash.reports);

r.get('/products', catalog.listProducts);
r.post('/products', catalog.createProduct);
r.put('/products/:id', catalog.updateProduct);
r.get('/products/:id/stock', catalog.stockHistory);
r.post('/products/:id/stock', catalog.adjustProductStock);
r.get('/products/:id/replacement', catalog.replacementSuggestion);
r.get('/stock-alerts', catalog.listStockAlerts);
r.post('/stock-alerts/run', catalog.runStockAlerts);
// Restocking (replenishment orders)
r.get('/restocks/monitor', restock.monitor);
r.get('/restocks', restock.listRestocks);
r.post('/restocks/quick', restock.quickRestock);
r.post('/restocks/:id/receive', restock.receive);
r.post('/restocks/:id/cancel', restock.cancel);
r.post('/products/:id/toggle', catalog.toggleProduct);
r.delete('/products/:id', catalog.deleteProduct);

r.get('/orders', ops.listOrders);
r.get('/orders/:id', ops.showOrder);
r.post('/orders/:id/:action', ops.orderAction); // confirm | cancel | payment | preparation | ready | shipment | ship | tracking | cod | cancel-request | refund
r.get('/refunds', ops.listRefunds);

r.get('/customers', ops.listCustomers);
r.get('/customers/:id', ops.showCustomer);
r.post('/customers/:id/toggle', ops.toggleCustomer);

r.get('/promotions', catalog.listPromotions);
r.post('/promotions', catalog.createPromotion);
r.put('/promotions/:id', catalog.updatePromotion);
r.delete('/promotions/:id', catalog.deletePromotion);

r.get('/reviews', svc.listReviews);
r.put('/reviews/:id', svc.replyReview);
r.delete('/reviews/:id', svc.deleteReview);

r.get('/notifications', svc.listNotifications);
r.post('/notifications/read-all', svc.readAllNotifications);
r.post('/notifications/:id/read', svc.readNotification);
r.delete('/notifications/:id', svc.deleteNotification);


r.get('/returns', svc.listReturns);
r.post('/returns/:id/:action', svc.returnAction); // resolve | reject (one-step flow) · legacy: review | request_info | approve | receive | refund_start | refund_complete | complete

r.get('/live-chat', svc.chatConversations);
r.get('/live-chat/:key', svc.chatThread);
r.post('/live-chat/:key', svc.chatReply);
r.delete('/live-chat/:key', svc.chatDelete);

r.get('/feedback', svc.listFeedback);
r.delete('/feedback/:id', svc.deleteFeedback);

r.get('/faqs', svc.listFaqs);
r.post('/faqs', svc.createFaq);
r.put('/faqs/:id', svc.updateFaq);
r.delete('/faqs/:id', svc.deleteFaq);

export default r;
