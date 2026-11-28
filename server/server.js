import 'dotenv/config';
import mongoose from 'mongoose';
import MongoStore from 'connect-mongo';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 5000);

async function start() {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.startsWith('change-me')) {
    console.warn('⚠️  SESSION_SECRET is not set to a strong value in server/.env');
  }

  await connectDB(); // MongoDB Atlas only

  // Sessions (and therefore the Project A session cart) are persisted in Atlas → "sessions" collection
  const sessionStore = MongoStore.create({
    client: mongoose.connection.getClient(),
    collectionName: 'sessions',
    ttl: Number(process.env.SESSION_LIFETIME || 120) * 60,
    autoRemove: 'native',
    stringify: false,
  });

  const app = createApp({ sessionStore });
  app.listen(PORT, '0.0.0.0', () => console.log(`🚀 API ready on http://localhost:${PORT}/api`));
}

start().catch((err) => {
  console.error('❌ Failed to start server:', err.message);
  process.exit(1);
});
