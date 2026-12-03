import express from 'express';
import session from 'express-session';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import apiRoutes from './routes/api.js';
import adminRoutes from './routes/admin.js';
import { UPLOAD_ROOT } from './helpers/uploads.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { resolveProductPath } from './services/catalogRules.js';
import { tabSession, SESSION_NAME, SESSION_SECRET } from './middleware/tabSession.js';
import { liveOrigin } from './services/liveEvents.js';

export { SESSION_SECRET };

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Builds the Express app. `sessionStore` is injected (MongoStore on Atlas in server.js).
 * Session config mirrors Laravel's config/session.php defaults (cookie session id, 120 min lifetime,
 * http_only, same_site=lax).
 */
export function createApp({ sessionStore } = {}) {
  const app = express();
  const lifetimeMin = Number(process.env.SESSION_LIFETIME || 120);

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.set('query parser', 'extended'); // so ?sel[]=1&sel[]=2 parses like PHP

  // Optional CORS for setups where the React app is NOT served through the Vite proxy.
  const origin = process.env.CLIENT_ORIGIN;
  app.use((req, res, next) => {
    if (origin && req.headers.origin === origin) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Access-Control-Allow-Credentials', 'true');
      res.set('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With, X-Tab-Role, X-Tab-Session, X-Session-Id, X-Tab-Id');
      res.set('Access-Control-Expose-Headers', 'X-Session-Id');
      res.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }
    next();
  });

  app.use('/api/chat/ask', express.json({ limit: '24kb' })); // AI assistant: small text-only body (parsed before the 16 MB parser)
  app.use(express.json({ limit: '16mb' })); // images arrive as data URLs (helpers/uploads.js) – reviews/returns carry up to 4
  app.use(express.urlencoded({ extended: true }));

  // per-tab login sessions: the browser app sends its tab's session id as a header instead of sharing one cookie
  app.use(tabSession);
  app.use(liveOrigin); // remembers which tab made a change (services/liveEvents.js)
  app.use(
    session({
      name: SESSION_NAME,
      secret: SESSION_SECRET(),
      resave: false,
      saveUninitialized: false, // a session is only created once something (e.g. the cart) is stored
      rolling: true,
      store: sessionStore,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: String(process.env.COOKIE_SECURE) === 'true',
        maxAge: lifetimeMin * 60 * 1000,
      },
    })
  );

  // Uploaded images (avatars, product photos, return and chat attachments)
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  app.use('/uploads', express.static(UPLOAD_ROOT, { maxAge: '7d', fallthrough: false }));

  app.use('/api/admin', adminRoutes);
  app.use('/api', apiRoutes);
  app.use('/api', notFound);

  // Product pages: a discontinued product (or an old slug after a rename) answers a real HTTP 301, so browsers,
  // crawlers and shared links land on the replacement / parent category. Live products fall through to the SPA.
  app.get('/product/:slug', async (req, res, next) => {
    try {
      const { redirect } = await resolveProductPath(req.params.slug);
      if (!redirect) return next();
      res.set('Cache-Control', 'public, max-age=86400'); // bounded, so reactivating a product takes effect within a day
      return res.redirect(301, redirect.url);
    } catch (e) {
      return next(e);
    }
  });

  // Production: serve the built React app (client/dist) from the same origin
  const dist = path.resolve(__dirname, '../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
