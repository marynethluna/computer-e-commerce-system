import { useRef, useState } from 'react';
import { compressImage } from '../lib/validators';

/**
 * Live-chat file attachments (shared by the customer chat panel and Admin → Live chat).
 * Photos (JPG/PNG/WebP are downscaled in the browser; GIF is sent as-is) and documents (PDF, TXT).
 * Max 3 files per message, 5 MB each, 10 MB total – the server re-checks type, size and file signature.
 */
export const CHAT_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain,.pdf,.txt';
const MAX_FILES = 3;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL = 10 * 1024 * 1024;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/plain'];

export const fileSize = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const isImage = (t) => String(t).startsWith('image/');
const b64Bytes = (dataUrl) => Math.floor((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    r.readAsDataURL(file);
  });

/** Picker state: { files, add(FileList), remove(i), clear(), error, busy, inputRef } */
export function useChatFiles() {
  const [files, setFiles] = useState([]); // [{ name, type, size, data, preview }]
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const add = async (list) => {
    const picked = Array.from(list || []);
    if (!picked.length) return;
    setError('');
    if (files.length + picked.length > MAX_FILES) {
      setError(`You can attach up to ${MAX_FILES} files per message.`);
      return;
    }
    setBusy(true);
    const next = [];
    try {
      for (const f of picked) {
        const type = f.type || (/\.txt$/i.test(f.name) ? 'text/plain' : /\.pdf$/i.test(f.name) ? 'application/pdf' : '');
        if (!OK_TYPES.includes(type)) throw new Error(`${f.name}: only photos (JPG, PNG, WebP, GIF) and PDF or TXT files can be attached.`);
        let data;
        if (['image/jpeg', 'image/png', 'image/webp'].includes(type)) data = await compressImage(f, 1600, 0.85);
        else {
          if (f.size > MAX_BYTES) throw new Error(`${f.name} is ${fileSize(f.size)} – the limit is 5 MB per file.`);
          data = await readAsDataUrl(f);
          if (type === 'text/plain' && !data.startsWith('data:text/plain')) data = data.replace(/^data:[^;]*;/, 'data:text/plain;');
        }
        const size = b64Bytes(data);
        if (size > MAX_BYTES) throw new Error(`${f.name} is too large (max 5 MB).`);
        const name = isImage(type) && type !== 'image/gif' ? f.name.replace(/\.(png|webp|jpe?g)$/i, '.jpg') : f.name;
        next.push({ name, type: data.slice(5, data.indexOf(';')), size, data, preview: isImage(type) ? data : '' });
      }
      const total = [...files, ...next].reduce((s, x) => s + x.size, 0);
      if (total > MAX_TOTAL) throw new Error('Attachments can be up to 10 MB in total per message.');
      setFiles((prev) => [...prev, ...next]);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };
  return {
    files,
    error,
    busy,
    inputRef,
    add,
    setError,
    remove: (i) => setFiles((prev) => prev.filter((_, j) => j !== i)),
    clear: () => { setFiles([]); setError(''); },
    payload: () => files.map(({ name, data }) => ({ name, data })),
  };
}

export const PaperclipIcon = (p) => (
  <svg fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden {...p}><path d="m20.5 11.5-8.3 8.3a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9" /></svg>
);
const DocIcon = (p) => (
  <svg fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden {...p}><path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5l-5-5Z" /><path d="M14 3.5v5h5M8.5 13h7M8.5 16.5h5" /></svg>
);

/** Paperclip button + hidden file input */
export function AttachButton({ picker, disabled, className = '' }) {
  return (
    <>
      <input ref={picker.inputRef} type="file" accept={CHAT_ACCEPT} multiple className="sr-only" onChange={(e) => picker.add(e.target.files)} tabIndex={-1} aria-label="Choose files to attach" />
      <button type="button" onClick={() => picker.inputRef.current?.click()} disabled={disabled || picker.busy || picker.files.length >= MAX_FILES} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-line text-muted transition-colors hover:bg-raised hover:text-fg disabled:opacity-50 ${className}`} aria-label="Attach a photo or file" title="Attach photos, PDF or TXT (max 3 files, 5 MB each)">
        {picker.busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <PaperclipIcon className="h-5 w-5" />}
      </button>
    </>
  );
}

/** Chips for the files waiting to be sent */
export function PendingFiles({ picker }) {
  if (!picker.files.length && !picker.error) return null;
  return (
    <div className="space-y-1.5">
      {picker.files.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Files to send">
          {picker.files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex max-w-[220px] items-center gap-2 rounded-lg border border-line bg-surface py-1 pl-1 pr-2 text-xs">
              {f.preview ? <img src={f.preview} alt="" className="h-8 w-8 rounded object-cover" /> : <span className="flex h-8 w-8 items-center justify-center rounded bg-raised text-muted"><DocIcon className="h-4 w-4" /></span>}
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{f.name}</span><span className="text-faint">{fileSize(f.size)}</span></span>
              <button type="button" onClick={() => picker.remove(i)} className="rounded p-0.5 text-faint hover:bg-raised hover:text-danger" aria-label={`Remove ${f.name}`}>✕</button>
            </li>
          ))}
        </ul>
      )}
      {picker.error && <p className="text-xs text-danger" role="alert">{picker.error}</p>}
    </div>
  );
}

/** Attachments inside a chat bubble: image thumbnails open full size, documents download/open in a new tab */
export function MessageFiles({ files, mine }) {
  if (!files?.length) return null;
  return (
    <div className="mt-1.5 space-y-1.5">
      {files.map((a) =>
        isImage(a.type) ? (
          <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg" title={`Open ${a.name}`}>
            <img src={a.url} alt={a.name} loading="lazy" className="max-h-56 w-full max-w-[240px] rounded-lg bg-raised object-cover" />
          </a>
        ) : (
          <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" download={a.name} className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs ${mine ? 'bg-white/15 hover:bg-white/25' : 'border border-line bg-subtle hover:bg-raised'}`}>
            <DocIcon className="h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.name}</span><span className="opacity-75">{a.type === 'application/pdf' ? 'PDF' : 'Text'} · {fileSize(a.size || 0)}</span></span>
          </a>
        )
      )}
    </div>
  );
}
