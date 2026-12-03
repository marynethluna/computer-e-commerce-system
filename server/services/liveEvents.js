/**
 * Live data sync – the change-event bus.
 *
 * A global Mongoose plugin reports every write (save / insertMany / update… / delete… / findOneAnd…) on the store's
 * collections as a small CHANGE EVENT: { topic, scope, userId }. services/liveSocket.js pushes those events to the
 * open browser tabs, which simply re-load what they show with their OWN session (so an event never carries any data,
 * only "the orders changed" – a tab can never see something its account isn't allowed to read).
 *
 *   scope 'all'   – public catalog data (products, promotions, reviews, FAQs) → every tab
 *   scope 'user'  – a customer's own data (orders, returns, refunds, payments, cart, addresses, coupons, chat,
 *                   own notifications, account) → admin tabs + the tabs signed in as that customer
 *                   (when the owner isn't known, e.g. a background updateMany, every customer/guest tab gets it)
 *   scope 'admin' – back-office data (stock ledger, restocks, alerts, feedback, admin bell) → admin tabs only
 *
 * IMPORTANT: this module must be imported BEFORE any model is compiled (first import in server.js), because
 * Mongoose applies global plugins when `mongoose.model()` is called.
 * Single API process: events are in-memory. Running several API instances would need a shared channel
 * (e.g. MongoDB change streams or Redis pub/sub) feeding `publish()`.
 */
import { EventEmitter } from 'node:events';
import { AsyncLocalStorage } from 'node:async_hooks';
import mongoose from 'mongoose';

const bus = new EventEmitter();
bus.setMaxListeners(0);

/**
 * Which browser tab caused the write (X-Tab-Id of the HTTP request, kept through the async call chain). That tab
 * already updates its own screen after its action, so it is not sent the same change back.
 */
const origin = new AsyncLocalStorage();
export function liveOrigin(req, _res, next) {
  const tab = String(req.get('X-Tab-Id') || '').slice(0, 64);
  if (!tab) return next();
  return origin.run({ tab }, next);
}

const ROUTES = {
  products: 'all',
  promotions: 'all',
  reviews: 'all',
  faqs: 'all',
  orders: 'user',
  return_requests: 'user',
  refunds: 'user',
  payments: 'user',
  cart_items: 'user',
  customer_addresses: 'user',
  claimed_coupons: 'user',
  live_chat_messages: 'user',
  users: 'user',
  notifications: 'user', // admin-bell rows are re-routed to 'admin' below
  stock_movements: 'admin',
  restocks: 'admin',
  stock_alerts: 'admin',
  feedback: 'admin',
  admins: 'admin',
};
// never broadcast: delivery log, password-reset codes (and anything not listed above)

const idOf = (v) => {
  if (!v) return null;
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (v instanceof mongoose.Types.ObjectId) return String(v);
  if (v._id) return idOf(v._id);
  return null; // operators like { $in: [...] } → owner unknown
};

/**
 * Writes inside a MongoDB transaction are announced only when the transaction's session ends (after commit/abort) –
 * otherwise a tab could re-load before the commit and miss the change.
 */
const deferred = new WeakMap(); // ClientSession → [events]
function emitLater(session, evt) {
  if (!session?.inTransaction?.()) return bus.emit('change', evt);
  let list = deferred.get(session);
  if (!list) {
    list = [];
    deferred.set(session, list);
    const flush = () => {
      clearTimeout(guard);
      const all = deferred.get(session) || [];
      deferred.delete(session);
      all.forEach((e) => bus.emit('change', e));
    };
    const guard = setTimeout(flush, 15_000); // never hold events forever (session not ended by the caller)
    guard.unref?.();
    session.once('ended', flush);
  }
  list.push(evt);
}

/** Publish one change. Exported so code that writes through the raw driver can announce changes too. */
export function publish(topic, { scope = ROUTES[topic] || 'admin', userId = null, session = null } = {}) {
  if (!topic) return;
  emitLater(session, { topic, scope, userId: userId ? String(userId) : null, from: origin.getStore()?.tab || null, at: Date.now() });
}

export function onChange(fn) {
  bus.on('change', fn);
  return () => bus.off('change', fn);
}

function fromDoc(collection, doc, session = null) {
  const scope = ROUTES[collection];
  if (!scope) return;
  if (collection === 'notifications' && doc?.audience !== 'customer') return publish(collection, { scope: 'admin', session });
  const userId = collection === 'users' ? idOf(doc?._id) : idOf(doc?.user_id);
  publish(collection, { scope, userId, session });
}
const docSession = (doc) => (typeof doc?.$session === 'function' ? doc.$session() : null);
const collectionOf = (doc) => (doc?.$isSubdocument ? null : doc?.constructor?.collection?.collectionName); // sub-documents: their parent reports

function fromQuery(query, doc) {
  const collection = query.model?.collection?.collectionName;
  if (!ROUTES[collection]) return;
  const session = query.getOptions?.().session || null;
  if (doc) return fromDoc(collection, doc, session);
  const filter = query.getFilter?.() || {};
  if (collection === 'notifications' && filter.audience === 'admin') return publish(collection, { scope: 'admin', session });
  publish(collection, { scope: ROUTES[collection], userId: idOf(collection === 'users' ? filter._id : filter.user_id), session });
}

const changed = (res) => !res || Boolean(res.modifiedCount || res.deletedCount || res.upsertedCount || res.nModified || res.n);

export function livePlugin(schema) {
  schema.pre('save', function markLive() {
    this.$locals.$liveChanged = this.isNew || this.isModified();
  });
  schema.post('save', function afterSave(doc) {
    const collection = collectionOf(doc);
    if (collection && doc.$locals?.$liveChanged) fromDoc(collection, doc, docSession(doc));
  });
  schema.post('insertMany', function afterInsertMany(docs) {
    const collection = this.collection?.collectionName;
    const list = [].concat(docs || []);
    if (!list.length) return;
    const owners = new Set(list.map((d) => (collection === 'users' ? idOf(d?._id) : idOf(d?.user_id))));
    owners.forEach((userId) => fromDoc(collection, collection === 'users' ? { _id: userId } : { user_id: userId, audience: list[0]?.audience }));
  });
  schema.post(['findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace'], function afterFindOneAnd(doc) {
    if (doc) fromQuery(this, doc);
  });
  schema.post(['updateOne', 'updateMany', 'replaceOne', 'deleteOne', 'deleteMany'], { query: true, document: false }, function afterQuery(res) {
    if (changed(res)) fromQuery(this, null);
  });
  schema.post(['deleteOne', 'updateOne'], { document: true, query: false }, function afterDocOp() {
    const collection = collectionOf(this);
    if (collection) fromDoc(collection, this, docSession(this));
  });
  schema.post('bulkWrite', function afterBulk(res) {
    const collection = this.collection?.collectionName;
    if (ROUTES[collection] && changed(res)) publish(collection);
  });
}

mongoose.plugin(livePlugin);
