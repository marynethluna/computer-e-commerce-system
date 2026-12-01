import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateAsk, relevant, LIMITS } from '../services/shoppingAssistant.js';
import { productEmbeddingText, embeddingHash, isValidEmbedding, embedTexts } from '../services/productEmbeddings.js';
import { toAiError, AiUnavailable } from '../config/ai.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { startMockGemini } from './mockGemini.js';

test('validateAsk: message required, trimmed, length-capped', () => {
  assert.equal(validateAsk({})[1], 'Please type a question.');
  assert.equal(validateAsk({ message: '   \n ' })[1], 'Please type a question.');
  assert.equal(validateAsk({ message: 42 })[1], 'Please type a question.');
  assert.match(validateAsk({ message: 'x'.repeat(LIMITS.message + 1) })[1], /under 500/);
  const [v] = validateAsk({ message: '  Best   GPU?  ' });
  assert.deepEqual(v, { message: 'Best GPU?', history: [] });
});

test('validateAsk: history must be [{role:user|assistant, content:string}] – capped and truncated', () => {
  assert.equal(validateAsk({ message: 'hi', history: 'nope' })[1], 'Invalid conversation history.');
  assert.equal(validateAsk({ message: 'hi', history: [{ role: 'system', content: 'x' }] })[1], 'Invalid conversation history.');
  assert.equal(validateAsk({ message: 'hi', history: [{ role: 'user', content: { $gt: '' } }] })[1], 'Invalid conversation history.');
  assert.match(validateAsk({ message: 'hi', history: Array(51).fill({ role: 'user', content: 'a' }) })[1], /too long/);
  const many = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i} ${'z'.repeat(3000)}` }));
  const [v] = validateAsk({ message: 'hi', history: many });
  assert.equal(v.history.length, LIMITS.historyItems);
  assert.ok(v.history.every((h) => h.content.length <= LIMITS.historyChars));
  assert.ok(v.history[0].content.startsWith('m8'));
});

test('relevant(): absolute threshold + band below the best hit', () => {
  const hits = [{ _id: 1, score: 0.9 }, { _id: 2, score: 0.85 }, { _id: 3, score: 0.8 }, { _id: 4, score: 0.6 }];
  assert.deepEqual(relevant(hits, 0.7, 0.08).map((h) => h._id), [1, 2]);
  assert.deepEqual(relevant(hits, 0.95).map((h) => h._id), []);
  assert.deepEqual(relevant([], 0.7), []);
});

test('embedding text: searchable fields only (no price / stock); hash changes only with that text', () => {
  const p = { name: 'RTX 5090', brand: 'NVIDIA', category: 'Graphics Card', description: 'Fast', specs: [{ label: 'VRAM', value: '32 GB' }], price: 100, stock: 3 };
  const t = productEmbeddingText(p);
  assert.match(t, /Product: RTX 5090/); assert.match(t, /Brand: NVIDIA/); assert.match(t, /VRAM: 32 GB/);
  assert.doesNotMatch(t, /100|Stock/i);
  assert.equal(embeddingHash(t), embeddingHash(productEmbeddingText({ ...p, price: 999, stock: 0 })));
  assert.notEqual(embeddingHash(t), embeddingHash(productEmbeddingText({ ...p, description: 'Faster' })));
  assert.notEqual(embeddingHash(t), embeddingHash(productEmbeddingText({ ...p, specs: [{ label: 'VRAM', value: '24 GB' }] })));
});

test('isValidEmbedding: 3072 finite numbers', () => {
  assert.equal(isValidEmbedding(new Array(3072).fill(0.1)), true);
  assert.equal(isValidEmbedding(new Array(768).fill(0.1)), false);
  assert.equal(isValidEmbedding([...new Array(3071).fill(0), NaN]), false);
  assert.equal(isValidEmbedding(null), false);
});

test('toAiError: friendly messages, no internals', () => {
  const quota = toAiError(Object.assign(new Error('got status: 429 RESOURCE_EXHAUSTED key=AIza123'), { status: 429 }));
  assert.ok(quota instanceof AiUnavailable); assert.equal(quota.retryAfter, 60); assert.doesNotMatch(quota.message, /AIza|429/);
  assert.equal(toAiError(Object.assign(new Error('aborted'), { name: 'AbortError' })).status, 504);
  assert.match(toAiError(Object.assign(new Error('API key not valid'), { status: 400 })).message, /not configured/);
  assert.match(toAiError(new Error('ECONNRESET')).message, /temporarily unavailable/);
});

test('rateLimit: blocks after N per window per IP, sets Retry-After', () => {
  const mw = rateLimit({ name: 't', windows: [[60_000, 2]] });
  const req = { ip: '1.2.3.4' };
  const out = [];
  const res = () => ({ headers: {}, set(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { out.push([this.code, b, this.headers]); } });
  let passed = 0;
  for (let i = 0; i < 3; i++) mw(req, res(), () => passed++);
  assert.equal(passed, 2);
  assert.equal(out[0][0], 429); assert.ok(Number(out[0][2]['Retry-After']) >= 1);
  mw({ ip: '5.6.7.8' }, res(), () => passed++);
  assert.equal(passed, 3);
});

test('embedTexts via @google/genai against a mock Gemini: batch, 3072 dims, quota error → AiUnavailable', async () => {
  const { server, calls } = await startMockGemini(0);
  const { port } = server.address();
  const saved = { ...process.env };
  Object.assign(process.env, { GEMINI_API_KEY: 'test-key', GEMINI_BASE_URL: `http://127.0.0.1:${port}` });
  try {
    const v = await embedTexts(['gaming keyboard', 'graphics card'], 'RETRIEVAL_DOCUMENT');
    assert.equal(v.length, 2); assert.equal(v[0].length, 3072); assert.equal(calls.embed, 1);
    await assert.rejects(embedTexts(['MOCK429'], 'RETRIEVAL_QUERY'), (e) => e instanceof AiUnavailable && /busy/.test(e.message));
  } finally {
    process.env = saved;
    server.close();
  }
});

import { parseAnswer, sharesKeyword } from '../services/shoppingAssistant.js';
import { isModelUnavailable, CHAT_MODEL_FALLBACKS, ai } from '../config/ai.js';

test('parseAnswer: JSON {reply, product_ids}; plain text → pickedIds null', () => {
  assert.deepEqual(parseAnswer('{"reply":"Hi **there**","product_ids":[21,"20",1.5]}'), { reply: 'Hi **there**', pickedIds: [21, '20'] });
  assert.deepEqual(parseAnswer('```json\n{"reply":"x","product_ids":[]}\n```'), { reply: 'x', pickedIds: [] });
  assert.deepEqual(parseAnswer('Just text'), { reply: 'Just text', pickedIds: null });
});

test('sharesKeyword (fallback relevance): laptops ≠ monitors/CPUs, GPU question = graphics cards', () => {
  const gpu = { name: 'MSI GeForce RTX 5070', category: 'GPU', brand: 'MSI', specs: [] };
  const mon = { name: 'AOC Gaming Monitor 144Hz', category: 'Monitor', brand: 'AOC', specs: [] };
  assert.equal(sharesKeyword('do you sell laptops?', mon), false);
  assert.equal(sharesKeyword('do you sell laptops?', gpu), false);
  assert.equal(sharesKeyword('best GPU for 1440p gaming?', gpu), true);
  assert.equal(sharesKeyword('need a new monitor', mon), true);
});

test('chat model: default is a current model; retired-model errors switch models, quota errors do not', () => {
  const saved = process.env.GEMINI_CHAT_MODEL;
  delete process.env.GEMINI_CHAT_MODEL;
  assert.equal(ai.chatModel, 'gemini-3.5-flash-lite');
  process.env.GEMINI_CHAT_MODEL = 'gemini-2.5-flash';
  assert.deepEqual(ai.chatModels, ['gemini-2.5-flash', ...CHAT_MODEL_FALLBACKS]);
  if (saved === undefined) delete process.env.GEMINI_CHAT_MODEL; else process.env.GEMINI_CHAT_MODEL = saved;
  assert.equal(isModelUnavailable({ status: 404, message: 'models/gemini-2.5-flash is not found' }), true);
  assert.equal(isModelUnavailable({ status: 400, message: 'This model is no longer available to new users' }), true);
  assert.equal(isModelUnavailable({ status: 429, message: 'Resource exhausted' }), false);
  assert.equal(isModelUnavailable({ status: 500, message: 'internal' }), false);
});

import { thinkingFor, isOverloaded } from '../config/ai.js';
test('fallback list has no closed models; thinking settings per model; 503 high demand = overloaded', () => {
  assert.ok(!CHAT_MODEL_FALLBACKS.some((m) => m.startsWith('gemini-2.5')));
  assert.deepEqual(thinkingFor('gemini-2.5-flash'), { thinkingBudget: 0 });
  assert.equal(thinkingFor('gemini-3.5-flash-lite'), undefined);
  assert.deepEqual(thinkingFor('gemini-3.6-flash'), { thinkingLevel: 'MINIMAL' });
  assert.deepEqual(thinkingFor('gemini-3.8-flash'), { thinkingLevel: 'LOW' });
  assert.equal(isOverloaded({ status: 503, message: 'This model is currently experiencing high demand.' }), true);
  assert.equal(isOverloaded({ status: 500, message: 'internal' }), false);
});
