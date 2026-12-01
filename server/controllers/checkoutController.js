/** Port of Project A CheckoutController (index + store). Protected by customerAuth. */
import mongoose from 'mongoose';
import User from '../models/User.js';
import Order from '../models/Order.js';
import CustomerAddress from '../models/CustomerAddress.js';
import { notifyAdmin, notifyCustomer } from '../helpers/notify.js';
import { initialPayment, reserveStock, StockError } from '../services/orderService.js';
import { redeem as redeemPromo, PromoError } from '../services/promoService.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { mongoRepo } from '../services/mongoRepo.js';
import { toInt, lineKey, parseKey, normalizeCart } from '../services/cartService.js';
import { openPayment } from '../services/paymentService.js';
import { settings } from '../config/settings.js';
import { deliveryEta, etaText, serviceName } from '../services/deliveryEta.js';

const fail = (res, message, redirect = null, status = 422) => res.status(status).json({ success: false, message, redirect });
const hasKeyword = (s) => Boolean(s) && String(s).toLowerCase().includes(settings.freeDeliveryKeyword.toLowerCase());

function promoTotals(promo, subtotal, deliveryFee) {
  let discount = 0;
  if (promo) {
    if (promo.is_free_delivery) deliveryFee = 0;
    discount = promo.discount_type === 'percentage' ? subtotal * (Number(promo.discount_value) / 100) : Number(promo.discount_value);
  }
  return { deliveryFee, discount, total: Math.max(0, subtotal + deliveryFee - discount) };
}

const imgUrl = (img) => (String(img || '').startsWith('/uploads/') ? img : `/images/products/${img}`);

/**
 * Selected cart lines priced from the CURRENT catalogue (current product price), with availability problems
 * collected so checkout can explain them before anything is reserved. The reservation inside the order
 * transaction is still the authoritative check (it uses the atomic stock filter).
 */
async function selectedLines(cart, selectedKeys) {
  const keys = selectedKeys.map((k) => String(parseKey(k).id));
  const products = await mongoRepo.findProductsByIds(cart.map((i) => toInt(i.id)));
  const items = [];
  const problems = [];
  let subtotal = 0;
  for (const item of cart) {
    const key = lineKey(item);
    if (!keys.includes(key)) continue;
    const prod = products.get(toInt(item.id));
    if (!prod) continue;
    const qty = toInt(item.qty);
    if (prod.is_active === false || prod.discontinued_at) problems.push(`${prod.name} is no longer sold.`);
    const stock = prod.stock;
    if (!problems.length && qty > stock) problems.push(stock > 0 ? `Only ${stock} left of ${prod.name} – you have ${qty} in your cart.` : `${prod.name} is out of stock.`);
    const price = Number(prod.price);
    const line = price * qty;
    const image = prod.image;
    items.push({ id: prod._id, key, name: prod.name, image, image_url: imgUrl(image), price, qty, line_total: line, stock });
    subtotal += line;
  }
  return { items, subtotal, problems };
}

/** GET /api/checkout?sel[]=19&sel[]=25  (Laravel: GET /checkout, form submitted from the cart page) */
export const index = asyncHandler(async (req, res) => {
  const userId = req.session.user_id;
  const cart = normalizeCart(req.session.cart);
  const rawSel = req.query.sel ?? req.query['sel[]'];
  const selectedKeys = [].concat(rawSel ?? req.session.selected_cart ?? []).map((k) => String(parseKey(k).id));
  req.session.selected_cart = selectedKeys;

  if (cart.length === 0) return fail(res, 'Your cart is empty', '/cart');
  const { items, subtotal, problems } = await selectedLines(cart, selectedKeys);
  if (items.length === 0) return fail(res, 'No items selected', '/cart');
  if (problems.length) return fail(res, problems.join(' '), '/cart', 409);

  const savedAddresses = await CustomerAddress.find({ user_id: userId }).lean();
  const defaultAddr = savedAddresses.find((a) => a.is_default) || savedAddresses[0] || null;
  const user = await User.findById(userId).lean();
  const isFreeZone = hasKeyword(defaultAddr?.address);

  let promo = null;
  if (req.session.applied_promo) {
    promo = await mongoRepo.validClaimedPromo(userId, req.session.applied_promo);
    if (!promo) delete req.session.applied_promo;
  }
  const { deliveryFee, discount, total } = promoTotals(promo, subtotal, isFreeZone ? 0 : settings.deliveryFee);

  res.json({
    success: true,
    cartItems: items,
    subtotal,
    deliveryFee,
    discount,
    total,
    baseDeliveryFee: settings.deliveryFee,
    freeDeliveryKeyword: settings.freeDeliveryKeyword,
    paymentDeadlineHours: settings.paymentDeadlineHours,
    isFreeZone,
    isFreeDeliveryZone: isFreeZone,
    promo: promo ? { code: promo.code, discount_type: promo.discount_type, discount_value: Number(promo.discount_value), is_free_delivery: Boolean(promo.is_free_delivery) } : null,
    savedAddresses,
    // Coupons are applied on the checkout page (POST /api/cart-ajax select_promo / remove_promo)
    claimedCoupons: (await mongoRepo.listClaimedCoupons(userId)).map((c) => ({ code: c.code, description: c.description, discount_type: c.discount_type, discount_value: Number(c.discount_value), is_free_delivery: Boolean(c.is_free_delivery) })),
    defaultAddress: defaultAddr?.address ?? '',
    defaultCity: defaultAddr?.city ?? '',
    defaultRegion: defaultAddr?.region ?? '',
    defaultProvince: defaultAddr?.province ?? '',
    defaultZip: defaultAddr?.zip ?? '',
    user: user ? { first_name: user.first_name, last_name: user.last_name, email: user.email, phone: user.phone } : null,
    serverTime: Date.now(), // lets the checkout ETA preview use the store clock, not the device clock
  });
});

/** POST /api/checkout  (Laravel: POST /checkout → CheckoutController@store) */
export const store = asyncHandler(async (req, res) => {
  const userId = req.session.user_id;
  const cart = normalizeCart(req.session.cart);
  if (cart.length === 0) return fail(res, 'Your cart is empty', '/cart');

  const selectedKeys = [].concat(req.session.selected_cart ?? []).map((k) => String(parseKey(k).id));
  if (selectedKeys.length === 0) return fail(res, 'No items selected', '/cart');

  const { items, subtotal, problems } = await selectedLines(cart, selectedKeys);
  if (items.length === 0) return fail(res, 'No selected cart items found', '/cart');
  if (problems.length) return fail(res, `${problems.join(' ')} Please update your cart.`, '/cart', 409);

  const b = req.body || {};
  const deliveryMethod = b.delivery_method === 'pickup' ? 'pickup' : 'delivery';
  const paymentMethod = b.payment_method || 'cod';
  const paymentReference = String(b.payment_reference ?? '').trim();
  let { address = '', city = '', province = '', zip = '' } = b;
  let region = String(b.region ?? '').trim().slice(0, 80);
  const deliveryNotes = b.delivery_notes || '';

  if (!['cod', 'gcash', 'maya', 'bank_transfer'].includes(paymentMethod)) return fail(res, 'Please select a valid payment method.');
  if (['gcash', 'maya'].includes(paymentMethod) && !/^09\d{9}$/.test(paymentReference))
    return fail(res, `Please enter the 11-digit ${paymentMethod === 'gcash' ? 'GCash' : 'Maya'} mobile number (e.g. 09123456789).`);
  if (paymentMethod === 'bank_transfer' && !/^\d{6,30}$/.test(paymentReference)) return fail(res, 'Please enter a valid bank account number.');
  if (deliveryMethod === 'delivery' && (!String(address).trim() || !String(city).trim() || !String(province).trim()))
    return fail(res, 'Please enter your delivery address, city and province.');
  if (deliveryMethod === 'delivery' && zip && !/^\d{4}$/.test(String(zip).trim())) return fail(res, 'ZIP code must be 4 digits.');
  const PREFERRED = ['', 'Anytime', '9:00 AM – 12:00 NN', '12:00 NN – 3:00 PM', '3:00 PM – 6:00 PM', '6:00 PM – 8:00 PM'];
  if (!PREFERRED.includes(String(b.preferred_time || ''))) return fail(res, 'Please choose a valid preferred delivery time.');
  if (String(b.delivery_notes || '').length > 300 || String(b.gift_note || '').length > 200) return fail(res, 'Notes are too long.');
  const saveAsDefault = deliveryMethod === 'delivery' && Boolean(b.set_default);


  let isFreeZone = false;
  if (deliveryMethod === 'pickup') {
    isFreeZone = true;
    address = city = province = zip = region = null;
  } else if (hasKeyword(address)) isFreeZone = true;

  let promo = null;
  const appliedPromoCode = req.session.applied_promo || null;
  if (appliedPromoCode) {
    promo = await mongoRepo.validClaimedPromo(userId, appliedPromoCode);
    if (!promo) {
      // Never place the order at a different total than the customer saw
      delete req.session.applied_promo;
      return fail(res, `Coupon ${appliedPromoCode} can no longer be used (expired, used, or fully redeemed), so it was removed. Please review your total and check out again.`, '/checkout', 409);
    }
  }
  const { deliveryFee, discount, total } = promoTotals(promo, subtotal, isFreeZone ? 0 : settings.deliveryFee);

  const prefix = process.env.ORDER_PREFIX || 'HX';
  let orderNumber;
  do orderNumber = `${prefix}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
  while (await Order.exists({ order_number: orderNumber }));

  const user = await User.findById(userId).lean();
  let order;
  const payment = initialPayment(paymentMethod);
  const customer = { type: 'customer', id: userId, name: `${user.first_name} ${user.last_name}`.trim() };
  let reserved = [];
  try {
    // \DB::beginTransaction() … commit() → Mongo multi-document transaction (Atlas clusters are replica sets).
    // The order and its stock reservation commit together; a short item aborts everything (no overselling).
    await mongoose.connection.transaction(async (session) => {
      order = new Order({
        user_id: userId,
        order_number: orderNumber,
        status: 'pending',
        status_history: [{ status: 'pending', at: new Date(), note: 'Order placed', actor_type: 'customer', actor_name: customer.name }],
        activity: [{ action: 'placed', message: `Order placed · ${items.length} item(s) · ₱${Number(total).toLocaleString('en-PH')}`, actor_type: 'customer', actor_name: customer.name }],
        // snapshot – later catalogue edits never change these
        items: items.map((ci) => ({ product_id: ci.id, product_name: ci.name, image: ci.image, price: ci.price, quantity: ci.qty, line_total: Math.round(ci.price * ci.qty * 100) / 100 })),
        subtotal,
        delivery_fee: deliveryFee,
        discount,
        total,
        delivery_method: deliveryMethod,
        payment_method: paymentMethod,
        ...payment,
        payment_account: paymentMethod === 'cod' ? '' : paymentReference,
        promo_code: promo ? appliedPromoCode : null,
        delivery_address: address,
        delivery_city: city,
        delivery_region: region,
        delivery_province: province,
        delivery_zip: zip,
        delivery_notes: deliveryNotes,
        gift_note: b.gift_note || '',
        preferred_delivery_time: b.preferred_time || '',
        // same-day promise: COD counts from now; online payments are re-timed when the payment is submitted
        eta: { ...deliveryEta({ method: deliveryMethod, province, city, slot: deliveryMethod === 'pickup' ? '' : b.preferred_time }), awaiting_payment: paymentMethod !== 'cod' },
        is_free_delivery: isFreeZone,
        customer_name: `${user.first_name} ${user.last_name}`,
        customer_email: user.email,
        customer_phone: user.phone,
      });

      // Reserve stock atomically per product (+ ledger rows); a short item aborts everything
      reserved = await reserveStock(order, session, customer);
      await order.save({ session });
      // Payment record (COD: pending until collected on delivery; online: unpaid until paid)
      await openPayment(order, session, customer);

      // Mark the claimed voucher as used once
      if (promo) {
        await redeemPromo(promo._id, userId, session); // atomic: respects Max uses, never twice per claim
      }
    });
  } catch (e) {
    if (e instanceof PromoError) {
      delete req.session.applied_promo;
      return fail(res, e.message, '/checkout', 409);
    }
    if (e instanceof StockError) return fail(res, `${e.message.replace(/\.$/, '')}. Please update the quantity in your cart.`, '/cart', 409);
    return fail(res, `Order failed: ${e.message}`, null, 500);
  }

  // Clear only purchased/selected items; leave unselected cart items intact
  req.session.cart = cart.filter((i) => !selectedKeys.includes(lineKey(i)));
  delete req.session.applied_promo;
  delete req.session.selected_cart;
  await mongoRepo.syncToDb(userId, req.session.cart);

  // "Set as default delivery address"
  if (saveAsDefault) {
    const fields = { address: String(address).trim(), city: String(city).trim(), region, province: String(province).trim(), zip: String(zip || '').trim() };
    await CustomerAddress.updateMany({ user_id: userId }, { is_default: false });
    const same = await CustomerAddress.findOne({ user_id: userId, address: fields.address, city: fields.city });
    if (same) await CustomerAddress.updateOne({ _id: same._id }, { ...fields, is_default: true });
    else await CustomerAddress.create({ ...fields, user_id: userId, label: 'Home', is_default: true });
  }

  const online = payment.payment_status === 'unpaid';
  const when = `${serviceName(order.eta)}${order.eta.method === 'pickup' ? '' : ' delivery'}: ${etaText(order.eta)}`;
  await notifyCustomer(userId, 'order', `Order ${order.order_number} placed`, online ? `Please pay ₱${Number(order.total).toLocaleString('en-PH')} before ${order.payment_deadline.toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' })} or the order is cancelled automatically. Paid now → ${when.charAt(0).toLowerCase()}${when.slice(1)}.` : `The seller will confirm your order shortly. ${when}.`, `/orders/${order.order_number}`);
  // Low stock caused by this order
  for (const m of reserved.filter((r) => r.balance_after !== null && r.balance_after <= settings.lowStock)) {
    const what = m.product_name;
    await notifyAdmin('stock', `${m.balance_after === 0 ? 'Out of stock' : 'Low stock'}: ${what}`, `${m.balance_after} left after order ${order.order_number}.`, { link: `/admin/products?search=${encodeURIComponent(m.product_name)}` });
  }
  await notifyAdmin('order', `New order ${order.order_number}${online ? ' (awaiting payment)' : ''}`, `${order.items.length} item(s) · ₱${Number(order.total).toLocaleString('en-PH')} · ${deliveryMethod === 'pickup' ? 'Store pick-up' : 'Delivery'}`, {
    customer_name: order.customer_name,
    link: `/admin/orders?search=${order.order_number}`,
  });

  res.status(201).json({ success: true, order_number: order.order_number, redirect: `/orders/${order.order_number}`, eta: order.eta, eta_text: etaText(order.eta), service: serviceName(order.eta) });
});
