import mongoose from 'mongoose';
import { ORDER_STATUSES, PAYMENT_STATUSES } from '../services/orderLifecycle.js';

/**
 * Port of Project A App\Models\Order + OrderItem (order items embedded).
 * Each item is a SNAPSHOT taken at checkout – later edits to the product's name, price or image never
 * change it.
 */
const orderItemSchema = new mongoose.Schema(
  {
    product_id: { type: Number, ref: 'Product', required: true },
    product_name: { type: String, required: true },
    image: { type: String, default: '' },
    price: { type: Number, required: true }, // unit price at the time of purchase
    quantity: { type: Number, required: true, min: 1 },
    line_total: { type: Number, default: null }, // price × quantity
  },
  { _id: false }
);

const ACTOR = { type: String, enum: ['customer', 'admin', 'system'], default: 'system' };
/** Status log: every fulfilment transition with who did it (customer / admin / system job). */
const historySchema = new mongoose.Schema({ status: String, at: { type: Date, default: Date.now }, note: { type: String, default: '' }, actor_type: ACTOR, actor_name: { type: String, default: '' } }, { _id: false });
/** Transaction history: payments, refunds, packing, tracking, cancellation requests… */
const activitySchema = new mongoose.Schema({ action: String, message: { type: String, default: '' }, at: { type: Date, default: Date.now }, actor_type: ACTOR, actor_name: { type: String, default: '' } }, { _id: false });
const trackingSchema = new mongoose.Schema({ stage: String, location: { type: String, default: '' }, note: { type: String, default: '' }, at: { type: Date, default: Date.now }, actor_name: { type: String, default: '' }, source: { type: String, enum: ['manual', 'courier_api'], default: 'manual' } }, { _id: false }); // no courier API is integrated → every event is a manual update

const orderSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    order_number: { type: String, required: true, unique: true },
    // Lifecycle rules live in services/orderLifecycle.js (pending → preparing → ready_to_ship → shipped → in_transit
    // → out_for_delivery → delivered → completed | cancelled). Change status ONLY through services/orderService.js.
    status: { type: String, enum: ORDER_STATUSES, default: 'pending', index: true },
    status_history: [historySchema],
    activity: [activitySchema],

    // Payment (tracked separately from fulfilment)
    payment_status: { type: String, enum: PAYMENT_STATUSES, default: 'cod_pending', index: true },
    payment_deadline: { type: Date, default: null }, // unpaid online orders expire after this
    payment_account: { type: String, default: '' }, // customer's GCash/Maya number or bank account (from checkout)
    payment_reference: { type: String, default: '' }, // transaction reference submitted with "Pay now"
    payment_submitted_at: { type: Date, default: null },
    payment_note: { type: String, default: '' }, // e.g. why a submitted payment was rejected
    paid_at: { type: Date, default: null },

    // Fulfilment
    confirmed_at: { type: Date, default: null },
    preparation: { inventory_verified_at: { type: Date, default: null }, packed_at: { type: Date, default: null }, note: { type: String, default: '' }, updated_at: { type: Date, default: null } },
    shipment: {
      courier: { type: String, default: '' },
      tracking_number: { type: String, default: '' },
      details: { type: String, default: '' },
      estimated_delivery: { type: Date, default: null },
      arranged_at: { type: Date, default: null },
      shipped_at: { type: Date, default: null },
    },
    tracking_events: [trackingSchema],
    delivered_at: { type: Date, default: null },
    delivered_by: { type: String, enum: ['', 'courier', 'customer', 'pickup'], default: '' },
    completed_at: { type: Date, default: null },
    // Official receipt confirmation (starts the return/refund period): the customer's "Order received", or automatic
    received_at: { type: Date, default: null },
    received_by: { type: String, enum: ['', 'customer', 'auto', 'store'], default: '' }, // store = pick-up handed over & paid at the counter
    auto_confirm_at: { type: Date, default: null }, // delivered_at + AUTO_COMPLETE_DAYS (set when marked delivered)
    return_deadline: { type: Date, default: null }, // received_at + RETURN_WINDOW_DAYS

    // Cancellation + refund
    cancelled_at: { type: Date, default: null },
    cancellation_reason: { type: String, default: '' },
    cancelled_by: { type: String, enum: ['', 'customer', 'seller', 'system'], default: '' },
    cancelled_by_name: { type: String, default: '' },
    cancel_request: {
      status: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: 'none' },
      reason: { type: String, default: '' },
      requested_at: { type: Date, default: null },
      response: { type: String, default: '' },
      responded_at: { type: Date, default: null },
      responded_by: { type: String, default: '' },
    },
    // Refunds live in the Refund collection (models/Refund.js); payments in Payment (models/Payment.js)

    // Inventory bookkeeping – guarantees stock is deducted once and restored once (services/inventoryService.js)
    inventory_status: { type: String, enum: ['none', 'reserved', 'committed', 'released'], default: 'none' },
    inventory_moves: [{ _id: false, product_id: Number, qty: Number }],
    items: [orderItemSchema],
    subtotal: Number,
    delivery_fee: Number,
    discount: Number,
    total: Number,
    delivery_method: { type: String, enum: ['delivery', 'pickup'], default: 'delivery' },
    payment_method: { type: String, enum: ['cod', 'gcash', 'maya', 'bank_transfer'], default: 'cod' },
    promo_code: { type: String, default: null },
    promo_restored_at: { type: Date, default: null }, // voucher handed back after cancellation (once)
    delivery_address: String,
    delivery_city: String,
    delivery_region: String,
    delivery_province: String,
    delivery_zip: String,
    delivery_notes: String,
    gift_note: String,
    preferred_delivery_time: String,
    /** Delivery promise (services/deliveryEta.js) – "same-day for orders before 2 PM". Set when the order is placed;
     *  online payments re-time it when the payment is submitted. The admin's shipment ETA overrides it once shipped. */
    eta: {
      type: new mongoose.Schema(
        { method: String, zone: String, same_day: Boolean, cutoff_met: Boolean, days: Number, from: Date, by: Date, basis_at: Date, awaiting_payment: { type: Boolean, default: false } },
        { _id: false }
      ),
      default: null,
    },
    is_free_delivery: { type: Boolean, default: false },
    customer_name: String,
    customer_email: String,
    customer_phone: String,
  },
  {
    collection: 'orders',
    versionKey: false,
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    toJSON: { transform(_d, ret) { ret.id = ret._id; delete ret._id; return ret; } },
  }
);

export default mongoose.models.Order || mongoose.model('Order', orderSchema);
