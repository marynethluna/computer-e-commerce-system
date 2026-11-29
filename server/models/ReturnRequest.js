import mongoose from 'mongoose';
import { withId, stamps } from './_json.js';

/** Port of Project A ReturnRequest. */
export const RETURN_REASONS = ['Defective / not working', 'Damaged on arrival', 'Wrong item received', 'Missing parts or accessories', 'Not as described', 'Changed my mind (unopened)'];
export const RETURN_STATUSES = ['pending', 'approved', 'denied', 'refunded'];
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
    damage_photo_path: { type: String, default: '' },
    status: { type: String, enum: RETURN_STATUSES, default: 'pending', index: true },
    admin_note: { type: String, default: '' },
  },
  { collection: 'return_requests', versionKey: false, timestamps: stamps, toJSON: withId }
);
export default mongoose.models.ReturnRequest || mongoose.model('ReturnRequest', returnSchema);
