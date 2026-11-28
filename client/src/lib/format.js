/** ₱ formatting identical to PHP number_format($n, 2) */
export const money = (n) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const peso = (n) => `₱${money(n)}`;
export const imgSrc = (p) => p?.image_url || (p?.image ? `/images/products/${p.image}` : '/images/products/herobanner.png');
export const FALLBACK_IMG = '/images/products/herobanner.png';
