/**
 * Removes the old product-variations data from your MongoDB database (see services/variationCleanup.js).
 *
 *   npm run remove-variations            → apply
 *   npm run remove-variations -- --dry   → only report what would change
 *
 * The API also runs this automatically when it starts, so this script is only needed if you want to clean the
 * database without starting the server (or to preview the changes first).
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { removeVariations, describe } from '../services/variationCleanup.js';

const dryRun = process.argv.includes('--dry') || process.argv.includes('--dry-run');
try {
  await connectDB();
  const out = await removeVariations({ dryRun, log: console.log });
  if (!out.changed) console.log('✅ No variation data found – nothing to do.');
  else console.log(`${dryRun ? '🔎 Would update' : '🧹 Variations removed:'} ${describe(out)}`);
} catch (e) {
  console.error('❌ Failed:', e.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
