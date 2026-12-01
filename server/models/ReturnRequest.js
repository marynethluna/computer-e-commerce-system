import mongoose from 'mongoose';
import { withId, stamps } from './_json.js';
import { RETURN_STATUSES as STATUSES } from '../services/returnLifecycle.js';

/** Port of Project A ReturnRequest. */
export const RETURN_REASONS = ['Defective / not working', 'Damaged on arrival', 'Wrong item received', 'Missing parts or accessories', 'Not as described', 'Changed my mind (unopened)'];
export const RETURN_STATUSES = STATUSES; // see services/returnLifecycle.js
const returnSchema = new mongoose.Schema(
  {
    request_number: { type: String, required: true, unique: true },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customer_name: String,
    customer_email: String,
    order_number: { type: String, required: true },
    product_id: { type: Number, default: null },
    product_name: { type: String, required: true },
    purchase_date: { type: Date, default: null },
    request_type: { type: String, enum: ['return', 'refund', 'replacement'], default: 'return' },
    reason_category: { type: String, enum: RETURN_REASONS, required: true },
    reason: { type: String, required: true, maxlength: 2000 },
    product_condition: { type: String, enum: ['Unopened', 'Opened – like new', 'Used', 'Damaged'], default: 'Opened – like new' },
    damage_photo_path: { type: String, default: '' }, // legacy single photo (older requests)
    photos: { type: [String], default: [] }, // evidence photos (/uploads/returns/…)
    order_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    quantity: { type: Number, default: 1, min: 1 },
    status: { type: String, enum: RETURN_STATUSES, default: 'submitted', index: true },
    admin_note: { type: String, default: '' }, // latest seller response shown to the customer
    instructions: { type: String, default: '' }, // return instructions (where/how to send the item)
    require_return: { type: Boolean, default: true },
    info_request: { message: { type: String, default: '' }, requested_at: Date, response: { type: String, default: '' }, response_photos: { type: [String], default: [] }, responded_at: Date },
    return_shipment: { courier: { type: String, default: '' }, tracking_number: { type: String, default: '' }, shipped_at: Date },
    received_at: { type: Date, default: null },
    // request timestamps (the order's own status/timestamps are kept separately on the Order)
    submitted_at: { type: Date, default: null },
    order_received_at: { type: Date, default: null }, // when the order was confirmed – start of the return period
    return_deadline: { type: Date, default: null }, // deadline that applied when the request was filed
    reviewed_at: { type: Date, default: null },
    approved_at: { type: Date, default: null },
    rejected_at: { type: Date, default: null },
    completed_at: { type: Date, default: null },
    restocked_qty: { type: Number, default: 0 }, // units put back into inventory on receipt (once)
    refund_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Refund', default: null }, // the Refund record (amount, method, reference, status)
    history: [{ _id: false, status: String, action: String, note: { type: String, default: '' }, at: { type: Date, default: Date.now }, actor_type: { type: String, default: 'system' }, actor_name: { type: String, default: '' } }],
  },
  { collection: 'return_requests', versionKey: false, timestamps: stamps, toJSON: withId }
);
export default mongoose.models.ReturnRequest || mongoose.model('ReturnRequest', returnSchema);
