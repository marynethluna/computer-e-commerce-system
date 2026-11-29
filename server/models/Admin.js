import mongoose from 'mongoose';
import { stamps } from './_json.js';

/** Port of Project A App\Models\Admin (separate from customers; session key `admin_id`). */
const adminSchema = new mongoose.Schema(
  {
    first_name: { type: String, required: true, trim: true, maxlength: 50 },
    last_name: { type: String, default: '', trim: true, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    role: { type: String, default: 'admin' },
    profile_picture: { type: String, default: '' },
  },
  {
    collection: 'admins',
    versionKey: false,
    timestamps: stamps,
    toJSON: { transform(_d, ret) { ret.id = ret._id; delete ret._id; delete ret.password; return ret; } },
  }
);
export default mongoose.models.Admin || mongoose.model('Admin', adminSchema);
