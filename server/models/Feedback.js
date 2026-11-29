import mongoose from 'mongoose';
import { withId, stamps } from './_json.js';

/** Port of Project A Feedback (guests may send feedback too). */
export const FEEDBACK_SUBJECTS = ['General Feedback', 'Product Quality', 'Delivery Experience', 'Website Experience', 'Customer Service', 'Suggestion'];
const feedbackSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    name: { type: String, required: true, maxlength: 100 },
    email: { type: String, required: true, maxlength: 150 },
    subject: { type: String, enum: FEEDBACK_SUBJECTS, default: 'General Feedback' },
    rating: { type: Number, min: 1, max: 5, required: true },
    comments: { type: String, required: true, maxlength: 2000 },
  },
  { collection: 'feedback', versionKey: false, timestamps: stamps, toJSON: withId }
);
export default mongoose.models.Feedback || mongoose.model('Feedback', feedbackSchema);
