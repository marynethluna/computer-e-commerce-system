/**
 * Per-TAB login session id.
 *
 * Every browser tab has its own login: the server's session id is kept in sessionStorage (separate for each tab,
 * kept across reloads of that tab) and sent with every API call as `X-Session-Id` (see lib/api.js and
 * server/middleware/tabSession.js). Logging in, logging out or switching account in one tab never touches another tab.
 *
 * "Duplicate tab" copies sessionStorage, which would make two tabs share one login. So when a tab starts with a
 * session id, it first asks the other open tabs (BroadcastChannel) whether one of them already uses the same tab id;
 * if so this tab is a duplicate and gets its OWN copy of the session (POST /api/session/fork) – same account to begin
 * with, fully independent afterwards.
 */
const SID_KEY = 'hx_sid';
const TAB_KEY = 'hx_tab_id';
const EVENT = 'hx:tab-session';
let memory = { [SID_KEY]: '', [TAB_KEY]: '' }; // fallback when sessionStorage is blocked

const read = (k) => {
  try {
    return sessionStorage.getItem(k) || '';
  } catch {
    return memory[k] || '';
  }
};
const write = (k, v) => {
  try {
    if (v) sessionStorage.setItem(k, v);
    else sessionStorage.removeItem(k);
  } catch {
    memory = { ...memory, [k]: v || '' };
  }
};
const newTabId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export const getSid = () => read(SID_KEY);

/** Store the tab's session id ('' = signed out / no session). Fires `hx:tab-session` when it changes. */
export function setSid(sid) {
  const before = getSid();
  write(SID_KEY, sid || '');
  if (before !== getSid()) window.dispatchEvent(new CustomEvent(EVENT, { detail: { sid: getSid(), before } }));
}

/** Subscribe to session-id changes in THIS tab (login, logout, account switch, session expiry). */
export function onSidChange(fn) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

/* ---------- duplicate-tab detection ---------- */
const instance = newTabId(); // this page load
/** Id of this page load – sent as X-Tab-Id so live updates are not echoed back to the tab that made the change. */
export const TAB_INSTANCE = instance;
let tabId = read(TAB_KEY);
let channel = null;
try {
  channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hx-tabs') : null;
} catch {
  channel = null;
}
channel?.addEventListener('message', (e) => {
  if (e.data?.type === 'who-has' && e.data.id === tabId && e.data.from !== instance) channel.postMessage({ type: 'mine', id: tabId, to: e.data.from });
});

/**
 * Resolves once the tab knows whether its stored session id is really its own.
 * `fork(sid)` is supplied by api.js (it must call the API without waiting for this promise).
 */
export function initTabSession(fork) {
  if (!tabId || !getSid() || !channel) {
    if (!tabId) {
      tabId = newTabId();
      write(TAB_KEY, tabId);
    }
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let duplicate = false;
    const onMsg = (e) => {
      if (e.data?.type === 'mine' && e.data.id === tabId && e.data.to === instance) duplicate = true;
    };
    channel.addEventListener('message', onMsg);
    channel.postMessage({ type: 'who-has', id: tabId, from: instance });
    setTimeout(async () => {
      channel.removeEventListener('message', onMsg);
      if (duplicate) {
        tabId = newTabId();
        write(TAB_KEY, tabId);
        try {
          const sid = await fork();
          write(SID_KEY, sid || '');
        } catch {
          write(SID_KEY, ''); // could not copy the login → start signed out rather than share the other tab's login
        }
      }
      resolve();
    }, 120);
  });
}
