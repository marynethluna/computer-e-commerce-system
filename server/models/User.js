import mongoose from 'mongoose';

/** Port of Project A App\Models\User (customer accounts). */
const userSchema = new mongoose.Schema(
  {
    first_name: { type: String, required: true, trim: true, maxlength: 50 },
    last_name: { type: String, required: true, trim: true, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    address: { type: String, default: '' },
    password: { type: String, required: true, select: false },
    profile_picture: { type: String, default: '' },
    is_active: { type: Boolean, default: true }, // Admin → Customers: account status
  },
  {
    collection: 'users',
    versionKey: false,
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    toJSON: { transform(_d, ret) { ret.id = ret._id; delete ret._id; delete ret.password; return ret; } },
  }
);

export default mongoose.models.User || mongoose.model('User', userSchema);
