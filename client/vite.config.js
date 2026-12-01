import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const API = process.env.VITE_API_PROXY || 'http://localhost:5000';

/**
 * Real HTTP 301s for discontinued / renamed product URLs in `vite dev` and `vite preview` too (in production the
 * Express server does this itself – server/app.js). Asks the API where /product/:slug should go; live products
 * fall through to the SPA.
 */
function productRedirects() {
  const middleware = async (req, res, next) => {
    const m = req.method === 'GET' && /^\/product\/([^/?#]+)\/?(?:[?#].*)?$/.exec(req.url || '');
    if (!m) return next();
    try {
      const r = await fetch(`${API}/api/products/${m[1]}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(4000) });
      const d = r.ok ? await r.json() : null;
      if (d?.redirect?.url) {
        res.statusCode = 301;
        res.setHeader('Location', d.redirect.url);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.end();
      }
    } catch {
      /* API down → let the SPA handle it */
    }
    next();
  };
  return { name: 'product-redirects', configureServer: (s) => void s.middlewares.use(middleware), configurePreviewServer: (s) => void s.middlewares.use(middleware) };
}

/**
 * While the API is starting (it connects to Atlas and runs its start-up checks before it listens) or restarting
 * (`node --watch` after a file change), requests can't reach it. Instead of Vite's stack trace and a bare 500, answer
 * 503 { code: 'API_STARTING' } (the chat retries by itself) and print one short line at most every 10 s.
 */
let lastNote = 0;
function apiProxy() {
  return {
    target: API,
    changeOrigin: true,
    configure(proxy) {
      const emit = proxy.emit.bind(proxy);
      proxy.emit = (event, err, req, res, ...rest) => {
        const code = err?.code || err?.errors?.[0]?.code;
        if (event !== 'error' || !['ECONNREFUSED', 'ECONNRESET'].includes(code) || !res?.writeHead) return emit(event, err, req, res, ...rest);
        if (Date.now() - lastNote > 10_000) {
          lastNote = Date.now();
          console.log(`  ⏳ API not reachable at ${API} (${code}) – it is still starting/restarting, or it stopped: check the [api] lines.`);
        }
        if (!res.headersSent && !res.writableEnded) {
          res.writeHead(503, { 'Content-Type': 'application/json', 'Retry-After': '3' });
          res.end(JSON.stringify({ success: false, code: 'API_STARTING', message: 'The server is starting up – please try again in a few seconds.' }));
        }
        return true;
      };
    },
  };
}

// Same toolchain as Project A (Vite + @tailwindcss/vite, Tailwind CSS v4).
// /api is proxied to Express so the session cookie stays first-party (same as Laravel's web routes).
export default defineConfig({
  plugins: [react(), tailwindcss(), productRedirects()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/api': apiProxy(),
      // product photos, avatars and support attachments uploaded through the API
      '/uploads': apiProxy(),
    },
  },
  preview: { host: '0.0.0.0', port: 4173, allowedHosts: true },
});
