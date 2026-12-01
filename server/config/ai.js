/**
 * AI Shopping Assistant settings (all overridable in server/.env). The Gemini API key lives ONLY on the server:
 * the React app talks to POST /api/chat/ask and never sees the key.
 *
 *   GEMINI_API_KEY              required – Google AI Studio key (assistant + embeddings are off without it)
 *   GEMINI_CHAT_MODEL           default gemini-3.5-flash-lite (Google's replacement for the deprecated gemini-2.5-flash,
 *                               which new API keys can no longer use). If the model isn't available to your key, the
 *                               assistant automatically tries the next one in CHAT_MODEL_FALLBACKS.
 *   GEMINI_EMBED_MODEL          default gemini-embedding-001
 *   GEMINI_EMBED_DIMENSIONS     default 3072 – MUST equal numDimensions of the Atlas index "vector_index"
 *   GEMINI_TIMEOUT_MS           default 20000 – per Gemini request
 *   VECTOR_SEARCH_MODE          auto (default) | atlas | local – see services/vectorSearch.js
 *   AI_MIN_SCORE                default 0.70 – minimum relevance (0–1, Atlas cosine score) for a product to be recommended
 *   AI_RATE_PER_MIN / AI_RATE_PER_HOUR   default 8 / 60 – questions per visitor
 *   GEMINI_BASE_URL             optional – custom API endpoint (corporate proxy / automated tests); leave empty normally
 */
/* Load the Gemini SDK once at startup (not on the first question): a module loaded mid-request makes
 * `node --watch` (npm run dev) restart the server on some systems, cutting off that chat request.
 * If the package isn't installed, the store still starts and only the assistant reports it. */
let GoogleGenAI = null;
let sdkError = null;
try {
  ({ GoogleGenAI } = await import('@google/genai'));
} catch (e) {
  sdkError = e;
  console.error('❌ The "@google/genai" package is not installed – run "npm install" inside the server folder (needs Node.js 22+). The AI assistant is off until then.');
}

const int = (v, d, min = 1) => (Number.isFinite(Number(v)) && Number(v) >= min ? Math.floor(Number(v)) : d);
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

// Tried in order when a model is retired / not enabled for the API key (404 "no longer available to new users") or is
// overloaded (503 "high demand"). All three have a free tier. (gemini-2.5-flash / -2.5-flash-lite are closed to new keys.)
export const CHAT_MODEL_FALLBACKS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'];

/** Keep answers fast: as little "thinking" as each model allows (Flash-Lite models already default to minimal). */
export function thinkingFor(model) {
  if (/^gemini-2\.5-/.test(model)) return { thinkingBudget: 0 };
  if (/lite/.test(model)) return undefined;
  if (/^gemini-3(\.6)?-flash/.test(model)) return { thinkingLevel: 'MINIMAL' };
  if (/^gemini-(3\.[7-9]|4)/.test(model)) return { thinkingLevel: 'LOW' };
  return undefined;
}

/** Google's servers are temporarily overloaded (503 "high demand" / UNAVAILABLE) – another model may still answer. */
export function isOverloaded(e) {
  const status = Number(e?.status || 0);
  return status === 503 || /high demand|overloaded|UNAVAILABLE/.test(String(e?.message || ''));
}

export const ai = {
  get enabled() { return Boolean(String(process.env.GEMINI_API_KEY || '').trim()); },
  get chatModel() { return process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite'; },
  /** Configured model first, then current free-tier models (deduplicated). */
  get chatModels() { return [...new Set([this.chatModel, ...CHAT_MODEL_FALLBACKS])]; },
  get embedModel() { return process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001'; },
  get dimensions() { return int(process.env.GEMINI_EMBED_DIMENSIONS, 3072, 128); },
  get timeoutMs() { return int(process.env.GEMINI_TIMEOUT_MS, 20000, 1000); },
  get vectorMode() { return ['atlas', 'local'].includes(process.env.VECTOR_SEARCH_MODE) ? process.env.VECTOR_SEARCH_MODE : 'auto'; },
  get minScore() { return Math.min(0.99, Math.max(0, num(process.env.AI_MIN_SCORE, 0.7))); },
  get ratePerMin() { return int(process.env.AI_RATE_PER_MIN, 8); },
  get ratePerHour() { return int(process.env.AI_RATE_PER_HOUR, 60); },
  indexName: 'vector_index',
  numCandidates: 50,
  limit: 4,
};

let client = null;
let clientKey = '';

/**
 * Shared Gemini client (official @google/genai SDK). Throws AiUnavailable when no key is configured.
 */
export async function gemini() {
  const key = String(process.env.GEMINI_API_KEY || '').trim();
  if (!key) throw new AiUnavailable('The AI assistant is not configured (GEMINI_API_KEY is missing).');
  if (!client || clientKey !== key) {
    if (!GoogleGenAI) throw new AiUnavailable('The AI assistant is not installed correctly.', { cause: sdkError });
    const httpOptions = { timeout: ai.timeoutMs };
    if (process.env.GEMINI_BASE_URL) httpOptions.baseUrl = process.env.GEMINI_BASE_URL;
    client = new GoogleGenAI({ apiKey: key, httpOptions });
    clientKey = key;
  }
  return client;
}

/** AI features are switched off or the provider can't be reached – shown to shoppers as a friendly message. */
export class AiUnavailable extends Error {
  constructor(message, { status = 503, retryAfter = 0, cause } = {}) {
    super(message);
    this.name = 'AiUnavailable';
    this.status = status;
    this.retryAfter = retryAfter;
    if (cause) this.cause = cause;
  }
}

/** Gemini SDK / network error → AiUnavailable with a safe message (no keys, URLs or stack traces). */
export function toAiError(e, what = 'The AI assistant') {
  if (e instanceof AiUnavailable) return e;
  const status = Number(e?.status || e?.code || 0);
  const msg = String(e?.message || '');
  if (e?.name === 'AbortError' || /timed? ?out|ETIMEDOUT|aborted/i.test(msg)) return new AiUnavailable(`${what} took too long to answer. Please try again.`, { status: 504, cause: e });
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg)) return new AiUnavailable(`${what} is busy right now. Please try again in a minute.`, { status: 503, retryAfter: 60, cause: e });
  if (status === 400 && /API key|API_KEY/i.test(msg)) return new AiUnavailable(`${what} is not configured correctly.`, { status: 503, cause: e });
  if (status === 401 || status === 403) return new AiUnavailable(`${what} is not configured correctly.`, { status: 503, cause: e });
  return new AiUnavailable(`${what} is temporarily unavailable. Please try again shortly.`, { status: 503, cause: e });
}

/** Is this error "the model doesn't exist / isn't available to this key" (→ try another model)? */
export function isModelUnavailable(e) {
  const status = Number(e?.status || 0);
  const msg = String(e?.message || '');
  if (status === 429 || status >= 500) return false;
  return status === 404 || /not found|no longer available|not available|not supported|deprecated|is not enabled|unknown model|invalid model/i.test(msg);
}

/** Short, key-free description of a Gemini error for the server log. */
export function describeAiError(e) {
  const status = e?.status ? `${e.status} ` : '';
  return `${status}${String(e?.message || e).replace(/AIza[0-9A-Za-z_-]{20,}/g, '[key]').replace(/\s+/g, ' ').slice(0, 300)}`;
}

/** Retry transient Gemini failures (429 / 5xx / network) with exponential backoff. */
export async function withRetry(fn, { attempts = 3, baseMs = 800, retryIf = () => true } = {}) {
  let last;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      const status = Number(e?.status || 0);
      if (e instanceof AiUnavailable || isModelUnavailable(e)) break; // configuration problem – retrying won't help
      const timedOut = e?.name === 'AbortError' || /timed? ?out|aborted/i.test(String(e?.message));
      const transient = !timedOut && (status === 429 || status >= 500 || !status); // a timeout is not retried (the shopper is waiting)
      if (!transient || !retryIf(e) || i === attempts - 1) break;
      await new Promise((r) => setTimeout(r, baseMs * 2 ** i + Math.random() * 250));
    }
  }
  throw last;
}
