/**
 * scripts/aiCheck.js – health check for the AI Shopping Assistant.
 *
 *   npm run ai:check
 *
 * Tests, one by one: the API key, the Gemini SDK, the embedding model, every chat model in the fallback list,
 * the product embeddings in MongoDB and the Atlas Vector Search index. Prints the exact error for anything that fails.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { askAssistant } from '../services/shoppingAssistant.js';
import { ai, gemini, describeAiError, thinkingFor, isOverloaded, isModelUnavailable } from '../config/ai.js';
import Product from '../models/Product.js';
import { embedQuery } from '../services/productEmbeddings.js';
import { searchProducts, searchStatus } from '../services/vectorSearch.js';

process.env.EMBED_HOOKS = 'off';
const ok = (m) => console.log(`  ✅ ${m}`);
const took = (t) => `(${((Date.now() - t) / 1000).toFixed(1)} s)`;
const bad = (m) => { console.log(`  ❌ ${m}`); process.exitCode = 1; };

async function main() {
  console.log('1) Configuration');
  if (!ai.enabled) return bad('GEMINI_API_KEY is empty in server/.env');
  ok(`GEMINI_API_KEY set (${String(process.env.GEMINI_API_KEY).trim().length} characters)`);
  let client;
  try { client = await gemini(); ok('@google/genai SDK loaded'); } catch (e) { return bad(e.message); }

  console.log(`\n2) Embedding model (${ai.embedModel}, ${ai.dimensions} dims)`);
  let vector = null;
  const tEmbed = Date.now();
  try { vector = await embedQuery('best GPU for 1440p gaming'); ok(`query embedded → ${vector.length} numbers ${took(tEmbed)}`); } catch (e) { bad(`${e.message} – ${describeAiError(e.cause || e)}`); }

  console.log('\n3) Chat models (first one that works is used)');
  let working = null;
  for (const model of ai.chatModels) {
    const tModel = Date.now();
    try {
      const config = { maxOutputTokens: 50, temperature: 0 };
      const thinking = thinkingFor(model);
      if (thinking) config.thinkingConfig = thinking;
      const res = await client.models.generateContent({ model, contents: [{ role: 'user', parts: [{ text: 'Reply with the single word: ready' }] }], config });
      ok(`${model} → "${String(res.text || '').trim().slice(0, 40)}" ${took(tModel)}`);
      working ||= model;
    } catch (e) {
      const why = isOverloaded(e) ? 'busy right now (temporary overload on Google\'s side – fine as a backup)'
        : isModelUnavailable(e) ? 'not available for your API key (skipped automatically)'
        : 'error';
      console.log(`  ⚠️  ${model} → ${why}\n      ${describeAiError(e)}`);
    }
  }
  if (!working) bad('No chat model answered – see the errors above. 503 = Google overloaded (try again in a few minutes); 429 = free-tier quota used up; 400/403 = key problem.');
  else {
    ok(`The assistant will answer with "${working}" (the others are only backups)`);
    if (working !== ai.chatModel) console.log(`  ℹ️  "${ai.chatModel}" didn't answer just now. If it keeps failing, put GEMINI_CHAT_MODEL=${working} in server/.env.`);
  }

  console.log('\n4) Product embeddings in MongoDB');
  await connectDB();
  const total = await Product.countDocuments();
  const withVec = await Product.countDocuments({ embedding: { $size: ai.dimensions } });
  (withVec === total ? ok : bad)(`${withVec} / ${total} products have a ${ai.dimensions}-dim embedding${withVec < total ? ' – run "npm run embed"' : ''}`);

  console.log('\n5) Vector search');
  if (vector) {
    const tSearch = Date.now();
    const hits = await searchProducts(vector, { limit: 3 });
    const searchTime = took(tSearch);
    const st = searchStatus();
    if (st.atlas === true) ok(`Atlas $vectorSearch on index "${ai.indexName}" → ${hits.length} result(s) ${searchTime}`);
    else bad(`Atlas $vectorSearch not used: ${st.reason || 'unknown'} (the built-in fallback answers meanwhile)`);
    const names = new Map((await Product.find({ _id: { $in: hits.map((h) => h._id) } }, { name: 1 }).lean()).map((p) => [p._id, p.name]));
    hits.forEach((h) => console.log(`     ${h.score.toFixed(3)}  ${names.get(h._id)}`));
  }

  console.log('\n6) Full answer, exactly like the chat ("Best GPU for 1440p gaming?")');
  if (working) {
    const tAsk = Date.now();
    try {
      const r = await askAssistant({ message: 'Best GPU for 1440p gaming?', history: [] });
      ok(`answered ${took(tAsk)} with ${r.products.length} product card(s): "${r.reply.replace(/\s+/g, ' ').slice(0, 90)}…"`);
      if (Date.now() - tAsk > 8000) console.log('  ℹ️  Slow – see the timing line above and "Slow answers" in the README.');
    } catch (e) {
      bad(`the chat answer failed: ${e.message} – ${describeAiError(e.cause || e)}`);
    }
  }

  console.log(process.exitCode ? '\n❌ Fix the items marked ❌ above.' : '\n✅ Everything works.');
}

main()
  .catch((e) => { console.error('❌', e.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
