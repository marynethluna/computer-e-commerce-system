import { useState } from 'react';
import { SupportAPI } from '../../lib/api';
import { useSession } from '../../context/SessionContext';
import { useToast } from '../../context/ToastContext';
import { Field, StarInput } from '../form/Fields';
import { emailProblem } from '../../lib/validators';
import { CheckBadgeIcon } from '../Icons';

// Mirrors server/models/Feedback.js FEEDBACK_SUBJECTS
export const FEEDBACK_SUBJECTS = ['General Feedback', 'Product Quality', 'Delivery Experience', 'Website Experience', 'Customer Service', 'Suggestion'];
const MAX = 1000;

/** "Send Us Your Feedback" – Full Name, Email, Subject, Feedback, 5-star rating (POST /api/feedback, guests allowed). */
export default function FeedbackForm({ compact = false }) {
  const { user } = useSession();
  const { showToast } = useToast();
  const blank = () => ({ name: user ? `${user.first_name} ${user.last_name}` : '', email: user?.email || '', subject: '', comments: '', rating: 0 });
  const [form, setForm] = useState(blank);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const errors = {
    name: form.name.trim().length < 2 ? 'Please enter your full name.' : '',
    email: emailProblem(form.email),
    subject: form.subject ? '' : 'Please choose a subject.',
    comments: form.comments.trim().length < 10 ? 'Please write at least 10 characters.' : '',
    rating: form.rating ? '' : 'Please rate your experience.',
  };
  const show = (k) => (touched ? errors[k] : '');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    setBusy(true);
    try {
      const d = await SupportAPI.sendFeedback({ ...form, name: form.name.trim(), email: form.email.trim() });
      showToast(d.message, true, 'Feedback sent');
      setSent(true);
      setForm(blank());
      setTouched(false);
    } catch (err) {
      showToast(err.message, false);
    } finally {
      setBusy(false);
    }
  };

  if (sent)
    return (
      <div className="flex flex-col items-center rounded-xl border border-primary-soft-line bg-primary-soft/40 px-6 py-10 text-center">
        <CheckBadgeIcon className="h-10 w-10 text-success" />
        <p className="mt-3 text-lg font-semibold">Thank you for your feedback!</p>
        <p className="mt-1 max-w-sm text-sm text-muted">Every note is read by our team and helps us improve HEXORA TECH.</p>
        <button type="button" onClick={() => setSent(false)} className="btn btn-secondary mt-5 h-10 text-sm">Send another</button>
      </div>
    );

  return (
    <form onSubmit={submit} noValidate className={`grid grid-cols-1 gap-4 ${compact ? '' : 'sm:grid-cols-2'}`}>
      <Field label="Full name" htmlFor="fb-name" error={show('name')} required>
        <input id="fb-name" className={`field ${show('name') ? 'border-danger' : ''}`} placeholder="Juan Dela Cruz" maxLength={80} value={form.name} onChange={set('name')} autoComplete="name" />
      </Field>
      <Field label="Email address" htmlFor="fb-email" error={show('email')} required>
        <input id="fb-email" type="email" className={`field ${show('email') ? 'border-danger' : ''}`} placeholder="juan.delacruz@gmail.com" maxLength={100} value={form.email} onChange={set('email')} autoComplete="email" />
      </Field>
      <Field label="Subject" htmlFor="fb-subject" error={show('subject')} className={compact ? '' : 'sm:col-span-2'} required>
        <select id="fb-subject" className={`field cursor-pointer ${show('subject') ? 'border-danger' : ''}`} value={form.subject} onChange={set('subject')}>
          <option value="">Select a subject</option>
          {FEEDBACK_SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </Field>
      <Field label="Your feedback" htmlFor="fb-comments" error={show('comments')} help={`${form.comments.length}/${MAX}`} className={compact ? '' : 'sm:col-span-2'} required>
        <textarea id="fb-comments" rows={5} maxLength={MAX} className={`field min-h-[120px] py-2.5 ${show('comments') ? 'border-danger' : ''}`} placeholder="Tell us about your experience: product quality, delivery, our website, or anything we can do better." value={form.comments} onChange={set('comments')} />
      </Field>
      <Field label="Rate your experience" error={show('rating')} className={compact ? '' : 'sm:col-span-2'} required>
        <StarInput value={form.rating} onChange={(rating) => setForm((f) => ({ ...f, rating }))} name="fb-rating" />
      </Field>
      <div className={compact ? '' : 'sm:col-span-2'}>
        <button disabled={busy} className="btn btn-primary h-11 w-full px-6 sm:w-auto">{busy ? 'Sending…' : 'Submit feedback'}</button>
      </div>
    </form>
  );
}
