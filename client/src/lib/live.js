/**
 * Real-time data sync between tabs, browsers and devices.
 *
 * One WebSocket per tab (ws://<host>/api/live, server/services/liveSocket.js). The tab tells the server which session
 * it uses (its own per-tab login) and the server pushes `{ type: 'change', topics: ['orders', …] }` whenever data that
 * this account may see changes – e.g. a customer places an order → every admin tab gets "orders". Pages subscribe with
 * `useLive(topics, reload)` (or `useLoad(..., { live: [...] })`) and quietly re-load their data.
 *
 * Topics are collection names: orders, payments, refunds, return_requests, products, promotions, claimed_coupons,
 * reviews, faqs, users, customer_addresses, cart_items, live_chat_messages, notifications, stock_movements, restocks,
 * stock_alerts, feedback, admins.
 *
 * After a dropped connection the tab reconnects (1 s → 30 s back-off) and every subscriber re-loads once, so nothing
 * that changed while offline is missed. Hidden tabs wait and re-load when they become visible again.
 */
import { useEffect, useRef } from 'react';
import { getSid, onSidChange, TAB_INSTANCE } from './tabSession';

const subscribers = new Set();
let ws = null;
let retry = 0;
let timer = null;
let started = false;

const liveUrl = () => `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/live`;

function emit(topics) {
  subscribers.forEach((fn) => {
    try {
      fn(topics);
    } catch {
      /* a broken subscriber must not stop the others */
    }
  });
}

function auth() {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'auth', sid: getSid(), tab: TAB_INSTANCE }));
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry));
  retry += 1;
}

function connect() {
  if (typeof WebSocket === 'undefined') return;
  clearTimeout(timer);
  const reconnecting = retry > 0;
  try {
    ws = new WebSocket(liveUrl());
  } catch {
    schedule();
    return;
  }
  ws.onopen = () => {
    retry = 0;
    auth();
    if (reconnecting) emit(null); // may have missed changes while disconnected → everyone re-loads once
  };
  ws.onmessage = (e) => {
    let msg;
    try {
      msg = JSON.parse(e.data);
    } catch {
      return;
    }
    if (msg?.type === 'change' && Array.isArray(msg.topics)) emit(new Set(msg.topics));
  };
  ws.onclose = () => {
    ws = null;
    schedule();
  };
  ws.onerror = () => {
    /* onclose follows and schedules the reconnect */
  };
}

function start() {
  if (started || typeof window === 'undefined') return;
  started = true;
  connect();
  onSidChange(auth); // login / logout / account switch in this tab → the server re-checks who this tab is
  const wake = () => {
    if (!ws && document.visibilityState === 'visible') {
      retry = Math.max(retry, 1); // counts as a reconnect → subscribers re-sync
      connect();
    }
  };
  window.addEventListener('online', wake);
  document.addEventListener('visibilitychange', wake);
}

/** Low-level: fn(topics: Set<string> | null) – null means "anything may have changed". Returns unsubscribe. */
export function subscribeLive(fn) {
  start();
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

/**
 * Calls `onChange()` (debounced) when one of `topics` changes on the server. Hidden tabs defer it until visible.
 * `topics`: string or array; falsy/empty = off.
 */
export function useLive(topics, onChange, { delay = 250 } = {}) {
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  });
  const key = [].concat(topics || []).filter(Boolean).join(',');
  useEffect(() => {
    if (!key) return undefined;
    const want = key.split(',');
    let t = null;
    let dirty = false;
    const fire = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (document.visibilityState === 'hidden') {
          dirty = true;
          return;
        }
        dirty = false;
        cb.current?.();
      }, delay);
    };
    const onVisible = () => dirty && document.visibilityState === 'visible' && fire();
    const off = subscribeLive((changed) => {
      if (!changed || want.some((w) => changed.has(w))) fire();
    });
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      off();
      clearTimeout(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [key, delay]);
}
