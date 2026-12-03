/**
 * Live data sync – WebSocket push channel  (ws://<host>/api/live).
 *
 * Every browser tab keeps ONE WebSocket open. Right after connecting (and again whenever the tab logs in, logs out or
 * switches account) the tab sends   { "type": "auth", "sid": "<its own tab session id>" }.
 * The server looks that session up in the session store to learn who the tab is (admin / customer / guest) and then
 * pushes   { "type": "change", "topics": ["orders", "products", …] }   whenever matching data changes
 * (see services/liveEvents.js for the topics and who receives them). Events carry no data – the tab re-loads what it
 * shows through the normal REST API with its own session, so permissions are always enforced by the API.
 *
 * WebSockets are used instead of Server-Sent Events because browsers allow only ~6 HTTP/1.1 connections per host:
 * several tabs each holding an SSE stream would block normal requests.
 */
import { WebSocketServer } from 'ws';
import { onChange } from './liveEvents.js';
import { unsignSid } from '../middleware/tabSession.js';

const PATH = '/api/live';
const FLUSH_MS = 150; // batch bursts (one checkout writes order + payment + stock + cart + notifications)
const PING_MS = 30_000;

const getSession = (store, id) =>
  new Promise((resolve) => {
    if (!id) return resolve(null);
    store.get(id, (err, sess) => resolve(err ? null : sess || null));
  });

/** Who should receive an event: admins get everything, customers public + their own data, guests public data. */
export function wants(who, evt) {
  if (who.role === 'admin') return true;
  if (evt.scope === 'all') return true;
  if (evt.scope !== 'user') return false;
  if (!evt.userId) return true; // owner unknown → the tab re-checks its own data
  return who.role === 'customer' && who.userId === evt.userId;
}

export function attachLiveSocket(server, { store, secret }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    if (!req.url || req.url.split('?')[0] !== PATH) return; // not ours (leave other upgrade handlers alone)
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws) => {
    ws.who = { role: 'guest', userId: null };
    ws.isAlive = true;
    ws.pending = new Set();
    ws.timer = null;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    ws.on('message', async (buf) => {
      let msg;
      try {
        msg = JSON.parse(String(buf));
      } catch {
        return;
      }
      if (msg?.type === 'ping') return ws.send(JSON.stringify({ type: 'pong' }));
      if (msg?.type !== 'auth') return;
      const sess = await getSession(store, unsignSid(msg.sid, secret));
      ws.tab = String(msg.tab || '').slice(0, 64) || null;
      ws.who = sess?.admin_id ? { role: 'admin', userId: null } : sess?.user_id ? { role: 'customer', userId: String(sess.user_id) } : { role: 'guest', userId: null };
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: 'ready', role: ws.who.role }));
    });
    ws.on('close', () => clearTimeout(ws.timer));
    ws.send(JSON.stringify({ type: 'hello' }));
  });

  const off = onChange((evt) => {
    for (const ws of wss.clients) {
      if (ws.readyState !== ws.OPEN || !wants(ws.who, evt)) continue;
      if (evt.from && evt.from === ws.tab) continue; // the tab that made the change already shows it
      ws.pending.add(evt.topic);
      if (!ws.timer) {
        ws.timer = setTimeout(() => {
          ws.timer = null;
          const topics = [...ws.pending];
          ws.pending.clear();
          if (topics.length && ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: 'change', topics }));
        }, FLUSH_MS);
      }
    }
  });

  // drop connections that stopped answering (sleeping laptop, lost Wi-Fi) – the tab reconnects and re-syncs
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, PING_MS);
  beat.unref();

  wss.on('close', () => {
    clearInterval(beat);
    off();
  });
  return wss;
}
