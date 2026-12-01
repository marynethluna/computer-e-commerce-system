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
/**
 * Purchasable variation (e.g. 64GB kit, Brown switches, White). Inventory is tracked PER VARIANT:
 * `variants.$.stock` and the parent `stock` (sum of all variants) change together in one atomic $inc
 * (services/inventoryService.js). `sku` is the variant's identifier in carts, orders and the stock ledger.
 */
const variantSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    attributes: { type: [{ _id: false, name: { type: String, trim: true, maxlength: 30 }, value: { type: String, trim: true, maxlength: 60 } }], default: [] },
    price: { type: Number, required: true, min: 0, set: (v) => Math.round(Number(v) * 100) / 100 },
    stock: { type: Number, default: 0, min: 0 },
    image: { type: String, default: '' }, // optional photo of this variation (falls back to the product image)
    is_active: { type: Boolean, default: true },
  },
  { _id: false }
);
export const variantLabel = (v) => (v?.attributes || []).map((a) => a.value).filter(Boolean).join(' · ');
const imageUrl = (img) => (!img ? '' : String(img).startsWith('/uploads/') ? img : `/images/products/${img}`);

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
    stock: { type: Number, default: 0, min: 0 }, // with variants: sum of variants[].stock (kept in sync atomically)
    sku: { type: String, trim: true, uppercase: true, maxlength: 40, default: '' }, // simple products (no variants)
    variants: { type: [variantSchema], default: [] },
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
        ret.image_url = imageUrl(ret.image);
        if (ret.variants?.length) {
          ret.variants = ret.variants.map((v) => ({ ...v, label: variantLabel(v), image_url: imageUrl(v.image) || ret.image_url }));
          const live = ret.variants.filter((v) => v.is_active);
          const prices = (live.length ? live : ret.variants).map((v) => v.price);
          ret.has_variants = true;
          ret.price_min = Math.min(...prices);
          ret.price_max = Math.max(...prices);
          ret.available_stock = live.reduce((n, v) => n + v.stock, 0); // what customers can actually buy
          // option groups for the picker, in first-seen order: [{ name: 'Capacity', values: ['32GB', '64GB'] }]
          const groups = new Map();
          for (const v of ret.variants) for (const a of v.attributes) {
            if (!groups.has(a.name)) groups.set(a.name, []);
            if (!groups.get(a.name).includes(a.value)) groups.get(a.name).push(a.value);
          }
          ret.options = [...groups].map(([name, values]) => ({ name, values }));
        } else {
          ret.has_variants = false;
          ret.available_stock = ret.stock;
        }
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

productSchema.index({ 'variants.sku': 1 }, { unique: true, sparse: true });

/** Sync parent price/stock from the variants (call before saving a product whose variants changed). */
export function syncFromVariants(doc) {
  if (!doc.variants?.length) return doc;
  const live = doc.variants.filter((v) => v.is_active);
  doc.price = Math.min(...(live.length ? live : doc.variants).map((v) => v.price));
  doc.stock = doc.variants.reduce((n, v) => n + Math.max(0, v.stock || 0), 0);
  return doc;
}
export const findVariant = (product, sku) => (product?.variants || []).find((v) => v.sku === String(sku || '').toUpperCase());

export default mongoose.models.Product || mongoose.model('Product', productSchema);
