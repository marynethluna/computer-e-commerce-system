import { useState } from 'react';
import { AdminAPI } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useAdmin } from '../AdminContext';
import { AdminAvatar } from '../AdminApp';
import { readImage, emailProblem, nameProblem, passwordOk } from '../../lib/validators';
import { Field, PasswordInput, PasswordChecklist } from '../../components/form/Fields';
import { PageTitle, Card, dt } from '../ui';

/** Admin profile: avatar, name, email and password. */
export default function Profile() {
  const { admin, setAdmin } = useAdmin();
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [f, setF] = useState({ first_name: admin.first_name || '', last_name: admin.last_name || '', email: admin.email || '' });
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [errors, setErrors] = useState({});
  const [pwErrors, setPwErrors] = useState({});
  const [busy, setBusy] = useState('');

  const saveDetails = async (e) => {
    e.preventDefault();
    const er = {};
    const n1 = nameProblem(f.first_name, 'First name');
    if (n1) er.first_name = n1;
    if (f.last_name.trim()) {
      const n2 = nameProblem(f.last_name, 'Last name');
      if (n2) er.last_name = n2;
    }
    const em = emailProblem(f.email);
    if (em) er.email = em;
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy('details');
    try {
      const d = await AdminAPI.updateProfile(f);
      setAdmin(d.admin);
      showToast(d.message, true);
    } catch (e2) {
      setErrors({ form: e2.message });
    } finally {
      setBusy('');
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    const er = {};
    if (!pw.current_password) er.current_password = 'Enter your current password.';
    if (!passwordOk(pw.new_password)) er.new_password = 'Password does not meet all the requirements.';
    if (pw.new_password !== pw.confirm_password) er.confirm_password = 'Passwords do not match.';
    setPwErrors(er);
    if (Object.keys(er).length) return;
    setBusy('password');
    try {
      const d = await AdminAPI.updateProfile({ first_name: admin.first_name, last_name: admin.last_name, email: admin.email, ...pw });
      setAdmin(d.admin);
      setPw({ current_password: '', new_password: '', confirm_password: '' });
      showToast('Password changed.', true);
    } catch (e2) {
      setPwErrors({ form: e2.message });
    } finally {
      setBusy('');
    }
  };

  const pickAvatar = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('avatar');
    try {
      const url = await readImage(file);
      const d = await AdminAPI.uploadAvatar(url);
      setAdmin(d.admin);
      showToast(d.message, true);
    } catch (e2) {
      showToast(e2.message, false);
    } finally {
      setBusy('');
    }
  };
  const removeAvatar = async () => {
    if (!(await confirm({ title: 'Remove profile picture?', message: 'Your initials will be shown instead.', confirmText: 'Remove' }))) return;
    try {
      const d = await AdminAPI.removeAvatar();
      setAdmin(d.admin);
      showToast(d.message, true);
    } catch (e2) {
      showToast(e2.message, false);
    }
  };

  return (
    <>
      <PageTitle title="My profile" text="Your admin account details." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
        <Card bodyClass="p-6 text-center">
          <div className="relative mx-auto w-fit">
            <AdminAvatar admin={admin} size="h-28 w-28 text-3xl" />
            {busy === 'avatar' && <span className="absolute inset-0 flex items-center justify-center rounded-full bg-overlay"><span className="h-6 w-6 animate-spin rounded-full border-2 border-white/40 border-t-white" /></span>}
          </div>
          <p className="mt-4 text-lg font-semibold">{admin.first_name} {admin.last_name}</p>
          <p className="text-sm text-muted">{admin.email}</p>
          <p className="mt-1 text-xs text-faint">Administrator · since {dt(admin.created_at, false)}</p>
          <div className="mt-5 flex justify-center gap-2">
            <label className="btn btn-primary h-10 cursor-pointer px-4 text-sm">
              {admin.profile_picture ? 'Change photo' : 'Upload photo'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pickAvatar} disabled={busy === 'avatar'} />
            </label>
            {admin.profile_picture && <button type="button" onClick={removeAvatar} className="btn btn-secondary h-10 px-4 text-sm">Remove</button>}
          </div>
          <p className="mt-2 text-xs text-faint">JPG, PNG or WebP · max 3 MB</p>
        </Card>

        <div className="space-y-6">
          <Card title="Account details">
            <form onSubmit={saveDetails} noValidate className="space-y-4">
              {errors.form && <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">{errors.form}</p>}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="First name" htmlFor="ap-first" error={errors.first_name} required><input id="ap-first" className="field" maxLength={50} value={f.first_name} onChange={(e) => setF((x) => ({ ...x, first_name: e.target.value }))} /></Field>
                <Field label="Last name" htmlFor="ap-last" error={errors.last_name}><input id="ap-last" className="field" maxLength={50} value={f.last_name} onChange={(e) => setF((x) => ({ ...x, last_name: e.target.value }))} /></Field>
              </div>
              <Field label="Email address" htmlFor="ap-email" error={errors.email} required><input id="ap-email" type="email" className="field" value={f.email} onChange={(e) => setF((x) => ({ ...x, email: e.target.value }))} /></Field>
              <div className="flex justify-end"><button disabled={busy === 'details'} className="btn btn-primary h-10 px-5 text-sm">{busy === 'details' ? 'Saving…' : 'Save changes'}</button></div>
            </form>
          </Card>

          <Card title="Change password">
            <form onSubmit={savePassword} noValidate className="space-y-4">
              {pwErrors.form && <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">{pwErrors.form}</p>}
              <Field label="Current password" htmlFor="ap-cur" error={pwErrors.current_password} required>
                <PasswordInput id="ap-cur" autoComplete="current-password" placeholder="Enter your current password" value={pw.current_password} invalid={!!pwErrors.current_password} onChange={(e) => setPw((x) => ({ ...x, current_password: e.target.value }))} />
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="New password" htmlFor="ap-new" error={pwErrors.new_password} required>
                  <PasswordInput id="ap-new" placeholder="Create a strong password" value={pw.new_password} invalid={!!pwErrors.new_password} onChange={(e) => setPw((x) => ({ ...x, new_password: e.target.value }))} />
                </Field>
                <Field label="Confirm new password" htmlFor="ap-conf" error={pwErrors.confirm_password} required>
                  <PasswordInput id="ap-conf" placeholder="Re-enter new password" value={pw.confirm_password} invalid={!!pwErrors.confirm_password} onChange={(e) => setPw((x) => ({ ...x, confirm_password: e.target.value }))} />
                </Field>
              </div>
              {pw.new_password && <PasswordChecklist value={pw.new_password} />}
              <div className="flex justify-end"><button disabled={busy === 'password'} className="btn btn-primary h-10 px-5 text-sm">{busy === 'password' ? 'Updating…' : 'Update password'}</button></div>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
