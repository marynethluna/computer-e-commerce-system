import mongoose from 'mongoose';

/**
 * Product review – port of JanShop's `reviews` table (Database/Last Version):
 *   reviews(id, product_id, user_id, order_id, rating, review, created_at)
 *
 * Same rule as JanShop add_review.php: a customer can review a product once per COMPLETED order
 * that contains it (an order becomes "completed" when the customer clicks "Order received").
 * Our orders hold several items, so the uniqueness key is (order_id, product_id).
 */
const reviewSchema = new mongoose.Schema(
  {
    product_id: { type: Number, ref: 'Product', required: true, index: true },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    order_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    review: { type: String, required: true, trim: true, maxlength: 1000 },
    photos: { type: [String], default: [] }, // up to 3 buyer photos (/uploads/reviews/…)
    admin_reply: { type: String, default: '', maxlength: 1000 }, // Admin → Reviews: store reply shown under the review
    replied_at: { type: Date, default: null },
    reviewer_name: { type: String, default: 'Verified buyer' },
  },
  {
    collection: 'reviews',
    versionKey: false,
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    toJSON: {
      transform(_d, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.user_id;
        delete ret.order_id;
        return ret;
      },
    },
  }
);

reviewSchema.index({ order_id: 1, product_id: 1 }, { unique: true });

export default mongoose.models.Review || mongoose.model('Review', reviewSchema);
