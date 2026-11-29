/**
 * FAQ seeder – loads the store's FAQs from ./data/faqs.json into MongoDB.
 *
 *   npm run seed            → also runs this in "add missing" mode (keeps any FAQ you edited in Admin → FAQs)
 *   npm run seed:faqs       → REPLACES every FAQ with the list in data/faqs.json (fresh start)
 *
 * Edit data/faqs.json to change the default questions, or manage them live in the admin panel.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Faq from '../models/Faq.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function loadFaqs() {
  const list = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'faqs.json'), 'utf8'));
  return list.map((f, i) => ({ category: f.category || 'General', question: f.question.trim(), answer: f.answer.trim(), sort_order: i }));
}

/**
 * @param {{ reset?: boolean }} opts  reset=true wipes the collection first.
 * @returns {Promise<{ added: number, total: number, reset: boolean }>}
 */
export async function seedFaqs({ reset = false } = {}) {
  const faqs = loadFaqs();
  if (reset) {
    await Faq.deleteMany({});
    await Faq.insertMany(faqs);
    return { added: faqs.length, total: faqs.length, reset };
  }
  // Add only questions that don't exist yet (matched by question text), never overwrite admin edits.
  const res = await Faq.bulkWrite(faqs.map((f) => ({ updateOne: { filter: { question: f.question }, update: { $setOnInsert: f }, upsert: true } })));
  return { added: res.upsertedCount || 0, total: await Faq.countDocuments(), reset };
}

// Run directly: node seeders/faqSeeder.js  (npm run seed:faqs)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { default: mongoose } = await import('mongoose');
  await import('dotenv/config');
  const { connectDB } = await import('../config/db.js');
  try {
    await connectDB();
    const r = await seedFaqs({ reset: !process.argv.includes('--keep') });
    console.log(`❓ FAQs seeded: ${r.total} questions${r.reset ? ' (replaced the previous list)' : `, ${r.added} new`}`);
  } catch (err) {
    console.error('❌ FAQ seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
