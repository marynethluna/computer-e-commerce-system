import mongoose from 'mongoose';

/**
 * Forgot-password requests. Only HASHES of the 6-digit code and of the link token are stored.
 * A request is single-use, expires after RESET_MINUTES and allows a few wrong code attempts.
 * Expired rows are removed automatically by the TTL index.
 */
const resetSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    code_hash: { type: String, required: true },
    token_hash: { type: String, required: true, index: true },
    channel: { type: String, enum: ['email', 'sms'], default: 'email' },
    sent_to: { type: String, default: '' }, // masked, for display only
    attempts: { type: Number, default: 0 },
    expires_at: { type: Date, required: true },
    used_at: { type: Date, default: null },
    ip: { type: String, default: '' },
  },
  { collection: 'password_resets', versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: false } }
);
resetSchema.index({ expires_at: 1 }, { expireAfterSeconds: 24 * 3600 }); // keep a day for the audit, then purge

export default mongoose.models.PasswordReset || mongoose.model('PasswordReset', resetSchema);
