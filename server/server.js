import 'dotenv/config';
import mongoose from 'mongoose';
// must come before anything that compiles a model: registers the live-sync plugin on every schema
import './services/liveEvents.js';
import MongoStore from 'connect-mongo';
import { connectDB } from './config/db.js';
import { warmStoreKnowledge } from './services/storeKnowledge.js';
import { createApp, SESSION_SECRET } from './app.js';
import { attachLiveSocket } from './services/liveSocket.js';
import { migrateOrders } from './services/orderMigration.js';
import Payment from './models/Payment.js';
import Refund from './models/Refund.js';
import StockMovement from './models/StockMovement.js';
import CartItem from './models/CartItem.js';
import Product from './models/Product.js';
import StockAlert from './models/StockAlert.js';
import { startOrderJobs } from './services/orderJobs.js';
import { removeVariations, describe } from './services/variationCleanup.js';

const PORT = Number(process.env.PORT || 5000);

async function start() {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.startsWith('change-me')) {
    console.warn('⚠️  SESSION_SECRET is not set to a strong value in server/.env');
  }

  await connectDB(); // MongoDB Atlas only
  // Product variations were removed: clean up their old data once (idempotent; must run before the cart index sync)
  await removeVariations()
    .then((out) => out.changed && console.log(`🧹 Variations removed: ${describe(out)}`))
    .catch((e) => console.warn('Variation cleanup skipped:', e.message));
  // Collections + unique indexes used inside transactions must exist before the first checkout
  // (duplicate-payment / duplicate-refund / stock-ledger guards); CartItem keeps one line per customer + product.
  await Promise.all([Payment, Refund, StockMovement, Product].map((m) => m.init().catch((e) => console.warn(`Index check for ${m.modelName}:`, e.message))));
  await StockAlert.syncIndexes().catch((e) => console.warn('Stock alert index sync skipped:', e.message));
  await CartItem.syncIndexes().catch((e) => console.warn('Cart index sync skipped:', e.message));
  await migrateOrders().catch((e) => console.warn('Order migration skipped:', e.message));
  startOrderJobs(); // payment deadlines + auto-complete
  if (process.env.GEMINI_API_KEY) warmStoreKnowledge(); // AI assistant: preload the store overview (never throws)

  // Sessions (and therefore the Project A session cart) are persisted in Atlas → "sessions" collection
  const sessionStore = MongoStore.create({
    client: mongoose.connection.getClient(),
    collectionName: 'sessions',
    ttl: Number(process.env.SESSION_LIFETIME || 120) * 60,
    autoRemove: 'native',
    stringify: false,
  });

  const app = createApp({ sessionStore });
  const server = app.listen(PORT, '0.0.0.0', () => console.log(`🚀 API ready on http://localhost:${PORT}/api`));
  attachLiveSocket(server, { store: sessionStore, secret: SESSION_SECRET() }); // ws://…/api/live – real-time data sync between tabs
}

start().catch((err) => {
  console.error('❌ Failed to start server:', err.message);
  process.exit(1);
});
