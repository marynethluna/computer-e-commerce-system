import Product from '../models/Product.js';
import Faq from '../models/Faq.js';
import { storefront, shopList } from './catalogRules.js';
import { settings } from '../config/settings.js';
import { ETA_RULES } from './deliveryEta.js';

/**
 * Background knowledge for the AI assistant, built from the live database (no hardcoded products):
 *   • store facts (name, location, hours, contact, pages)
 *   • a compact list of EVERY product the store currently sells (id, name, brand, category, price, stock)
 *   • the store FAQs managed in Admin → FAQs (shipping, payment, warranty, returns, …)
 * Vector search still picks the few most relevant products for full details (description + specs);
 * this overview lets the assistant answer "do you have Logitech?", "cheapest keyboard?" or "do you deliver to Cebu?".
 * Cached for a short time; product cards are always re-read from MongoDB, so prices/stock on cards are live.
 */
export const STORE = {
  name: 'HEXORA TECH',
  tagline: 'Power Your Setup. Elevate Your Game.',
  about: 'Online store and pick-up shop for computer components and gaming peripherals in the Philippines. Prices are in Philippine pesos (₱).',
  address: 'Paragon Village, Brgy. Cabuco, Trece Martires City, Cavite',
  hours: 'Daily, 9:00 AM – 8:00 PM',
  phone: '0912-365-4789',
  email: 'support@hexoratech.ph',
  pages: 'Products (/products), category pages (/category/gpu, /category/cpu, /category/ram, /category/monitor, /category/keyboard, /category/mouse, /category/headset), Cart (/cart), My Account (/account): My Purchases (/account/orders – orders, tracking, cancel, "Order received", reviews, Returns tab), Addresses, Coupons (/account/coupons), Support, Profile; FAQ (/faq), Contact (/contact), About (/about).',
};

const h12 = (h) => `${((h + 11) % 12) + 1}:00 ${h < 12 ? 'AM' : h === 12 ? 'NN' : 'PM'}`;

/**
 * How the website actually works – generated from the code's own settings (config/settings.js, deliveryEta.js),
 * so the assistant can't drift from the real system even if an FAQ is edited. Takes priority over the FAQs.
 */
export function websiteFacts() {
  const R = ETA_RULES;
  return [
    `- Shopping: guests can browse and use the cart; logging in is required to check out. Customers tick the cart items to buy, then Checkout.`,
    `- Delivery methods: Delivery or free Store Pick-Up (at the store address above).`,
    `- Delivery fee: ₱${settings.deliveryFee} flat per order for EVERY delivery address – Cavite, Metro Manila, Laguna and other provinces alike; it does not depend on distance or courier. Free if the default address contains "${settings.freeDeliveryKeyword}", for store pick-up, or with a free-delivery coupon. Checkout shows the same fee.`,
    `- Delivery times: same-day (by ${h12(R.deliverByHour)}) for orders before ${h12(R.cutoffHour)} in ${R.sameDayCities.join(', ')} (${R.sameDayProvince}); next day for the rest of ${R.nextDayProvinces.join(', ')} or orders after the cut-off; other provinces ${R.provincialDays[0]}–${R.provincialDays[1]} business days via partner courier. Online payments count from payment submission. Preferred delivery time slots can be chosen at checkout. Exact estimates show on product pages and at checkout.`,
    `- Pick-up: ready ${R.pickupPrepMinutes[0]}–${R.pickupPrepMinutes[1]} minutes after the store sees the order (orders from ${h12(R.openHour)} until ${h12(R.pickupLastOrderHour)}); orders placed after ${h12(R.pickupLastOrderHour)} or before opening are ready by ${h12(R.openHour + 1)}; the customer is notified when it's "Ready for pick-up".`,
    `- Payment: Cash on Delivery (pay at the store for pick-up), GCash, Maya, Bank Transfer (BDO / BPI). For GCash, Maya and bank transfer, the payment step (store account details + reference number) opens on the checkout page right after "Place order & pay" (or later via My Purchases → To Pay → Pay now); online payments are verified by the store; unpaid online orders are cancelled automatically after ${settings.paymentDeadlineHours} hours. No installment plans, credit-card gateway or cash-back programs.`,
    `- Order statuses: Pending confirmation → Preparing → Ready to ship → Shipped → In transit → Out for delivery → Delivered → Completed (pick-up: Ready for pick-up → Picked up). Shipped orders have a "Track order" button. Customers tap "Order received"; otherwise orders complete automatically ${settings.autoCompleteDays} days after delivery.`,
    `- Cancelling: instant while "Pending confirmation"; while "Preparing"/"Ready to ship" the customer sends a cancellation request the store approves or declines; not possible after shipping. Paid online orders get a refund record automatically.`,
    `- Returns/refunds: within ${settings.returnWindowDays} days after the order is completed, from My Account → My Purchases → Returns, with photos; refunds go to the original payment method (COD via GCash, Maya or bank transfer).`,
    `- Coupons: claimed on the home page while logged in, kept in My Account → Coupons, applied on the checkout page (Order summary → Coupon); one coupon per order.`,
    `- Reviews: customers can review products from completed orders.`,
    `- Out of stock: "Notify me when available" on the product page sends one message when it's back.`,
    `- Support: Live chat with a person (the "Talk to a person" link under this chat, or "Live chat" on the Contact / My Account → Support pages), phone, email. There is NO support-ticket system, no PC building/installation service, no trade-ins and no pre-orders/reservations.`,
  ].join('\n');
}

const CACHE_MS = 30_000;
const MAX_PRODUCTS = 300; // beyond this only the category summary is sent (keeps prompts small for big catalogues)
const MAX_FAQ_CHARS = 9000;
let cache = { at: 0, value: null, pending: null };

const peso = (n) => `₱${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const clean = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

async function build() {
  const [docs, faqs] = await Promise.all([
    Product.find(storefront()).sort({ category: 1, price: 1, _id: 1 }),
    Faq.find().sort({ category: 1, sort_order: 1, created_at: 1 }).lean(),
  ]);
  const products = await shopList(docs);

  // category summary: count, price range, brands
  const cats = new Map();
  for (const p of products) {
    const c = cats.get(p.category) || { n: 0, inStock: 0, min: Infinity, max: 0, brands: new Set() };
    c.n += 1;
    if (p.available_stock > 0) c.inStock += 1;
    c.min = Math.min(c.min, p.price);
    c.max = Math.max(c.max, p.price);
    if (p.brand) c.brands.add(p.brand);
    cats.set(p.category, c);
  }
  const summary = [...cats].map(([cat, c]) => `- ${cat}: ${c.n} products (${c.inStock} in stock), ${peso(c.min)} – ${peso(c.max)}; brands: ${[...c.brands].join(', ') || 'n/a'}`);

  const list = products.slice(0, MAX_PRODUCTS).map((p) => {
    const stock = p.available_stock <= 0 ? 'out of stock' : p.available_stock <= 5 ? `only ${p.available_stock} left` : `in stock (${p.available_stock})`;
    return `${p.id} | ${clean(p.name, 120)} | ${clean(p.brand, 40) || '-'} | ${p.category} | ${peso(p.price)} | ${stock}`;
  });

  let faqText = '';
  for (const f of faqs) {
    const line = `Q (${clean(f.category, 40)}): ${clean(f.question, 300)}\nA: ${clean(f.answer, 700)}\n`;
    if (faqText.length + line.length > MAX_FAQ_CHARS) break;
    faqText += line;
  }

  const text = [
    '<store>',
    `Name: ${STORE.name} – "${STORE.tagline}"`,
    `About: ${STORE.about}`,
    `Address / pick-up: ${STORE.address}`,
    `Hours: ${STORE.hours}`,
    `Contact: ${STORE.phone} · ${STORE.email}`,
    `Website pages: ${STORE.pages}`,
    '',
    'How the website works (from the system itself – this wins if an FAQ says something different):',
    websiteFacts(),
    '',
    'FAQs:',
    faqText.trim() || '(none)',
    '</store>',
    '',
    `<catalogue> (every product HEXORA TECH sells right now – ${products.length} total; format: id | name | brand | category | price | stock)`,
    'Categories:',
    ...summary,
    '',
    ...(products.length > MAX_PRODUCTS ? [`(showing the first ${MAX_PRODUCTS})`] : []),
    ...list,
    '</catalogue>',
  ].join('\n');

  return { text, ids: new Set(products.map((p) => Number(p.id))) };
}

/**
 * { text, ids } – refreshed every ~30 s in the background: a shopper never waits for the rebuild once it has been built
 * (stale-while-revalidate). Never throws: on a DB error the assistant still works with vector search only.
 */
export async function storeKnowledge() {
  const fresh = cache.value && Date.now() - cache.at < CACHE_MS;
  if (fresh) return cache.value;
  refresh();
  return cache.value || cache.pending;
}

function refresh() {
  if (!cache.pending) {
    cache.pending = build()
      .then((value) => {
        cache = { at: Date.now(), value, pending: null };
        return value;
      })
      .catch((e) => {
        console.warn(`⚠️  AI assistant: couldn't load the store overview – ${e.message}`);
        cache.pending = null;
        return cache.value || { text: '', ids: new Set() };
      });
  }
  return cache.pending;
}

/** Build the overview once at server start so the first question doesn't wait for it. */
export function warmStoreKnowledge() {
  return refresh();
}

export function clearStoreKnowledge() {
  cache = { at: 0, value: null, pending: null };
}
