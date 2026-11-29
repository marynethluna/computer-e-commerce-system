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

export const OrdersAPI = {
  receive: (orderNumber) => api.post(`/orders/${encodeURIComponent(orderNumber)}/receive`),
};

/** Project A cart endpoints (POST /cart-ajax actions, GET /cart, GET /cart/clear, POST /cart/add) */
export const CartAPI = {
  index: () => api.get('/cart'),
  ajax: (action, payload = {}) => api.post('/cart-ajax', { action, ...payload }),
  add: (id, qty = 1, redirect) => api.post('/cart/add', { id, qty, redirect }),
  clear: () => api.get('/cart/clear'),
};
