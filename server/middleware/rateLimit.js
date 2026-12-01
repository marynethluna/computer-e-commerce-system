/**
 * Tiny in-memory sliding-window rate limiter (no extra dependency). Counts per visitor key – the browser session
 * AND the client IP (trust proxy is set in app.js) – so clearing cookies doesn't reset the limit.
 * Fine for a single Node process; behind several instances use a shared store (e.g. Redis) instead.
 *
 *   rateLimit({ name: 'ai', windows: [[60_000, 8], [3_600_000, 60]], message })
 */
export function rateLimit({ name, windows, message = 'Too many requests – please slow down and try again shortly.' }) {
  const hits = new Map(); // key → timestamps
  const resolve = () => (typeof windows === 'function' ? windows() : windows);
  const longestOf = (w) => Math.max(...w.map(([ms]) => ms));
  const sweep = setInterval(() => {
    const now = Date.now();
    const longest = longestOf(resolve());
    for (const [k, ts] of hits) if (!ts.length || now - ts[ts.length - 1] > longest) hits.delete(k);
  }, 60_000);
  sweep.unref?.();

  return function rateLimiter(req, res, next) {
    const resolved = resolve();
    const longest = longestOf(resolved);
    const now = Date.now();
    const keys = [`ip:${req.ip}`];
    if (req.sessionID) keys.push(`sid:${req.sessionID}`);
    for (const key of keys) {
      const ts = (hits.get(`${name}|${key}`) || []).filter((t) => now - t < longest);
      hits.set(`${name}|${key}`, ts);
      for (const [ms, max] of resolved) {
        const inWindow = ts.filter((t) => now - t < ms);
        if (inWindow.length >= max) {
          const retry = Math.max(1, Math.ceil((inWindow[0] + ms - now) / 1000));
          res.set('Retry-After', String(retry));
          return res.status(429).json({ success: false, message, retry_after: retry });
        }
      }
    }
    for (const key of keys) hits.get(`${name}|${key}`).push(now);
    next();
  };
}
