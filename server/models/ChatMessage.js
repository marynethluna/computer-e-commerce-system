import mongoose from 'mongoose';
import { withId } from './_json.js';

/** Port of Project A LiveChatMessage. One conversation per chat_key (customer id, or a guest session key). */
const chatSchema = new mongoose.Schema(
  {
    chat_key: { type: String, required: true, index: true },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    customer_name: { type: String, default: 'Guest' },
    sender: { type: String, enum: ['customer', 'admin', 'system'], required: true },
    message: { type: String, default: '', maxlength: 1000 }, // may be empty when the message only carries files
    attachments: [{ _id: false, url: String, name: String, type: { type: String }, size: Number }],
    read_by_admin: { type: Boolean, default: false },
  },
  { collection: 'live_chat_messages', versionKey: false, timestamps: { createdAt: 'created_at', updatedAt: false }, toJSON: withId }
);
export default mongoose.models.ChatMessage || mongoose.model('ChatMessage', chatSchema);
