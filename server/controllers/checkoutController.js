/** Port of Project A CheckoutController (index + store). Protected by customerAuth. */
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import User from '../models/User.js';
import Order from '../models/Order.js';
import Promotion from '../models/Promotion.js';
import ClaimedCoupon from '../models/ClaimedCoupon.js';
import CustomerAddress from '../models/CustomerAddress.js';
import { notifyAdmin } from '../helpers/notify.js';
import { asyncHandler } from '../helpers/asyncHandler.js';
import { mongoRepo } from '../services/mongoRepo.js';
import { toInt } from '../services/cartService.js';
import { settings } from '../config/settings.js';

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

async function selectedLines(cart, selectedIds) {
  const products = await mongoRepo.findProductsByIds(cart.map((i) => toInt(i.id)));
  const items = [];
  let subtotal = 0;
  for (const item of cart) {
    const prod = products.get(toInt(item.id));
    if (!prod || !selectedIds.includes(prod._id)) continue;
    const qty = toInt(item.qty);
    const line = Number(prod.price) * qty;
    items.push({ id: prod._id, name: prod.name, image: prod.image, image_url: `/images/products/${prod.image}`, price: Number(prod.price), qty, line_total: line, product: prod });
    subtotal += line;
  }
  return { items, subtotal };
}

/** GET /api/checkout?sel[]=19&sel[]=25  (Laravel: GET /checkout, form submitted from the cart page) */
export const index = asyncHandler(async (req, res) => {
  const userId = req.session.user_id;
  const cart = req.session.cart || [];
  const rawSel = req.query.sel ?? req.query['sel[]'];
  const selectedIds = [].concat(rawSel ?? req.session.selected_cart ?? []).map(toInt);
  req.session.selected_cart = selectedIds;

  if (cart.length === 0) return fail(res, 'Your cart is empty', '/cart');
  const { items, subtotal } = await selectedLines(cart, selectedIds);
  if (items.length === 0) return fail(res, 'No items selected', '/cart');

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
    cartItems: items.map(({ product, ...rest }) => rest),
    subtotal,
    deliveryFee,
    discount,
    total,
    baseDeliveryFee: settings.deliveryFee,
    freeDeliveryKeyword: settings.freeDeliveryKeyword,
    isFreeZone,
    isFreeDeliveryZone: isFreeZone,
    promo: promo ? { code: promo.code, discount_type: promo.discount_type, discount_value: Number(promo.discount_value), is_free_delivery: Boolean(promo.is_free_delivery) } : null,
    savedAddresses,
    defaultAddress: defaultAddr?.address ?? '',
    defaultCity: defaultAddr?.city ?? '',
    defaultProvince: defaultAddr?.province ?? '',
    defaultZip: defaultAddr?.zip ?? '',
    user: user ? { first_name: user.first_name, last_name: user.last_name, email: user.email, phone: user.phone } : null,
  });
});

/** POST /api/checkout  (Laravel: POST /checkout → CheckoutController@store) */
export const store = asyncHandler(async (req, res) => {
  const userId = req.session.user_id;
  const cart = req.session.cart || [];
  if (cart.length === 0) return fail(res, 'Your cart is empty', '/cart');

  const selectedIds = [].concat(req.session.selected_cart ?? []).map(toInt);
  if (selectedIds.length === 0) return fail(res, 'No items selected', '/cart');

  const { items, subtotal } = await selectedLines(cart, selectedIds);
  if (items.length === 0) return fail(res, 'No selected cart items found', '/cart');

  const b = req.body || {};
  const deliveryMethod = b.delivery_method === 'pickup' ? 'pickup' : 'delivery';
  const paymentMethod = b.payment_method || 'cod';
  const paymentReference = String(b.payment_reference ?? '').trim();
  let { address = '', city = '', province = '', zip = '' } = b;
  let deliveryNotes = b.delivery_notes || '';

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

  if (paymentMethod !== 'cod' && paymentReference) {
    const label = { gcash: 'GCash', maya: 'Maya', bank_transfer: 'Bank Transfer' }[paymentMethod];
    const note = `Payment ${label} reference: ${paymentReference}`;
    deliveryNotes = deliveryNotes ? `${deliveryNotes}\n${note}` : note;
  }

  let isFreeZone = false;
  if (deliveryMethod === 'pickup') {
    isFreeZone = true;
    address = city = province = zip = null;
  } else if (hasKeyword(address)) isFreeZone = true;

  let promo = null;
  const appliedPromoCode = req.session.applied_promo || null;
  if (appliedPromoCode) {
    promo = await mongoRepo.validClaimedPromo(userId, appliedPromoCode);
    if (!promo) delete req.session.applied_promo;
  }
  const { deliveryFee, discount, total } = promoTotals(promo, subtotal, isFreeZone ? 0 : settings.deliveryFee);

  const prefix = process.env.ORDER_PREFIX || 'HX';
  let orderNumber;
  do orderNumber = `${prefix}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
  while (await Order.exists({ order_number: orderNumber }));

  const user = await User.findById(userId).lean();
  let order;
  try {
    // \DB::beginTransaction() … commit() → Mongo multi-document transaction (Atlas clusters are replica sets)
    await mongoose.connection.transaction(async (session) => {
      [order] = await Order.create(
        [
          {
            user_id: userId,
            order_number: orderNumber,
            status: 'active',
            status_history: [{ status: 'active', at: new Date() }],
            items: items.map((ci) => ({ product_id: ci.id, product_name: ci.name, image: ci.image, price: ci.price, quantity: ci.qty })),
            subtotal,
            delivery_fee: deliveryFee,
            discount,
            total,
            delivery_method: deliveryMethod,
            payment_method: paymentMethod,
            promo_code: promo ? appliedPromoCode : null,
            delivery_address: address,
            delivery_city: city,
            delivery_province: province,
            delivery_zip: zip,
            delivery_notes: deliveryNotes,
            gift_note: b.gift_note || '',
            preferred_delivery_time: b.preferred_time || '',
            is_free_delivery: isFreeZone,
            customer_name: `${user.first_name} ${user.last_name}`,
            customer_email: user.email,
            customer_phone: user.phone,
          },
        ],
        { session }
      );

      // Decrement stock (bundle multiplier + source product, as in Project A)
      for (const ci of items) {
        const deduct = ci.qty * Math.max(1, toInt(ci.product.stock_multiplier ?? 1));
        const targets = [ci.product._id];
        if (ci.product.stock_product_id && ci.product.stock_product_id !== ci.product._id) targets.push(ci.product.stock_product_id);
        for (const pid of targets) {
          const p = await Product.findById(pid).session(session);
          if (p) {
            p.stock = Math.max(0, toInt(p.stock) - deduct);
            await p.save({ session });
          }
        }
      }

      // Mark the claimed voucher as used once
      if (promo) {
        await Promotion.updateOne({ _id: promo._id }, { $inc: { used_count: 1 } }, { session });
        await ClaimedCoupon.updateOne({ user_id: userId, promotion_id: promo._id }, { $set: { used_at: new Date() } }, { session });
      }
    });
  } catch (e) {
    return fail(res, `Order failed: ${e.message}`, null, 500);
  }

  // Clear only purchased/selected items; leave unselected cart items intact
  req.session.cart = cart.filter((i) => !selectedIds.includes(toInt(i.id)));
  delete req.session.applied_promo;
  delete req.session.selected_cart;
  await mongoRepo.syncToDb(userId, req.session.cart);

  // "Set as default delivery address"
  if (saveAsDefault) {
    const fields = { address: String(address).trim(), city: String(city).trim(), province: String(province).trim(), zip: String(zip || '').trim() };
    await CustomerAddress.updateMany({ user_id: userId }, { is_default: false });
    const same = await CustomerAddress.findOne({ user_id: userId, address: fields.address, city: fields.city });
    if (same) await CustomerAddress.updateOne({ _id: same._id }, { ...fields, is_default: true });
    else await CustomerAddress.create({ ...fields, user_id: userId, label: 'Home', is_default: true });
  }

  await notifyAdmin('order', `New order ${order.order_number}`, `${order.items.length} item(s) · ₱${Number(order.total).toLocaleString('en-PH')} · ${deliveryMethod === 'pickup' ? 'Store pick-up' : 'Delivery'}`, {
    customer_name: order.customer_name,
    link: `/admin/orders?search=${order.order_number}`,
  });

  res.status(201).json({ success: true, order_number: order.order_number, redirect: `/orders/${order.order_number}` });
});
