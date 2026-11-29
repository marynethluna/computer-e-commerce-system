import { useEffect, useState } from 'react';
import { AccountAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useSession } from '../../context/SessionContext';
import { Spinner } from '../../components/PageHeader';
import { Field, PasswordInput, PasswordChecklist } from '../../components/form/Fields';
import { emailProblem, mobileProblem, nameProblem, passwordOk, digitsOnly, readImage } from '../../lib/validators';
import { TabHeader, ErrorBox, Avatar } from './AccountLayout';

/** Dashboard → Profile: edit details, profile picture, change password. */
export default function ProfileTab() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const { refresh } = useSession();
  const { data: user, setData, error, reload } = useLoad(() => AccountAPI.profile());
  const [form, setForm] = useState(null);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [pwTouched, setPwTouched] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    if (user) setForm({ first_name: user.first_name, last_name: user.last_name, email: user.email, phone: user.phone || '' });
  }, [user]);

  if (error && !user) return <ErrorBox message={error} onRetry={reload} />;
  if (!user || !form) return <Spinner label="Loading profile…" />;

  const errors = Object.fromEntries(
    Object.entries({
      first_name: nameProblem(form.first_name, 'First name'),
      last_name: nameProblem(form.last_name, 'Last name'),
      email: emailProblem(form.email),
      phone: mobileProblem(form.phone),
    }).filter(([, v]) => v)
  );
  const show = (k) => (touched ? errors[k] : '');
  const dirty = ['first_name', 'last_name', 'email', 'phone'].some((k) => (form[k] || '') !== (user[k] || ''));

  const pwErrors = {
    current_password: pw.current_password ? '' : 'Enter your current password.',
    new_password: passwordOk(pw.new_password) ? '' : 'New password does not meet all the requirements.',
    confirm_password: pw.confirm_password && pw.confirm_password === pw.new_password ? '' : 'Passwords do not match.',
  };
  const pwShow = (k) => (pwTouched ? pwErrors[k] : '');

  const saveProfile = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length) return;
    setSaving(true);
    try {
      const d = await AccountAPI.updateProfile({ ...form, email: form.email.trim() });
      setData(d.user);
      await refresh();
      showToast(d.message, true);
      setTouched(false);
    } catch (err) {
      showToast(err.message, false);
    } finally {
      setSaving(false);
    }
  };

  const pickAvatar = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const d = await AccountAPI.uploadAvatar(await readImage(file));
      setData((u) => ({ ...u, profile_picture: d.profile_picture }));
      await refresh();
      showToast(d.message, true);
    } catch (err) {
      showToast(err.message, false);
    } finally {
      setUploading(false);
    }
  };

  const removeAvatar = async () => {
    if (!(await confirm({ title: 'Remove profile picture?', message: 'Your initials will be shown instead.', confirmText: 'Remove', danger: true }))) return;
    try {
      const d = await AccountAPI.removeAvatar();
      setData((u) => ({ ...u, profile_picture: '' }));
      await refresh();
      showToast(d.message, true);
    } catch (err) {
      showToast(err.message, false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPwTouched(true);
    if (Object.values(pwErrors).some(Boolean)) return;
    setPwBusy(true);
    try {
      const d = await AccountAPI.changePassword(pw);
      showToast(d.message, true, 'Password updated');
      setPw({ current_password: '', new_password: '', confirm_password: '' });
      setPwTouched(false);
    } catch (err) {
      showToast(err.message, false);
    } finally {
      setPwBusy(false);
    }
  };

  const set = (k, t) => (e) => setForm((f) => ({ ...f, [k]: t ? t(e.target.value) : e.target.value }));

  return (
    <>
      <TabHeader title="Profile information" text="Manage your personal details, profile picture and password." />

      <section className="card mb-6 p-5 sm:p-6" aria-labelledby="pic-h">
        <h2 id="pic-h" className="mb-4 text-lg font-semibold">Profile picture</h2>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <Avatar user={user} size="h-24 w-24" text="text-2xl" />
          <div>
            <div className="flex flex-wrap gap-2">
              <label className={`btn btn-primary h-10 cursor-pointer px-4 text-sm ${uploading ? 'pointer-events-none opacity-60' : ''}`}>
                {uploading ? 'Uploading…' : user.profile_picture ? 'Change photo' : 'Upload photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pickAvatar} disabled={uploading} />
              </label>
              {user.profile_picture && <button type="button" onClick={removeAvatar} className="btn btn-secondary h-10 px-4 text-sm">Remove</button>}
            </div>
            <p className="mt-2 text-xs text-muted">JPG, PNG or WebP, up to 3 MB. A square photo looks best.</p>
          </div>
        </div>
      </section>

      <form onSubmit={saveProfile} noValidate className="card mb-6 p-5 sm:p-6" aria-labelledby="det-h">
        <h2 id="det-h" className="mb-4 text-lg font-semibold">Personal details</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="First name" htmlFor="pf-first" error={show('first_name')} required>
            <input id="pf-first" className={`field ${show('first_name') ? 'border-danger' : ''}`} maxLength={50} value={form.first_name} onChange={set('first_name')} />
          </Field>
          <Field label="Last name" htmlFor="pf-last" error={show('last_name')} required>
            <input id="pf-last" className={`field ${show('last_name') ? 'border-danger' : ''}`} maxLength={50} value={form.last_name} onChange={set('last_name')} />
          </Field>
          <Field label="Email address" htmlFor="pf-email" error={show('email')} required>
            <input id="pf-email" type="email" className={`field ${show('email') ? 'border-danger' : ''}`} maxLength={100} value={form.email} onChange={set('email')} />
          </Field>
          <Field label="Mobile number" htmlFor="pf-phone" error={show('phone')} help="11 digits, e.g. 09123456789" required>
            <input id="pf-phone" type="tel" inputMode="numeric" maxLength={11} className={`field ${show('phone') ? 'border-danger' : ''}`} value={form.phone} onChange={set('phone', (v) => digitsOnly(v, 11))} />
          </Field>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">Member since {new Date(user.created_at).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })}</p>
          <div className="flex gap-2">
            {dirty && <button type="button" onClick={() => { setForm({ first_name: user.first_name, last_name: user.last_name, email: user.email, phone: user.phone || '' }); setTouched(false); }} className="btn btn-secondary h-10 px-4 text-sm">Discard</button>}
            <button disabled={saving || !dirty} className="btn btn-primary h-10 px-5 text-sm">{saving ? 'Saving…' : 'Save changes'}</button>
          </div>
        </div>
      </form>

      <form onSubmit={changePassword} noValidate className="card p-5 sm:p-6" aria-labelledby="pw-h">
        <h2 id="pw-h" className="mb-4 text-lg font-semibold">Change password</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Current password" htmlFor="pw-current" error={pwShow('current_password')} className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]" required>
            <PasswordInput id="pw-current" autoComplete="current-password" placeholder="Enter your current password" value={pw.current_password} onChange={(e) => setPw((p) => ({ ...p, current_password: e.target.value }))} invalid={Boolean(pwShow('current_password'))} />
          </Field>
          <Field label="New password" htmlFor="pw-new" error={pwShow('new_password')} required>
            <PasswordInput id="pw-new" placeholder="Create a strong password" value={pw.new_password} onChange={(e) => setPw((p) => ({ ...p, new_password: e.target.value }))} invalid={Boolean(pwShow('new_password'))} />
          </Field>
          <Field label="Confirm new password" htmlFor="pw-confirm" error={pwShow('confirm_password')} required>
            <PasswordInput id="pw-confirm" placeholder="Re-enter the new password" value={pw.confirm_password} onChange={(e) => setPw((p) => ({ ...p, confirm_password: e.target.value }))} invalid={Boolean(pwShow('confirm_password'))} />
          </Field>
          <div className="rounded-xl border border-line bg-subtle p-3.5 sm:col-span-2">
            <PasswordChecklist value={pw.new_password} />
          </div>
        </div>
        <div className="mt-5 flex justify-end">
          <button disabled={pwBusy} className="btn btn-primary h-10 px-5 text-sm">{pwBusy ? 'Updating…' : 'Update password'}</button>
        </div>
      </form>
    </>
  );
}
