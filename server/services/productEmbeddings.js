import crypto from 'node:crypto';
import Product from '../models/Product.js';
import { ai, gemini, toAiError, withRetry } from '../config/ai.js';

/**
 * Product embeddings for the AI Shopping Assistant (RAG).
 *
 * Only the SEARCHABLE information is embedded – name, brand, category, description and the spec sheet. Price and
 * stock are deliberately NOT part of the vector: they change all the time and are always read fresh from MongoDB
 * when the assistant answers. A SHA-256 of the embedded text (+ model + dimensions) is stored next to the vector
 * (`embedding_hash`), so a product is only re-embedded when its searchable text really changed.
 *
 * Writes go straight to the collection with $set on the embedding fields only – they can never overwrite or
 * delete other product data, and they don't re-trigger the model's update hooks.
 */
export const SEARCHABLE_FIELDS = ['name', 'brand', 'category', 'description', 'specs'];

/** The text that represents a product in vector space. */
export function productEmbeddingText(p) {
  const specs = (p.specs || []).filter((s) => s?.label || s?.value).map((s) => `${s.label}: ${s.value}`.trim());
  return [
    `Product: ${p.name || ''}`,
    p.brand ? `Brand: ${p.brand}` : '',
    `Category: ${p.category || ''}`,
    p.description ? `Description: ${String(p.description).slice(0, 3000)}` : '',
    specs.length ? `Specifications:\n${specs.join('\n')}` : '',
  ].filter(Boolean).join('\n');
}

export const embeddingHash = (text) => crypto.createHash('sha256').update(`${ai.embedModel}|${ai.dimensions}|${text}`).digest('hex');

export const isValidEmbedding = (v) => Array.isArray(v) && v.length === ai.dimensions && v.every((x) => Number.isFinite(x));

/** gemini-embedding-001 vectors are only pre-normalised at 3072 dims – normalise smaller ones (cosine-safe). */
function normalise(v) {
  if (v.length === 3072) return v;
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

/**
 * Embed up to 100 texts in ONE Gemini request.
 * taskType: RETRIEVAL_DOCUMENT for products, RETRIEVAL_QUERY for shopper questions.
 */
export async function embedTexts(texts, taskType = 'RETRIEVAL_DOCUMENT') {
  if (!texts.length) return [];
  try {
    const res = await withRetry(async () => (await gemini()).models.embedContent({
      model: ai.embedModel,
      contents: texts,
      config: { taskType, outputDimensionality: ai.dimensions },
    }));
    const vectors = (res.embeddings || []).map((e) => normalise(e.values || []));
    if (vectors.length !== texts.length || !vectors.every(isValidEmbedding)) {
      throw new Error(`Embedding response had ${vectors.length} vector(s) / ${vectors[0]?.length ?? 0} dims – expected ${texts.length} × ${ai.dimensions}`);
    }
    return vectors;
  } catch (e) {
    throw toAiError(e, 'Product search');
  }
}

// Recent question vectors (same question → no second embedding call, e.g. the starter questions). Small LRU.
const queryCache = new Map();
const QUERY_CACHE_MAX = 300;
const QUERY_CACHE_MS = 6 * 3600e3;

export async function embedQuery(text) {
  const key = String(text).slice(0, 2000);
  const hit = queryCache.get(key);
  if (hit && Date.now() - hit.at < QUERY_CACHE_MS) {
    queryCache.delete(key);
    queryCache.set(key, hit); // most recently used last
    return hit.vector;
  }
  const vector = (await embedTexts([key], 'RETRIEVAL_QUERY'))[0];
  queryCache.set(key, { vector, at: Date.now() });
  if (queryCache.size > QUERY_CACHE_MAX) queryCache.delete(queryCache.keys().next().value);
  return vector;
}

/**
 * Embed a batch of product documents (needs name, brand, category, description, specs) and save the vectors.
 * Returns { saved, failed: [{ id, error }] }. Nothing but the embedding fields is written.
 */
export async function embedAndSaveProducts(products) {
  if (!products.length) return { saved: 0, failed: [] };
  const texts = products.map(productEmbeddingText);
  let vectors;
  try {
    vectors = await embedTexts(texts, 'RETRIEVAL_DOCUMENT');
  } catch (e) {
    return { saved: 0, failed: products.map((p) => ({ id: p._id, error: e.message })) };
  }
  const now = new Date();
  const ops = products.map((p, i) => ({
    updateOne: { filter: { _id: p._id }, update: { $set: { embedding: vectors[i], embedding_hash: embeddingHash(texts[i]), embedded_at: now } } },
  }));
  await Product.collection.bulkWrite(ops, { ordered: false });
  return { saved: products.length, failed: [] };
}

const SOURCE_FIELDS = { name: 1, brand: 1, category: 1, description: 1, specs: 1, embedding_hash: 1, embedding_dims: { $size: { $ifNull: ['$embedding', []] } } };

/** Products whose embedding is missing, has the wrong size, or was built from different text/model/dimensions. */
export async function staleProducts({ ids = null, force = false } = {}) {
  const match = ids ? { _id: { $in: ids } } : {};
  const rows = await Product.aggregate([{ $match: match }, { $project: SOURCE_FIELDS }, { $sort: { _id: 1 } }]);
  return rows.filter((r) => force || r.embedding_dims !== ai.dimensions || r.embedding_hash !== embeddingHash(productEmbeddingText(r)));
}

/* ───────── background re-embedding after product create / update (called from the Product model hooks) ───────── */

const pending = new Set();
let timer = null;
let running = false;

/**
 * Queue products for (re-)embedding. Debounced and batched; never throws and never blocks the request that changed
 * the product. If Gemini is down the old vector simply stays until the next change or `npm run embed`.
 */
export function scheduleProductEmbedding(ids) {
  if (!ai.enabled) return;
  for (const id of [].concat(ids)) if (id != null) pending.add(Number(id));
  if (!pending.size) return;
  clearTimeout(timer);
  timer = setTimeout(flush, 1200);
  timer.unref?.();
}

async function flush() {
  if (running) return void (timer = setTimeout(flush, 1500));
  running = true;
  try {
    while (pending.size) {
      const ids = [...pending].slice(0, 50);
      ids.forEach((id) => pending.delete(id));
      const todo = await staleProducts({ ids }); // unchanged text → skipped (no API call)
      if (!todo.length) continue;
      const { saved, failed } = await embedAndSaveProducts(todo);
      if (saved) console.log(`🧠 Embedded ${saved} product(s) for the AI assistant`);
      if (failed.length) console.warn(`⚠️  Could not embed product(s) ${failed.map((f) => f.id).join(', ')}: ${failed[0].error} – run "npm run embed" later`);
    }
  } catch (e) {
    console.warn('⚠️  Product embedding failed:', e.message);
  } finally {
    running = false;
  }
}

/** For tests/scripts: wait until queued embeddings are written. */
export async function drainEmbeddingQueue(maxMs = 15000) {
  const end = Date.now() + maxMs;
  if (pending.size && !running) { clearTimeout(timer); await flush(); }
  while ((pending.size || running) && Date.now() < end) await new Promise((r) => setTimeout(r, 100));
}
