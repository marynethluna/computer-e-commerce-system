import { useId, useState } from 'react';
import { compressImage } from '../lib/validators';
import { PlusIcon, CloseIcon } from './Icons';

/** Multi-photo input (reviews, returns): previews, remove, max count. Value = array of data URLs. */
export default function PhotoPicker({ value = [], onChange, max = 3, label = 'Add photo', invalid = false }) {
  const id = useId();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const add = async (files) => {
    setErr('');
    const room = max - value.length;
    const list = [...files].slice(0, room);
    if (files.length > room) setErr(`You can add up to ${max} photos.`);
    setBusy(true);
    try {
      const out = [];
      for (const f of list) out.push(await compressImage(f));
      onChange([...value, ...out]);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {value.map((src, i) => (
          <span key={i} className="relative h-20 w-20 overflow-hidden rounded-lg border border-line bg-media">
            <img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-midnight/75 text-white hover:bg-midnight" aria-label={`Remove photo ${i + 1}`}>
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        {value.length < max && (
          <label htmlFor={id} className={`flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-[11px] font-medium transition-colors hover:border-accent hover:text-accent-ink ${invalid ? 'border-danger text-danger' : 'border-line text-muted'}`}>
            {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent" /> : <PlusIcon className="h-5 w-5" />}
            {busy ? 'Adding…' : label}
            <input id={id} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={busy} onChange={(e) => { add(e.target.files || []); e.target.value = ''; }} />
          </label>
        )}
      </div>
      <p className={`mt-1.5 text-xs ${err ? 'text-danger' : 'text-muted'}`}>{err || `${value.length}/${max} photos · JPG, PNG or WebP`}</p>
    </div>
  );
}
