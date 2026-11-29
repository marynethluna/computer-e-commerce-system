import mongoose from 'mongoose';
import { withId, stamps } from './_json.js';

/** Port of Project A Faq (managed in Admin → FAQs). */
const faqSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, maxlength: 300 },
    answer: { type: String, required: true, maxlength: 3000 },
    category: { type: String, default: 'General', maxlength: 50 },
    sort_order: { type: Number, default: 0 },
  },
  { collection: 'faqs', versionKey: false, timestamps: stamps, toJSON: withId }
);
export default mongoose.models.Faq || mongoose.model('Faq', faqSchema);
