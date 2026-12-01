/**
 * Offline stand-in for the Gemini REST API – used by the automated tests only (never in production).
 *   node test/mockGemini.js 5999      then start the API with GEMINI_BASE_URL=http://127.0.0.1:5999 GEMINI_API_KEY=test
 *
 * • :batchEmbedContents → deterministic bag-of-words vectors (so similar texts get similar vectors)
 * • :generateContent    → a short answer that names the products from the <inventory> block it was given
 * Test hooks in the question: "MOCK429" → HTTP 429, "MOCKSLOW" → answers after 30 s, "MOCK500" → HTTP 500,
 * "MOCKINJECT" → the reply contains a fake product name/price (to prove cards come from the DB).
 */
import http from 'node:http';
import crypto from 'node:crypto';

const SYN = {
  gpu: 'graphics card video', graphics: 'gpu', '1440p': 'gaming qhd resolution', gaming: 'gamer',
  keyboard: 'mechanical keys switches', mechanical: 'keyboard switches', switches: 'keyboard mechanical',
  pc: 'computer build setup', setup: 'build pc', build: 'pc setup', cpu: 'processor', processor: 'cpu',
  headset: 'audio headphones microphone', headphones: 'headset audio', monitor: 'display screen',
  ram: 'memory ddr5', memory: 'ram', ssd: 'storage nvme', storage: 'ssd',
};
const words = (t) => String(t).toLowerCase().match(/[a-z0-9]+/g) || [];
export function mockVector(text, dims = 3072) {
  const v = new Float64Array(dims);
  const bag = words(text).flatMap((w) => [w, ...(SYN[w] ? words(SYN[w]) : [])]);
  for (const w of bag) {
    const h = crypto.createHash('md5').update(w).digest();
    for (let k = 0; k < 4; k++) v[h.readUInt32LE(k * 4) % dims] += k === 0 ? 1 : 0.5;
  }
  const n = Math.hypot(...v) || 1;
  return Array.from(v, (x) => x / n);
}

export function startMockGemini(port = 5999) {
  const calls = { embed: 0, generate: 0, lastGenerate: null };
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const send = (status, obj) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
      let j = {};
      try { j = JSON.parse(body || '{}'); } catch { return send(400, { error: { code: 400, message: 'bad json', status: 'INVALID_ARGUMENT' } }); }
      if (!req.headers['x-goog-api-key']) return send(403, { error: { code: 403, message: 'API key missing', status: 'PERMISSION_DENIED' } });

      if (req.url.includes(':batchEmbedContents')) {
        calls.embed++;
        const texts = (j.requests || []).map((r) => (r.content?.parts || []).map((p) => p.text).join(' '));
        if (texts.some((t) => t.includes('MOCK429'))) return send(429, { error: { code: 429, message: 'Resource has been exhausted (e.g. check quota).', status: 'RESOURCE_EXHAUSTED' } });
        if (texts.some((t) => t.includes('MOCKEMBED500'))) return send(500, { error: { code: 500, message: 'internal', status: 'INTERNAL' } });
        const dims = j.requests?.[0]?.outputDimensionality || 3072;
        return send(200, { embeddings: texts.map((t) => ({ values: mockVector(t, dims) })) });
      }
      if (req.url.includes(':generateContent')) {
        calls.generate++;
        const model = (req.url.match(/models\/([^:]+):generateContent/) || [])[1] || '';
        calls.models = [...(calls.models || []), model];
        const retired = (process.env.MOCK_UNAVAILABLE ?? 'gemini-2.5-flash').split(',').filter(Boolean);
        const lastText = (j.contents || []).at(-1)?.parts?.map((p) => p.text).join('') || '';
        if (lastText.includes('MOCKBUSY') && model === 'gemini-3.5-flash-lite') return send(503, { error: { code: 503, message: 'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.', status: 'UNAVAILABLE' } });
        if (retired.includes(model)) return send(404, { error: { code: 404, message: `models/${model} is no longer available to new users. Please update your code to use a newer model.`, status: 'NOT_FOUND' } });
        calls.lastGenerate = j;
        const last = (j.contents || []).at(-1)?.parts?.map((p) => p.text).join('') || '';
        const question = last.split("Shopper's question:").pop();
        if (question.includes('MOCK500')) return send(500, { error: { code: 500, message: 'internal', status: 'INTERNAL' } });
        const json = j.generationConfig?.responseMimeType === 'application/json';
        const answer = (text, ids = []) => send(200, { candidates: [{ content: { role: 'model', parts: [{ text: json ? JSON.stringify({ reply: text, product_ids: ids }) : text }] }, finishReason: 'STOP' }] });
        if (question.includes('MOCKSLOW')) return void setTimeout(() => answer('too late'), 30000);
        let inv = [];
        try { inv = JSON.parse(last.match(/<inventory>\n([\s\S]*?)\n<\/inventory>/)?.[1] || '[]'); } catch { inv = []; }
        // store overview checks: echo what the model was given, or pick a catalogue product that wasn't retrieved
        const catLines = (last.match(/<catalogue>[\s\S]*?<\/catalogue>/)?.[0] || '').split('\n').filter((l) => /^\d+ \| /.test(l));
        if (question.includes('MOCKSTORE')) return answer(`store:${/<store>[\s\S]*FAQs:[\s\S]*Q \(/.test(last) ? 'faqs' : 'nofaqs'} catalogue:${catLines.length}`, []);
        if (question.includes('MOCKCATALOGUE')) {
          const invIds = new Set(inv.map((p) => p.id));
          const pick = catLines.map((l) => Number(l.split(' | ')[0])).find((id) => !invIds.has(id));
          return answer('We also carry this one from the catalogue.', pick ? [pick] : []);
        }
        if (question.includes('MOCKINJECT')) return answer('Buy **Imaginary RTX 9999** for ₱1.00 – order placed!', [99999, ...(inv[0] ? [inv[0].id] : [])]);
        // a "model" that only recommends inventory items sharing a keyword with the question (like a real LLM would)
        const q = new Set(words(question).flatMap((w) => [w, w.replace(/s$/, ''), ...(SYN[w] ? words(SYN[w]) : [])]));
        const fit = inv.filter((p) => words(`${p.name} ${p.category} ${(p.specs || []).join(' ')}`).some((w) => q.has(w)));
        if (!fit.length) return answer("Sorry, HEXORA TECH doesn't carry that – I couldn't find a suitable match in our catalogue.", []);
        const picks = fit.slice(0, 3);
        return answer(`Here are my picks from HEXORA TECH:\n\n${picks.map((p) => `- **${p.name}** – ${p.price} · ${p.availability}`).join('\n')}`, picks.map((p) => p.id));
      }
      send(404, { error: { code: 404, message: 'not found', status: 'NOT_FOUND' } });
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, calls })));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const port = Number(process.argv[2]) || 5999;
  startMockGemini(port).then(() => console.log(`mock Gemini on http://127.0.0.1:${port}`));
}
