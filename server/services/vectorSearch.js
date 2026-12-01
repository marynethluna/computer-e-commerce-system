import Product from '../models/Product.js';
import { ai } from '../config/ai.js';
import { storefront } from './catalogRules.js';

/**
 * Semantic product search for the AI assistant.
 *
 *  • MongoDB Atlas (the production setup of this project): `$vectorSearch` on the Atlas Vector Search index
 *    "vector_index" (path "embedding", 3072 dims, cosine, filter field "is_active").
 *  • Fallback – exact cosine similarity computed in Node over the stored vectors. Used when $vectorSearch is not
 *    available (local/self-managed MongoDB, the automated tests) or when the Atlas index is missing / still building.
 *    For a catalogue of a few hundred products this is fast (one indexed query + a few hundred dot products).
 *
 * VECTOR_SEARCH_MODE=atlas forces $vectorSearch only, =local forces the fallback, =auto (default) tries Atlas first.
 * Scores are reported on Atlas' cosine scale: (1 + cosine) / 2, between 0 and 1.
 */
let atlasState = { ok: null, checkedAt: 0, reason: '' }; // remembers "Atlas search unavailable" for 5 minutes
const RECHECK_MS = 5 * 60 * 1000;
export const searchStatus = () => ({ mode: ai.vectorMode, atlas: atlasState.ok, reason: atlasState.reason });

/** [{ _id, score }] best first. `limit` / `numCandidates` default to 4 / 50. */
export async function searchProducts(queryVector, { limit = ai.limit, numCandidates = ai.numCandidates } = {}) {
  const mode = ai.vectorMode;
  const tryAtlas = mode === 'atlas' || (mode === 'auto' && (atlasState.ok !== false || Date.now() - atlasState.checkedAt > RECHECK_MS));
  if (tryAtlas) {
    try {
      const hits = await atlasSearch(queryVector, { limit, numCandidates });
      if (hits.length || mode === 'atlas') {
        atlasState = { ok: true, checkedAt: Date.now(), reason: '' };
        return hits;
      }
      // Atlas answers [] (no error) when the index doesn't exist yet or is still building
      if (await Product.exists({ 'embedding.0': { $exists: true } })) {
        remember(`Atlas index "${ai.indexName}" returned no results although products have embeddings – is the index created and READY?`);
      } else return [];
    } catch (e) {
      if (mode === 'atlas') throw e;
      remember(e.code === 6047401 || /only allowed on MongoDB Atlas|Unrecognized pipeline stage/i.test(e.message)
        ? '$vectorSearch is not supported by this MongoDB deployment'
        : `Atlas $vectorSearch failed: ${String(e.message).slice(0, 160)}`);
    }
  }
  return localSearch(queryVector, { limit });
}

function remember(reason) {
  if (atlasState.reason !== reason) console.warn(`ℹ️  AI product search: ${reason} → using the built-in cosine similarity fallback.`);
  atlasState = { ok: false, checkedAt: Date.now(), reason };
}

let useFilter = true; // false once Atlas says is_active isn't indexed as a filter field

async function atlasSearch(queryVector, { limit, numCandidates }) {
  const stage = { index: ai.indexName, path: 'embedding', queryVector, numCandidates, limit };
  const run = (filter) => Product.aggregate([
    { $vectorSearch: filter ? { ...stage, filter: { is_active: true } } : stage },
    { $project: { _id: 1, is_active: 1, discontinued_at: 1, score: { $meta: 'vectorSearchScore' } } },
  ]);
  let rows;
  try {
    rows = await run(useFilter);
  } catch (e) {
    // index created without the optional { "type": "filter", "path": "is_active" } field → search unfiltered
    if (!useFilter || !/filter/i.test(e.message)) throw e;
    useFilter = false;
    console.warn('ℹ️  AI product search: add { "type": "filter", "path": "is_active" } to the Atlas index for better results (README).');
    rows = await run(false);
  }
  // hidden/deactivated products are dropped here and again in loadProducts()
  return rows.filter((r) => r.is_active !== false && !r.discontinued_at).map((r) => ({ _id: r._id, score: r.score }));
}

async function localSearch(queryVector, { limit }) {
  const docs = await Product.find({ ...storefront(), 'embedding.0': { $exists: true } }, { _id: 1, embedding: 1 }).lean();
  const qn = Math.hypot(...queryVector) || 1;
  const scored = [];
  for (const d of docs) {
    const v = d.embedding;
    if (!v || v.length !== queryVector.length) continue;
    let dot = 0, vn = 0;
    for (let i = 0; i < v.length; i++) { dot += v[i] * queryVector[i]; vn += v[i] * v[i]; }
    const cos = dot / (qn * (Math.sqrt(vn) || 1));
    scored.push({ _id: d._id, score: (1 + cos) / 2 });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Fresh storefront records (current price & stock) for the given hits, in hit order. */
export async function loadProducts(ids) {
  if (!ids.length) return [];
  const docs = await Product.find(storefront({ _id: { $in: ids } }));
  const byId = new Map(docs.map((d) => [d._id, d]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}
