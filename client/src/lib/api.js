/**
 * Tiny fetch wrapper. Requests go to relative /api URLs (proxied by Vite in dev, same origin in prod).
 *
 * Per-tab logins: instead of one shared session cookie, every tab sends its OWN session id (sessionStorage, see
 * lib/tabSession.js) as `X-Session-Id` together with `X-Tab-Session: 1`; the server answers a new/rotated/ended
 * session in the `X-Session-Id` response header, which is stored for this tab only.
 */
import { getTabRole } from './tabRole';
import { getSid, setSid, initTabSession, TAB_INSTANCE } from './tabSession';

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function send(method, url, body) {
  const sid = getSid();
  const res = await fetch(`/api${url}`, {
    method,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      'X-Tab-Session': '1',
      'X-Tab-Id': TAB_INSTANCE,
      ...(sid ? { 'X-Session-Id': sid } : {}),
      ...(getTabRole() ? { 'X-Tab-Role': getTabRole() } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  // only the answer to the CURRENT session may change it (a slow request sent before a login/logout must not undo it)
  if (res.headers.has('X-Session-Id') && getSid() === sid) setSid(res.headers.get('X-Session-Id'));
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) throw new ApiError(data?.message || `Request failed (${res.status})`, res.status, data);
  return data;
}

// A duplicated browser tab starts with a copy of the other tab's session id → give it its own copy first.
const ready = initTabSession(() => send('POST', '/session/fork', {}).then((d) => d?.sid || ''));

async function request(method, url, body) {
  await ready;
  return send(method, url, body);
}

export const api = {
  get: (url) => request('GET', url),
  post: (url, body = {}) => request('POST', url, body),
  put: (url, body = {}) => request('PUT', url, body),
  del: (url) => request('DELETE', url),
};

const qs = (params = {}) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null));
  return q.toString() ? `?${q}` : '';
};

/* ---- Typed helpers ---- */
export const ProductsAPI = {
  list: (params = {}) => api.get(`/products?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`),
  byId: (id) => api.get(`/products/${encodeURIComponent(id)}`),
  byCategory: (cat) => api.get(`/products/category/${encodeURIComponent(cat)}`),
  /** "Notify me when available" – { channel: 'email'|'sms', contact } */
  notify: (id, body) => api.post(`/products/${encodeURIComponent(id)}/notify`, body),
  categories: () => api.get('/categories'),
  brands: (category) => api.get(`/brands${category ? `?category=${encodeURIComponent(category)}` : ''}`),
};

/** Product reviews (JanShop reviews table: only customers with a completed order can post). */
export const ReviewsAPI = {
  list: (productId) => api.get(`/products/${encodeURIComponent(productId)}/reviews`),
  create: (productId, rating, review) => api.post(`/products/${encodeURIComponent(productId)}/reviews`, { rating, review }),
};

/** My Purchases – lifecycle actions are validated server-side (services/orderService.js). */
export const OrdersAPI = {
  list: () => api.get('/orders'),
  show: (orderNumber) => api.get(`/orders/${encodeURIComponent(orderNumber)}`),
  pay: (orderNumber, reference) => api.post(`/orders/${encodeURIComponent(orderNumber)}/pay`, { reference }),
  receive: (orderNumber) => api.post(`/orders/${encodeURIComponent(orderNumber)}/receive`),
  cancel: (orderNumber, reason) => api.post(`/orders/${encodeURIComponent(orderNumber)}/cancel`, { reason }),
  review: (orderNumber, data) => api.post(`/orders/${encodeURIComponent(orderNumber)}/reviews`, data),
};

/** Customer notifications (header bell). */
export const NotificationsAPI = {
  list: (limit = 20) => api.get(`/notifications?limit=${limit}`),
  read: (id) => api.post(`/notifications/${id}/read`),
  readAll: () => api.post('/notifications/read-all'),
};

/** Customer dashboard (Project A ProfileController & friends) */
export const AccountAPI = {
  overview: () => api.get('/account/overview'),
  profile: () => api.get('/account/profile'),
  updateProfile: (data) => api.put('/account/profile', data),
  changePassword: (data) => api.post('/account/password', data),
  uploadAvatar: (image) => api.post('/account/avatar', { image }),
  removeAvatar: () => api.del('/account/avatar'),
  coupons: () => api.get('/account/coupons'),
  addresses: () => api.get('/addresses'),
  addAddress: (data) => api.post('/addresses', data),
  updateAddress: (id, data) => api.put(`/addresses/${id}`, data),
  setDefaultAddress: (id) => api.post(`/addresses/${id}/default`),
  deleteAddress: (id) => api.del(`/addresses/${id}`),
};

/** Support: returns, feedback, live chat, FAQs */
export const SupportAPI = {
  faqs: () => api.get('/faqs'),
  feedbackOptions: () => api.get('/feedback/options'),
  sendFeedback: (data) => api.post('/feedback', data),
  returnEligible: () => api.get('/returns/eligible'),
  returns: () => api.get('/returns'),
  createReturn: (data) => api.post('/returns', data),
  shipReturn: (id, data) => api.post(`/returns/${id}/ship`, data),
  respondReturn: (id, data) => api.post(`/returns/${id}/respond`, data),
  chat: (after) => api.get(`/chat${qs({ after })}`),
  sendChat: (message, name, attachments) => api.post('/chat', { message, name, attachments }),
};

/** AI Shopping Assistant (Gemini RAG on the server – the API key never reaches the browser) */
export const AssistantAPI = {
  /** history: [{ role: 'user'|'assistant', content }] (most recent last) → { reply, products } */
  ask: (message, history = []) => api.post('/chat/ask', { message, history }),
};

/** Admin panel (/api/admin/*, separate admin session) */
export const AdminAPI = {
  me: () => api.get('/admin/me'),
  login: (email, password) => api.post('/admin/login', { email, password }),
  logout: () => api.post('/admin/logout'),
  updateProfile: (data) => api.put('/admin/profile', data),
  uploadAvatar: (image) => api.post('/admin/profile/avatar', { image }),
  removeAvatar: () => api.del('/admin/profile/avatar'),
  dashboard: () => api.get('/admin/dashboard'),
  reports: (params) => api.get(`/admin/reports${qs(params)}`),
  products: (params) => api.get(`/admin/products${qs(params)}`),
  createProduct: (data) => api.post('/admin/products', data),
  updateProduct: (id, data) => api.put(`/admin/products/${id}`, data),
  toggleProduct: (id) => api.post(`/admin/products/${id}/toggle`),
  deleteProduct: (id) => api.del(`/admin/products/${id}`),
  stockHistory: (id) => api.get(`/admin/products/${id}/stock`),
  /** write-off only: { quantity (negative), note } – new stock goes through Restock (quickRestock) */
  adjustStock: (id, data) => api.post(`/admin/products/${id}/stock`, data),
  stockAlerts: (params) => api.get(`/admin/stock-alerts${qs(params)}`),
  runStockAlerts: () => api.post('/admin/stock-alerts/run'),
  /** Restock suggestion for one product: { level: 'all', product_id } */
  restockMonitor: (params) => api.get(`/admin/restocks/monitor${qs(params)}`),
  /** { product_id, qty, note?, key? } – adds the units to stock right away */
  quickRestock: (data) => api.post('/admin/restocks/quick', data),
  refunds: (params) => api.get(`/admin/refunds${qs(params)}`),
  orders: (params) => api.get(`/admin/orders${qs(params)}`),
  order: (id) => api.get(`/admin/orders/${id}`),
  /** action: confirm | cancel | payment | preparation | ready | shipment | ship | tracking | cod | cancel-request | refund */
  orderAction: (id, action, data = {}) => api.post(`/admin/orders/${id}/${action}`, data),
  customers: (params) => api.get(`/admin/customers${qs(params)}`),
  customer: (id) => api.get(`/admin/customers/${id}`),
  toggleCustomer: (id) => api.post(`/admin/customers/${id}/toggle`),
  promotions: () => api.get('/admin/promotions'),
  createPromotion: (data) => api.post('/admin/promotions', data),
  updatePromotion: (id, data) => api.put(`/admin/promotions/${id}`, data),
  deletePromotion: (id) => api.del(`/admin/promotions/${id}`),
  reviews: (params) => api.get(`/admin/reviews${qs(params)}`),
  replyReview: (id, admin_reply) => api.put(`/admin/reviews/${id}`, { admin_reply }),
  deleteReview: (id) => api.del(`/admin/reviews/${id}`),
  notifications: (params) => api.get(`/admin/notifications${qs(params)}`),
  readNotification: (id) => api.post(`/admin/notifications/${id}/read`),
  readAllNotifications: () => api.post('/admin/notifications/read-all'),
  deleteNotification: (id) => api.del(`/admin/notifications/${id}`),
  returns: (params) => api.get(`/admin/returns${qs(params)}`),
  /** action: review | request_info | approve | reject | receive | refund_start | refund_complete | complete */
  returnAction: (id, action, data = {}) => api.post(`/admin/returns/${id}/${action}`, data),
  chats: () => api.get('/admin/live-chat'),
  chatThread: (key, after) => api.get(`/admin/live-chat/${encodeURIComponent(key)}${qs({ after })}`),
  chatReply: (key, message, attachments) => api.post(`/admin/live-chat/${encodeURIComponent(key)}`, { message, attachments }),
  chatDelete: (key) => api.del(`/admin/live-chat/${encodeURIComponent(key)}`),
  feedback: (params) => api.get(`/admin/feedback${qs(params)}`),
  deleteFeedback: (id) => api.del(`/admin/feedback/${id}`),
  faqs: () => api.get('/admin/faqs'),
  createFaq: (data) => api.post('/admin/faqs', data),
  updateFaq: (id, data) => api.put(`/admin/faqs/${id}`, data),
  deleteFaq: (id) => api.del(`/admin/faqs/${id}`),
};

/** Project A cart endpoints (POST /cart-ajax actions, GET /cart, GET /cart/clear, POST /cart/add) */
export const CartAPI = {
  index: () => api.get('/cart'),
  ajax: (action, payload = {}) => api.post('/cart-ajax', { action, ...payload }),
  add: (id, qty = 1, redirect) => api.post('/cart/add', { id, qty, redirect }),
  clear: () => api.get('/cart/clear'),
};
