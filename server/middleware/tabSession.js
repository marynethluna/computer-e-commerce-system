/**
 * Per-TAB login sessions.
 *
 * A browser shares its cookies between all tabs, so a cookie session would make every tab the same account. Instead,
 * the React app keeps the session id in sessionStorage (one per tab – client/src/lib/tabSession.js) and sends it on
 * every request as a header:
 *
 *   X-Tab-Session: 1                (this request comes from the browser app → per-tab mode)
 *   X-Session-Id:  s%3A<id>.<sig>   (the tab's own signed session id; absent until the tab has a session)
 *
 * In per-tab mode this middleware (which runs right before express-session):
 *   • ignores any session cookie the browser sends and feeds express-session the tab's id instead, and
 *   • turns the session Set-Cookie that express-session / logout would send into an `X-Session-Id` response header
 *     (empty value = the session ended), so the browser never stores a shared session cookie.
 * express-session itself (store, signing, rolling 120-minute lifetime, regenerate on login, destroy on logout) is
 * unchanged – each tab simply has its own session document in the "sessions" collection.
 *
 * Requests WITHOUT X-Tab-Session (curl, Postman, test scripts) keep the classic cookie behaviour.
 */
import crypto from 'node:crypto';

export const SESSION_NAME = process.env.SESSION_NAME || 'luntiang_session';
export const SESSION_SECRET = () => process.env.SESSION_SECRET || 'dev-only-secret-change-me';
const hmac = (id, secret) => crypto.createHmac('sha256', secret).update(id).digest('base64').replace(/=+$/, '');

/** Session id → the value express-session would put in its cookie ("s:<id>.<sig>", URL-encoded). */
export const signSid = (id, secret) => encodeURIComponent(`s:${id}.${hmac(id, secret)}`);

/** Cookie/header value → session id, or null when the signature is wrong. */
export function unsignSid(raw, secret) {
  let val;
  try {
    val = decodeURIComponent(String(raw || ''));
  } catch {
    return null;
  }
  if (!val.startsWith('s:')) return null;
  val = val.slice(2);
  const dot = val.lastIndexOf('.');
  if (dot < 1) return null;
  const id = val.slice(0, dot);
  const a = Buffer.from(`${id}.${hmac(id, secret)}`);
  const b = Buffer.from(val);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? id : null;
}
const SID_RE = /^[A-Za-z0-9%._~+/=:-]{20,300}$/;

export function tabSession(req, res, next) {
  if (req.get('X-Tab-Session') !== '1') return next();
  req.tabSession = true;

  const others = String(req.headers.cookie || '')
    .split(/;\s*/)
    .filter((c) => c && !c.startsWith(`${SESSION_NAME}=`));
  const sid = String(req.get('X-Session-Id') || '').trim();
  if (sid && SID_RE.test(sid)) others.push(`${SESSION_NAME}=${sid}`);
  if (others.length) req.headers.cookie = others.join('; ');
  else delete req.headers.cookie;

  const setHeader = res.setHeader.bind(res);
  res.setHeader = (name, value) => {
    if (String(name).toLowerCase() !== 'set-cookie') return setHeader(name, value);
    const keep = [];
    for (const c of [].concat(value).filter(Boolean)) {
      const str = String(c);
      if (!str.startsWith(`${SESSION_NAME}=`)) {
        keep.push(str);
        continue;
      }
      const val = str.slice(SESSION_NAME.length + 1).split(';')[0];
      const ended = !val || /expires=thu, 01 jan 1970/i.test(str);
      setHeader('X-Session-Id', ended ? '' : val);
    }
    if (keep.length) return setHeader('Set-Cookie', keep);
    res.removeHeader('Set-Cookie');
    return res;
  };
  next();
}
