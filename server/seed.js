/**
 * seed.js – loads Project B (janshop) products into MongoDB Atlas.
 *
 *   npm run seed            → wipe + insert products (and demo coupons)
 *   npm run seed:destroy    → remove seeded products & coupons
 *
 * Source data: ./data/janshop_products.json (identical copy of /janshop_products.json, extracted
 * from janshop/janshop.sql → table `products`).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import Product, { slugify } from './models/Product.js';
import Promotion from './models/Promotion.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const products = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/janshop_products.json'), 'utf8'));

// Storefront merchandising flags needed by Project A's home page ("featured") & badges.
// These do NOT alter Project B's data – they only decide what appears on the home grid.
const FEATURED = [1, 19, 22, 25, 26, 27, 20, 32, 33, 37, 38, 4];
const BEST_SELLERS = [19, 25, 27, 37, 32];
const NEW_ARRIVALS = [22, 26];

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
    stock: p.stock,
    created_at: new Date(p.created_at.replace(' ', 'T') + '+08:00'),
    slug: slugify(p.name),
    is_active: true,
    is_featured: FEATURED.includes(p.id),
    is_best_seller: BEST_SELLERS.includes(p.id),
    is_new: NEW_ARRIVALS.includes(p.id),
  }));

  await Product.deleteMany({});
  // insertMany with timestamps:false keeps the original Project B created_at values
  await Product.insertMany(docs, { timestamps: false });
  await Product.syncIndexes();

  for (const promo of PROMOTIONS) {
    await Promotion.updateOne({ code: promo.code }, { $set: { is_active: true, ...promo } }, { upsert: true });
  }

  const byCat = docs.reduce((acc, d) => ((acc[d.category] = (acc[d.category] || 0) + 1), acc), {});
  console.log(`🌱 Seeded ${docs.length} products into Atlas:`, byCat);
  console.log(`🎟  Upserted ${PROMOTIONS.length} claimable coupons: ${PROMOTIONS.map((p) => p.code).join(', ')}`);
}

run()
  .catch((err) => {
    console.error('❌ Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
