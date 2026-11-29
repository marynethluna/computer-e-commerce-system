import mongoose from 'mongoose';

/**
 * Product – mirrors Project B (janshop) MySQL table `products`:
 *
 *   id          INT(11)        PK AUTO_INCREMENT   → _id (Number, kept identical so cart rows {id, qty} match)
 *   name        VARCHAR(100)   NOT NULL            → name
 *   description TEXT                               → description
 *   price       DECIMAL(10,2)  NOT NULL            → price
 *   image       VARCHAR(255)   NOT NULL            → image   (file name, served from /images/products/)
 *   category    VARCHAR(50)    NOT NULL            → category ('Monitor' | 'GPU' | 'CPU' | 'RAM' | 'Mouse')
 *   stock       INT(11)        DEFAULT 0           → stock
 *   created_at  TIMESTAMP      DEFAULT now()       → created_at
 *
 * Optional storefront flags (NOT in Project B) are added only because Project A's listing/cart
 * logic relies on them: slug (product URLs), is_active (cart only accepts active products),
 * is_featured / is_best_seller / is_new (home + "featured" sort), stock_product_id /
 * stock_multiplier (Project A CartController::purchasableUnits()).
 */
const productSchema = new mongoose.Schema(
  {
    _id: { type: Number },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '' },
    price: {
      type: Number,
      required: true,
      min: 0,
      set: (v) => Math.round(Number(v) * 100) / 100, // DECIMAL(10,2)
    },
    image: { type: String, required: true, maxlength: 255 },
    category: { type: String, required: true, trim: true, maxlength: 50, index: true },
    brand: { type: String, trim: true, maxlength: 50, default: '', index: true },
    stock: { type: Number, default: 0, min: 0 },
    // Manufacturer specification sheet shown on the product page, e.g. [{ label: 'Boost clock', value: '2.41 GHz' }]
    specs: { type: [{ _id: false, label: { type: String, trim: true, maxlength: 40 }, value: { type: String, trim: true, maxlength: 200 } }], default: [] },

    slug: { type: String, unique: true, sparse: true },
    is_active: { type: Boolean, default: true },
    is_featured: { type: Boolean, default: false },
    is_best_seller: { type: Boolean, default: false },
    is_new: { type: Boolean, default: false },
    stock_product_id: { type: Number, default: null },
    stock_multiplier: { type: Number, default: 1, min: 1 },

    // Denormalised from the reviews collection (see controllers/reviewController.js#refreshProductRating)
    rating_avg: { type: Number, default: 0, min: 0, max: 5 },
    rating_count: { type: Number, default: 0, min: 0 },
  },
  {
    collection: 'products',
    versionKey: false,
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    toJSON: {
      virtuals: false,
      transform(_doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        ret.image_url = String(ret.image).startsWith('/uploads/') ? ret.image : `/images/products/${ret.image}`;
        return ret;
      },
    },
  }
);

export function slugify(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// AUTO_INCREMENT emulation for products created after seeding (e.g. a future admin panel).
productSchema.pre('validate', async function assignId() {
  if (this._id == null) {
    const last = await this.constructor.findOne({}, { _id: 1 }).sort({ _id: -1 }).lean();
    this._id = (last?._id ?? 0) + 1;
  }
  if (!this.slug) this.slug = `${slugify(this.name)}-${this._id}`;
});

export default mongoose.models.Product || mongoose.model('Product', productSchema);
