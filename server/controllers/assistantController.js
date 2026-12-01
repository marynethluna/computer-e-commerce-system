import { asyncHandler } from '../helpers/asyncHandler.js';
import { ai, AiUnavailable } from '../config/ai.js';
import { askAssistant, validateAsk } from '../services/shoppingAssistant.js';

/**
 * POST /api/chat/ask { message, history: [{ role: 'user'|'assistant', content }] } → { reply, products }
 * HEXORA TECH AI Shopping Assistant (RAG over the live catalogue). Public – guests can ask too.
 * Rate-limited in routes/api.js; body capped at 24 KB in app.js.
 */
export const ask = asyncHandler(async (req, res) => {
  const [input, error] = validateAsk(req.body);
  if (error) return res.status(422).json({ success: false, message: error });
  if (!ai.enabled) {
    return res.status(503).json({ success: false, message: 'The AI assistant is offline right now. You can still browse our products or use "Chat with us" to reach our team.' });
  }
  try {
    const { reply, products } = await askAssistant(input);
    res.json({ reply, products });
  } catch (e) {
    if (e instanceof AiUnavailable) {
      // log the technical reason server-side only – shoppers get a friendly message
      console.warn(`⚠️  AI assistant: ${e.message}${e.cause ? ` (${String(e.cause.status || '')} ${String(e.cause.message || '').slice(0, 200)})` : ''}`);
      if (e.retryAfter) res.set('Retry-After', String(e.retryAfter));
      return res.status(e.status || 503).json({ success: false, message: e.message });
    }
    console.error('❌ AI assistant error:', e);
    res.status(500).json({ success: false, message: 'Sorry, something went wrong while answering. Please try again.' });
  }
});
