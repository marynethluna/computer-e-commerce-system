import { useState } from 'react';
import { AccountAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { Spinner, EmptyState } from '../../components/PageHeader';
import { Field, AddressSelect } from '../../components/form/Fields';
import { regionOf } from '../../config/locations';
import { digitsOnly } from '../../lib/validators';
import { TabHeader, ErrorBox } from './AccountLayout';
import { PinIcon, PlusIcon, TrashIcon, CheckIcon } from '../../components/Icons';

const EMPTY = { label: 'Home', address: '', region: '', province: '', city: '', zip: '', is_default: false };
const LABELS = ['Home', 'Office', 'Dorm', 'Other'];

/** Dashboard → Addresses: view, add, edit, delete, set default. */
export default function AddressesTab() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const { data: list, error, reload } = useLoad(() => AccountAPI.addresses(), [], { live: 'customer_addresses' });
  const [editing, setEditing] = useState(null); // null | 'new' | id
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const open = (a) => {
    setEditing(a ? a.id : 'new');
    setForm(a ? { label: a.label || 'Home', address: a.address, region: a.region || regionOf(a.province), province: a.province, city: a.city, zip: a.zip, is_default: a.is_default } : { ...EMPTY, is_default: !list?.length });
    setFormError('');
  };

  const save = async (e) => {
    e.preventDefault();
    if (form.address.trim().length < 5) return setFormError('Enter the house/unit number, street and barangay.');
    if (!form.region || !form.province || !form.city) return setFormError('Select a region, province and city.');
    if (!/^\d{4}$/.test(form.zip)) return setFormError('ZIP code must be 4 digits.');
    setBusy(true);
    try {
      const d = editing === 'new' ? await AccountAPI.addAddress(form) : await AccountAPI.updateAddress(editing, form);
      showToast(d.message, true);
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (a) => {
    if (!(await confirm({ title: 'Delete this address?', message: `${a.address}, ${a.city} will be removed from your address book.`, confirmText: 'Delete', danger: true }))) return;
    try {
      const d = await AccountAPI.deleteAddress(a.id);
      showToast(d.message, true);
      reload();
    } catch (err) {
      showToast(err.message, false);
    }
  };

  const makeDefault = async (a) => {
    try {
      const d = await AccountAPI.setDefaultAddress(a.id);
      showToast(d.message, true);
      reload();
    } catch (err) {
      showToast(err.message, false);
    }
  };

  if (error && !list) return <ErrorBox message={error} onRetry={reload} />;
  if (!list) return <Spinner label="Loading addresses…" />;

  return (
    <>
      <TabHeader
        title="Addresses"
        text="Save your home, office or dorm address for faster checkout."
        action={!editing && <button type="button" onClick={() => open(null)} className="btn btn-primary h-10 px-4 text-sm"><PlusIcon className="h-4 w-4" /> Add address</button>}
      />

      {editing && (
        <form onSubmit={save} noValidate className="card mb-6 p-5 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold">{editing === 'new' ? 'Add a new address' : 'Edit address'}</h2>
          {formError && <p role="alert" className="mb-4 rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">{formError}</p>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Label" htmlFor="ad-label">
              <div className="flex flex-wrap gap-2" id="ad-label" role="radiogroup" aria-label="Address label">
                {LABELS.map((l) => (
                  <button key={l} type="button" role="radio" aria-checked={form.label === l} onClick={() => setForm((f) => ({ ...f, label: l }))} className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${form.label === l ? 'border-primary bg-primary-soft text-primary-ink' : 'border-line text-muted hover:bg-raised'}`}>{l}</button>
                ))}
              </div>
            </Field>
            <div className="hidden sm:block" />
            <Field label="House no., street & barangay" htmlFor="ad-address" className="sm:col-span-2" required>
              <input id="ad-address" className="field" placeholder="Unit 5B, 123 Aguinaldo Hwy., Brgy. Salitran" maxLength={150} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
            </Field>
            <AddressSelect idPrefix="ad" region={form.region} province={form.province} city={form.city} onChange={({ region, province, city }) => setForm((f) => ({ ...f, region, province, city }))} />
            <Field label="ZIP code" htmlFor="ad-zip" required>
              <input id="ad-zip" className="field" inputMode="numeric" maxLength={4} placeholder="4114" value={form.zip} onChange={(e) => setForm((f) => ({ ...f, zip: digitsOnly(e.target.value, 4) }))} />
            </Field>
            <label className="flex items-center gap-2.5 self-end pb-3 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={form.is_default} onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))} />
              Set as default delivery address
            </label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="btn btn-secondary h-10 px-4 text-sm">Cancel</button>
            <button disabled={busy} className="btn btn-primary h-10 px-5 text-sm">{busy ? 'Saving…' : 'Save address'}</button>
          </div>
        </form>
      )}

      {list.length === 0 && !editing ? (
        <EmptyState icon={PinIcon} title="No saved addresses" text="Add an address to speed up checkout." />
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {list.map((a) => (
            <li key={a.id} className={`card flex flex-col p-5 ${a.is_default ? 'border-primary-soft-line ring-1 ring-primary-soft-line' : ''}`}>
              <div className="mb-2 flex items-center gap-2">
                <PinIcon className="h-4 w-4 text-primary" />
                <span className="font-semibold">{a.label || 'Address'}</span>
                {a.is_default && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-on-primary">Default</span>}
              </div>
              <p className="text-sm">{a.address}</p>
              <p className="text-sm text-muted">{a.city}, {a.province} {a.zip}</p>
              <p className="text-xs text-faint">{a.region || regionOf(a.province)}</p>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                <button type="button" onClick={() => open(a)} className="btn btn-secondary h-9 px-3 text-sm">Edit</button>
                {!a.is_default && <button type="button" onClick={() => makeDefault(a)} className="btn btn-secondary h-9 px-3 text-sm"><CheckIcon className="h-4 w-4" /> Set default</button>}
                <button type="button" onClick={() => remove(a)} className="btn btn-danger-outline ml-auto h-9 px-3 text-sm" aria-label={`Delete ${a.label} address`}><TrashIcon className="h-4 w-4" /> Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
