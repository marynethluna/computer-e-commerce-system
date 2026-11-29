import mongoose from 'mongoose';

/**
 * Connects to MongoDB Atlas. A local MongoDB server is intentionally NOT supported:
 * the URI must be an Atlas "mongodb+srv://" connection string.
 */
export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('<username>') || uri.includes('<password>')) {
    throw new Error(
      'MONGODB_URI is missing or still contains placeholders. Copy your Atlas connection string into server/.env (see README.md → "MongoDB Atlas setup").'
    );
  }
  // ALLOW_LOCAL_MONGO=1 is only for automated tests (in-memory MongoDB); production always uses Atlas.
  if (!uri.startsWith('mongodb+srv://') && process.env.ALLOW_LOCAL_MONGO !== '1') {
    throw new Error('MONGODB_URI must be a MongoDB Atlas "mongodb+srv://" connection string (local MongoDB is not used by this project).');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const { host, name } = mongoose.connection;
  console.log(`✅ MongoDB Atlas connected → ${host} / db "${name}"`);
  return mongoose.connection;
}
