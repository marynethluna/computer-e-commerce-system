/**
 * scripts/embedProducts.js – creates the Gemini embeddings the AI Shopping Assistant searches.
 *
 *   npm run embed                 → embed products that have no / an outdated embedding (safe to re-run any time)
 *   npm run embed:reindex         → re-embed EVERY product (e.g. after changing GEMINI_EMBED_DIMENSIONS)
 *   node scripts/embedProducts.js --batch=25 --dry-run
 *
 * "Outdated" = missing vector, wrong number of dimensions, or name/brand/category/description/specs changed since
 * it was embedded (tracked by embedding_hash). Products are embedded in batches (one Gemini request per batch);
 * a failed batch is reported and the rest continue. Only the embedding fields are written.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { ai } from '../config/ai.js';
import Product from '../models/Product.js';
import { staleProducts, embedAndSaveProducts } from '../services/productEmbeddings.js';

process.env.EMBED_HOOKS = 'off';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, d) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1]) || d;
const reindex = flag('reindex') || flag('force');
const dryRun = flag('dry-run');
const batchSize = Math.min(100, Math.max(1, opt('batch', 20)));
const pauseMs = opt('pause', 400); // be gentle with the free-tier rate limit

async function main() {
  if (!ai.enabled && !dryRun) throw new Error('GEMINI_API_KEY is missing in server/.env – get a key at https://aistudio.google.com/apikey');
  if (!dryRun) {
    try {
      await import('@google/genai');
    } catch {
      throw new Error('The "@google/genai" package is not installed. Run "npm install" inside the server folder first (Node.js 22 or newer).');
    }
  }
  await connectDB();

  const total = await Product.countDocuments();
  const todo = await staleProducts({ force: reindex });
  const skipped = total - todo.length;
  console.log(`🧠 Model ${ai.embedModel} · ${ai.dimensions} dimensions · batch ${batchSize}${reindex ? ' · REINDEX (all products)' : ''}${dryRun ? ' · DRY RUN' : ''}`);
  console.log(`📦 ${total} products · ${todo.length} to embed · ${skipped} already up to date (skipped)`);
  if (dryRun || !todo.length) return summary({ total, embedded: 0, skipped, failed: [] });

  let embedded = 0;
  const failed = [];
  for (let i = 0; i < todo.length; i += batchSize) {
    const batch = todo.slice(i, i + batchSize);
    const res = await embedAndSaveProducts(batch);
    embedded += res.saved;
    failed.push(...res.failed);
    const done = Math.min(i + batchSize, todo.length);
    const pct = Math.round((done / todo.length) * 100);
    console.log(`   [${String(pct).padStart(3)}%] ${done}/${todo.length}  ✓ ${res.saved}${res.failed.length ? `  ✗ ${res.failed.length} (${res.failed[0].error})` : ''}`);
    if (done < todo.length && pauseMs) await new Promise((r) => setTimeout(r, pauseMs));
  }
  summary({ total, embedded, skipped, failed });
}

function summary({ total, embedded, skipped, failed }) {
  console.log('\n──────── Embedding summary ────────');
  console.log(`   Products:  ${total}`);
  console.log(`   Embedded:  ${embedded}`);
  console.log(`   Skipped:   ${skipped} (already up to date)`);
  console.log(`   Failed:    ${failed.length}${failed.length ? ` → ids ${failed.map((f) => f.id).join(', ')}` : ''}`);
  if (failed.length) {
    console.log('   Re-run "npm run embed" to retry the failed products.');
    process.exitCode = 1;
  } else if (embedded) {
    console.log(`   ✅ Done. Make sure the Atlas Vector Search index "${ai.indexName}" exists (README → AI Shopping Assistant).`);
  }
}

main()
  .catch((e) => {
    console.error('❌', e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
