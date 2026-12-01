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

    /* Availability lifecycle (services/catalogRules.js)
     *  • temporarily out of stock → stays published and searchable, sorted after in-stock items, URL stays live
     *  • discontinued            → unpublished from listings/search; its URL answers 301 → replacement or category */
    restock_date: { type: Date, default: null }, // expected back-in-stock date, shown while the product is out of stock
    discontinued_at: { type: Date, default: null, index: true },
    discontinued_reason: { type: String, trim: true, maxlength: 200, default: '' },
    replacement_product_id: { type: Number, default: null }, // 301 target; null → parent category
    previous_slugs: { type: [String], default: [], index: true }, // old URLs after a rename (301 → current slug)

    // Denormalised from the reviews collection (see controllers/reviewController.js#refreshProductRating)
    rating_avg: { type: Number, default: 0, min: 0, max: 5 },
    rating_count: { type: Number, default: 0, min: 0 },

    /* AI Shopping Assistant (RAG) – see services/productEmbeddings.js. Never sent to the browser (select: false).
     * Vector of the product's searchable text (name, brand, category, description, specs); price/stock are NOT in it. */
    embedding: { type: [Number], default: [], select: false },
    embedding_hash: { type: String, default: '', select: false }, // sha256(text + model + dims) → skip unchanged products
    embedded_at: { type: Date, default: null, select: false },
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
        ret.is_discontinued = Boolean(ret.discontinued_at);
        delete ret.previous_slugs;
        delete ret.variants; // legacy field (variations were removed)
        delete ret.sku;
        delete ret.embedding; // never leak vectors even if a query selected them
        delete ret.embedding_hash;
        delete ret.embedded_at;
        ret.available_stock = ret.stock;
        ret.in_stock = ret.available_stock > 0;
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

/* ───────── keep AI embeddings in sync (services/productEmbeddings.js) ─────────
 * Re-embed only when searchable information changes (name, brand, category, description, specs) – a stock or
 * price change never triggers a Gemini call. Runs in the background after the write succeeded, so an embedding
 * failure can never block, roll back or corrupt the product itself. */
const SEARCHABLE = ['name', 'brand', 'category', 'description', 'specs'];
const queueEmbedding = (ids) => {
  if (!ids?.length || !process.env.GEMINI_API_KEY || process.env.EMBED_HOOKS === 'off') return; // seed.js turns hooks off
  import('../services/productEmbeddings.js').then((m) => m.scheduleProductEmbedding(ids)).catch(() => {});
};
/** Does an update document ({ $set: {...} } or a plain object) touch a searchable field? */
const touchesSearchable = (update) => {
  if (!update) return false;
  const keys = [];
  for (const [k, v] of Object.entries(update)) {
    if (k.startsWith('$')) { if (v && typeof v === 'object') keys.push(...Object.keys(v)); } else keys.push(k);
  }
  return keys.some((k) => SEARCHABLE.includes(k.split('.')[0]));
};

productSchema.pre('save', function markEmbeddingDirty() {
  this.$locals.embedDirty = this.isNew || SEARCHABLE.some((f) => this.isModified(f));
});
productSchema.post('save', function reembedAfterSave(doc) {
  if (doc.$locals.embedDirty) queueEmbedding([doc._id]);
});
productSchema.post('insertMany', function reembedAfterInsert(docs) {
  queueEmbedding((docs || []).map((d) => d._id));
});
productSchema.pre(['findOneAndUpdate', 'updateOne', 'updateMany', 'replaceOne', 'findOneAndReplace'], function markQueryDirty() {
  const op = this.op;
  this._embedDirty = op === 'replaceOne' || op === 'findOneAndReplace' || touchesSearchable(this.getUpdate());
  if (this._embedDirty) this._embedFilter = this.getFilter();
});
productSchema.post(['findOneAndUpdate', 'findOneAndReplace'], function reembedAfterFindOneAndUpdate(doc) {
  if (this._embedDirty && doc?._id != null) queueEmbedding([doc._id]);
});
productSchema.post(['updateOne', 'updateMany', 'replaceOne'], async function reembedAfterUpdate(result) {
  if (!this._embedDirty || !(result?.modifiedCount || result?.upsertedCount)) return;
  try {
    const ids = (await this.model.find(this._embedFilter, { _id: 1 }).limit(1000).lean()).map((d) => d._id);
    queueEmbedding(ids);
  } catch { /* the next change or `npm run embed` picks it up */ }
});

export default mongoose.models.Product || mongoose.model('Product', productSchema);
