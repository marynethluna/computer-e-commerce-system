/**
 * scripts/searchProducts.js – check what the AI assistant would retrieve for a question (no chat model call).
 *
 *   npm run ai:search -- "best GPU for 1440p gaming"
 *
 * Prints the top matches with their relevance score, which ones pass the AI_MIN_SCORE threshold, and whether
 * Atlas $vectorSearch or the local cosine fallback answered. Use it to verify the Atlas index and tune AI_MIN_SCORE.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { ai } from '../config/ai.js';
import Product from '../models/Product.js';
import { embedQuery } from '../services/productEmbeddings.js';
import { searchProducts, searchStatus } from '../services/vectorSearch.js';
import { relevant } from '../services/shoppingAssistant.js';

process.env.EMBED_HOOKS = 'off';
const query = process.argv.slice(2).filter((a) => !a.startsWith('--')).join(' ').trim();

async function main() {
  if (!query) throw new Error('Usage: npm run ai:search -- "your question"');
  if (!ai.enabled) throw new Error('GEMINI_API_KEY is missing in server/.env');
  await connectDB();
  const withVectors = await Product.countDocuments({ embedding: { $size: ai.dimensions } });
  console.log(`🧠 ${withVectors} product(s) have a ${ai.dimensions}-dim embedding`);
  const vector = await embedQuery(query);
  const hits = await searchProducts(vector, { limit: 8 });
  const st = searchStatus();
  console.log(`🔎 Search engine: ${st.atlas === true ? `Atlas $vectorSearch (index "${ai.indexName}")` : `local cosine fallback${st.reason ? ` – ${st.reason}` : ''}`}`);
  const keep = new Set(relevant(hits.slice(0, ai.limit)).map((h) => h._id));
  const names = new Map((await Product.find({ _id: { $in: hits.map((h) => h._id) } }, { name: 1, category: 1, price: 1, stock: 1 }).lean()).map((p) => [p._id, p]));
  console.log(`\n"${query}"  (threshold AI_MIN_SCORE=${ai.minScore})\n`);
  hits.forEach((h, i) => {
    const p = names.get(h._id) || {};
    console.log(`${keep.has(h._id) ? '✅' : '  '} ${String(i + 1).padStart(2)}. ${h.score.toFixed(4)}  #${h._id} ${p.name} [${p.category}] ₱${p.price} · stock ${p.stock}`);
  });
  if (!hits.length) console.log('   (no results – run "npm run embed" and check the Atlas index)');
  console.log('\n✅ = would be sent to the AI and shown as product cards (top 4, above the threshold)');
}

main()
  .catch((e) => { console.error('❌', e.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
