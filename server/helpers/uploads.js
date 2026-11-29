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

/** Best-effort delete of a previously uploaded file (ignores seeded/static images). */
export async function removeUpload(publicPath) {
  if (!publicPath || !String(publicPath).startsWith('/uploads/')) return;
  const file = path.join(UPLOAD_ROOT, publicPath.replace(/^\/uploads\//, ''));
  if (!file.startsWith(UPLOAD_ROOT)) return;
  await fs.unlink(file).catch(() => {});
}
