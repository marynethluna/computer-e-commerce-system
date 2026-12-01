/**
 * Tiny fetch wrapper. Requests go to relative /api URLs (proxied by Vite in dev, same origin in prod),
 * so the express-session cookie is first-party – just like Laravel's session cookie.
 */
export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request(method, url, body) {
  const res = await fetch(`/api${url}`, {
    method,
    credentials: 'include',
    headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) throw new ApiError(data?.message || `Request failed (${res.status})`, res.status, data);
  return data;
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
  /** Demo payment simulator – creates a SIMULATED payment that still needs admin confirmation */
  simulatePay: (orderNumber) => api.post(`/orders/${encodeURIComponent(orderNumber)}/pay`, { simulate: true }),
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

/** Support: tickets, returns, feedback, live chat, FAQs */
export const SupportAPI = {
  faqs: () => api.get('/faqs'),
  feedbackOptions: () => api.get('/feedback/options'),
  sendFeedback: (data) => api.post('/feedback', data),
  ticketOptions: () => api.get('/tickets/options'),
  tickets: () => api.get('/tickets'),
  ticket: (id) => api.get(`/tickets/${id}`),
  createTicket: (data) => api.post('/tickets', data),
  replyTicket: (id, message) => api.post(`/tickets/${id}/reply`, { message }),
  closeTicket: (id) => api.post(`/tickets/${id}/close`),
  reopenTicket: (id) => api.post(`/tickets/${id}/reopen`),
  returnEligible: () => api.get('/returns/eligible'),
  returns: () => api.get('/returns'),
  createReturn: (data) => api.post('/returns', data),
  shipReturn: (id, data) => api.post(`/returns/${id}/ship`, data),
  respondReturn: (id, data) => api.post(`/returns/${id}/respond`, data),
  history: () => api.get('/support/history'),
  chat: (after) => api.get(`/chat${qs({ after })}`),
  sendChat: (message, name) => api.post('/chat', { message, name }),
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
  /** { sku?, quantity (+ restock / − write-off), note } */
  adjustStock: (id, data) => api.post(`/admin/products/${id}/stock`, data),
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
  tickets: (params) => api.get(`/admin/tickets${qs(params)}`),
  ticket: (id) => api.get(`/admin/tickets/${id}`),
  replyTicket: (id, message, status) => api.post(`/admin/tickets/${id}/reply`, { message, status }),
  setTicketStatus: (id, status) => api.put(`/admin/tickets/${id}/status`, { status }),
  returns: (params) => api.get(`/admin/returns${qs(params)}`),
  /** action: review | request_info | approve | reject | receive | refund_start | refund_complete | complete */
  returnAction: (id, action, data = {}) => api.post(`/admin/returns/${id}/${action}`, data),
  chats: () => api.get('/admin/live-chat'),
  chatThread: (key, after) => api.get(`/admin/live-chat/${encodeURIComponent(key)}${qs({ after })}`),
  chatReply: (key, message) => api.post(`/admin/live-chat/${encodeURIComponent(key)}`, { message }),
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
  /** sku – the chosen variation (required for products with variations) */
  add: (id, qty = 1, redirect, sku) => api.post('/cart/add', { id, qty, redirect, ...(sku ? { sku } : {}) }),
  clear: () => api.get('/cart/clear'),
};
