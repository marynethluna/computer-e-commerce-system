/**
 * seed.js – loads Project B (janshop) products into MongoDB Atlas.
 *
 *   npm run seed            → wipe + insert products (and demo coupons)
 *   npm run seed:destroy    → remove seeded products & coupons
 *   npm run seed:faqs       → reset the FAQs to data/faqs.json (see seeders/faqSeeder.js)
 *
 * Source data:
 *   ./data/janshop_products.json   – the 30 original products, extracted 1:1 from janshop/janshop.sql (unchanged)
 *   ./data/catalog_additions.json  – HEXORA TECH additions: 8 keyboards + 8 headsets (ids 43–58, with brand)
 *   ./data/product_specs.json      – manufacturer specification sheets, keyed by product id ([label, value] rows)
 *   ./data/product_variants.json   – variations (own SKU, price, stock) keyed by product id
 *
 * Every seeded stock level is written to the stock ledger (stock_movements) as an "initial" row.
 *
 * Reviews are NEVER touched here: the `reviews` collection belongs to real customers. After re-inserting
 * products the seed recomputes each product's rating_avg / rating_count from whatever reviews exist.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import Product, { slugify, syncFromVariants, variantLabel } from './models/Product.js';
import StockMovement from './models/StockMovement.js';
import CartItem from './models/CartItem.js';
import Promotion from './models/Promotion.js';
import Admin from './models/Admin.js';
import { seedFaqs } from './seeders/faqSeeder.js';
import bcrypt from 'bcryptjs';
import Review from './models/Review.js';
import { summarize } from './services/reviewService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, 'data', f), 'utf8'));
const janshop = readJson('janshop_products.json');
const additions = readJson('catalog_additions.json');
const SPECS = readJson('product_specs.json');
const VARIANTS = readJson('product_variants.json');
const products = [...janshop, ...additions];

// Brand for the original JanShop products (their SQL has no brand column).
const JANSHOP_BRANDS = {
  1: 'AOC', 2: 'MSI', 3: 'AOC', 4: 'Samsung', 5: 'LG', 6: 'ViewSonic',
  19: 'NVIDIA', 20: 'NVIDIA', 21: 'MSI', 22: 'AMD', 23: 'NVIDIA', 24: 'AMD',
  25: 'AMD', 26: 'Intel', 27: 'AMD', 28: 'Intel', 29: 'AMD', 30: 'Intel',
  31: 'Kingston', 32: 'Corsair', 33: 'G.Skill', 34: 'TEAMGROUP', 35: 'ADATA', 36: 'Crucial',
  37: 'Logitech', 38: 'Razer', 39: 'SteelSeries', 40: 'Corsair', 41: 'ASUS', 42: 'HyperX',
};

// Storefront merchandising flags needed by Project A's home page ("featured") & badges.
// These do NOT alter Project B's data – they only decide what appears on the home grid.
const FEATURED = [19, 25, 22, 27, 1, 43, 37, 51]; // 8 hand-picked (home shows the first row)
const BEST_SELLERS = [19, 25, 27, 37, 32, 43, 51];
const NEW_ARRIVALS = [22, 26, 50, 56, 58];

// Claimable coupons (Project A "Claimable Coupons" section + cart "Apply Coupon")
const PROMOTIONS = [
  { code: 'GEAR10', description: '10% off your selected gaming gear.', discount_type: 'percentage', discount_value: 10, claimed_validity_days: 30 },
  { code: 'SAVE500', description: '₱500 off any build. Min. purchase ₱10,000.', discount_type: 'fixed', discount_value: 500, min_order: 10000 },
  { code: 'FREESHIP', description: 'Free delivery on your next order.', discount_type: 'fixed', discount_value: 0, is_free_delivery: true },
];

async function run() {
  await connectDB();

  if (process.argv.includes('--destroy')) {
    const p = await Product.deleteMany({ _id: { $in: products.map((x) => x.id) } });
    const c = await Promotion.deleteMany({ code: { $in: PROMOTIONS.map((x) => x.code) } });
    console.log(`🗑  Removed ${p.deletedCount} products and ${c.deletedCount} promotions.`);
    return;
  }

  const docs = products.map((p) => ({
    _id: p.id,
    name: p.name,
    description: p.description,
    price: p.price,
    image: p.image,
    category: p.category,
    brand: p.brand || JANSHOP_BRANDS[p.id] || String(p.name).split(/\s+/)[0],
    stock: p.stock,
    specs: (SPECS[p.id] || []).map(([label, value]) => ({ label, value })),
    created_at: new Date(p.created_at.replace(' ', 'T') + '+08:00'),
    slug: slugify(p.name),
    is_active: true,
    is_featured: FEATURED.includes(p.id),
    is_best_seller: BEST_SELLERS.includes(p.id),
    is_new: NEW_ARRIVALS.includes(p.id),
    variants: (VARIANTS[p.id] || []).map((v) => ({ ...v, sku: v.sku.toUpperCase(), image: v.image || '', is_active: v.is_active !== false })),
  }));
  docs.forEach((d) => syncFromVariants(d)); // parent price = lowest variation, stock = sum

  // Only the catalogue's own ids are replaced – products added in the Admin panel (ids 59+) are kept.
  await Product.deleteMany({ _id: { $in: docs.map((d) => d._id) } });
  // insertMany with timestamps:false keeps the original Project B created_at values
  await Product.insertMany(docs, { timestamps: false });
  await Product.syncIndexes();
  await Review.syncIndexes();
  await CartItem.syncIndexes(); // cart lines are unique per (user, product, variation SKU)
  await StockMovement.syncIndexes();

  // Opening balances in the stock ledger (one row per product / variation)
  const opening = docs.flatMap((d) =>
    d.variants.length
      ? d.variants.map((v) => ({ product_id: d._id, product_name: d.name, sku: v.sku, variation: variantLabel(v), type: 'initial', quantity: v.stock, balance_after: v.stock, note: 'Seed – opening stock', actor_type: 'system', actor_name: 'Seed' }))
      : [{ product_id: d._id, product_name: d.name, sku: '', variation: '', type: 'initial', quantity: d.stock, balance_after: d.stock, note: 'Seed – opening stock', actor_type: 'system', actor_name: 'Seed' }]
  );
  await StockMovement.insertMany(opening);

  // Ratings come only from real customer reviews (none are seeded).
  const reviews = await Review.find({}, { product_id: 1, rating: 1 }).lean();
  let rated = 0;
  for (const d of docs) {
    const { average, count } = summarize(reviews.filter((r) => r.product_id === d._id));
    if (count) rated += 1;
    await Product.updateOne({ _id: d._id }, { $set: { rating_avg: average, rating_count: count } });
  }

  for (const promo of PROMOTIONS) {
    await Promotion.updateOne({ code: promo.code }, { $set: { is_active: true, ...promo } }, { upsert: true });
  }

  // Default admin account (created once – an existing admin's password is never reset)
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@hexoratech.ph').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Hexora@2026';
  const adminRes = await Admin.updateOne(
    { email: adminEmail },
    { $setOnInsert: { first_name: 'Store', last_name: 'Admin', email: adminEmail, role: 'admin', password: await bcrypt.hash(adminPassword, 12) } },
    { upsert: true }
  );

  // FAQs (seeders/faqSeeder.js): adds any missing questions from data/faqs.json, keeps edits made in Admin → FAQs
  const faqRes = await seedFaqs();

  const byCat = docs.reduce((acc, d) => ((acc[d.category] = (acc[d.category] || 0) + 1), acc), {});
  console.log(`🌱 Seeded ${docs.length} products into Atlas:`, byCat);
  console.log(`📋 Specification sheets loaded for ${docs.filter((d) => d.specs.length).length} products.`);
  console.log(`🧩 ${docs.reduce((n, d) => n + d.variants.length, 0)} variations on ${docs.filter((d) => d.variants.length).length} products; ${opening.length} opening-stock ledger rows.`);
  console.log(`⭐ Ratings recomputed from ${reviews.length} customer review(s) – ${rated} product(s) rated.`);
  console.log(adminRes.upsertedCount ? `🔐 Admin created → ${adminEmail} / ${adminPassword}  (log in at /admin/login and change it)` : `🔐 Admin ${adminEmail} already exists (password unchanged)`);
  console.log(`❓ ${faqRes.total} FAQs available (${faqRes.added} added) – run "npm run seed:faqs" to reset them to data/faqs.json`);
  console.log(`🎟  Upserted ${PROMOTIONS.length} claimable coupons: ${PROMOTIONS.map((p) => p.code).join(', ')}`);
}

run()
  .catch((err) => {
    console.error('❌ Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
