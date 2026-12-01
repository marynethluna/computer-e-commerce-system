/** ₱ formatting identical to PHP number_format($n, 2) */
export const money = (n) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const peso = (n) => `₱${money(n)}`;

export const FALLBACK_IMG = '/brand/hexora-mark-light.png';
export const imgSrc = (p) =>
  p?.image_url || (p?.image ? (/^(\/uploads\/|https?:|data:)/.test(p.image) ? p.image : `/images/products/${p.image}`) : FALLBACK_IMG);

/** Brand shown on product cards: explicit `brand` field if the product has one, otherwise the first word of its name. */
export const brandOf = (p) => p?.brand || String(p?.name || '').trim().split(/\s+/)[0] || '';

/** Stock availability label + semantic tone, shared by cards, detail page and cart. */
export const stockInfo = (stock) => {
  const n = Number(stock) || 0;
  if (n <= 0) return { label: 'Out of stock', tone: 'danger', n };
  if (n <= 5) return { label: `Only ${n} left`, tone: 'warning', n };
  return { label: 'In stock', tone: 'success', n };
};
export const toneText = { success: 'text-success', warning: 'text-warning', danger: 'text-danger' };
export const toneDot = { success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' };

/** "Dec 15, 2026" for an expected restock date (API only sends dates that are today or later). */
export const restockDay = (d) => (d ? new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' }) : '');
