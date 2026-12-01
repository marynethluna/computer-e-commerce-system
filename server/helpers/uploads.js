/**
 * Image uploads without native dependencies (works on Windows Smart App Control):
 * the browser sends a data URL (data:image/png;base64,…) in JSON, we validate type + size and
 * write it to server/uploads/<folder>/, served at /uploads/<folder>/<file>.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const UPLOAD_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads');
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

export class UploadError extends Error {
  name = 'UploadError';
  status = 422;
}

/** Returns the public path, or '' when no image was sent. Throws UploadError for bad input. */
export async function saveDataUrl(dataUrl, folder) {
  if (!dataUrl) return '';
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl));
  if (!m) throw new UploadError('Please upload a JPG, PNG or WebP image.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_UPLOAD_BYTES) throw new UploadError('Image is too large (max 3 MB).');
  const dir = path.join(UPLOAD_ROOT, folder);
  await fs.mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${TYPES[m[1]]}`;
  await fs.writeFile(path.join(dir, name), buf);
  return `/uploads/${folder}/${name}`;
}

/**
 * Chat attachments: images (JPG / PNG / WebP / GIF) and documents (PDF, TXT), max 5 MB each.
 * The real file signature is checked – a renamed .exe is rejected even if it claims to be a PDF.
 * `file` = { data: 'data:<mime>;base64,…', name } → { url, name, type, size }
 */
export const CHAT_FILE_TYPES = {
  'image/jpeg': { ext: 'jpg', sig: [[0xff, 0xd8, 0xff]] },
  'image/png': { ext: 'png', sig: [[0x89, 0x50, 0x4e, 0x47]] },
  'image/webp': { ext: 'webp', sig: [[0x52, 0x49, 0x46, 0x46]] },
  'image/gif': { ext: 'gif', sig: [[0x47, 0x49, 0x46, 0x38]] },
  'application/pdf': { ext: 'pdf', sig: [[0x25, 0x50, 0x44, 0x46]] },
  'text/plain': { ext: 'txt', sig: null },
};
export const MAX_CHAT_FILE_BYTES = 5 * 1024 * 1024;
export async function saveChatFile(file, folder = 'chat') {
  const m = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(String(file?.data || ''));
  const type = m?.[1]?.toLowerCase();
  const rule = type && CHAT_FILE_TYPES[type];
  if (!rule) throw new UploadError('You can attach photos (JPG, PNG, WebP, GIF) or documents (PDF, TXT).');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) throw new UploadError('The attached file is empty.');
  if (buf.length > MAX_CHAT_FILE_BYTES) throw new UploadError('Each attachment can be up to 5 MB.');
  if (rule.sig && !rule.sig.some((s) => s.every((b, i) => buf[i] === b))) throw new UploadError('That file does not look like a valid ' + rule.ext.toUpperCase() + ' file.');
  if (!rule.sig && buf.subarray(0, 4096).includes(0)) throw new UploadError('That text file contains binary data.');
  const dir = path.join(UPLOAD_ROOT, folder);
  await fs.mkdir(dir, { recursive: true });
  const stored = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${rule.ext}`;
  await fs.writeFile(path.join(dir, stored), buf);
  const name = String(file?.name || `attachment.${rule.ext}`).replace(/[\\/\r\n\t"<>]/g, '_').slice(0, 120) || `attachment.${rule.ext}`;
  return { url: `/uploads/${folder}/${stored}`, name, type, size: buf.length };
}

/** Validates + stores up to `max` chat files (all-or-nothing: on a bad file, the ones already written are removed). */
export async function saveChatFiles(list, max = 3) {
  const files = [].concat(list || []).filter(Boolean);
  if (files.length > max) throw new UploadError(`You can attach up to ${max} files per message.`);
  const out = [];
  try {
    for (const f of files) out.push(await saveChatFile(f));
  } catch (e) {
    await Promise.all(out.map((a) => removeUpload(a.url)));
    throw e;
  }
  return out;
}

/** Best-effort delete of a previously uploaded file (ignores seeded/static images). */
export async function removeUpload(publicPath) {
  if (!publicPath || !String(publicPath).startsWith('/uploads/')) return;
  const file = path.join(UPLOAD_ROOT, publicPath.replace(/^\/uploads\//, ''));
  if (!file.startsWith(UPLOAD_ROOT)) return;
  await fs.unlink(file).catch(() => {});
}
