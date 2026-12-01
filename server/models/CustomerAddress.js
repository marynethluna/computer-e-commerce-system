import mongoose from 'mongoose';

/** Port of Project A App\Models\CustomerAddress. The default address drives the free-delivery zone check. */
const customerAddressSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, default: 'Default' },
    address: { type: String, required: true },
    city: { type: String, default: '' },
    region: { type: String, default: '' }, // e.g. 'Region IV-A – CALABARZON' (empty on addresses saved before regions)
    province: { type: String, default: '' },
    zip: { type: String, default: '' },
    is_default: { type: Boolean, default: false },
  },
  { collection: 'customer_addresses', versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export default mongoose.models.CustomerAddress || mongoose.model('CustomerAddress', customerAddressSchema);
