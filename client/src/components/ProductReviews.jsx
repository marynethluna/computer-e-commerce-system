import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ReviewsAPI } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Stars } from './Rating';
import { StarIcon, CheckBadgeIcon, AlertIcon } from './Icons';
import { useLive } from '../lib/live';

const LABELS = { 1: 'Poor', 2: 'Fair', 3: 'Good', 4: 'Very good', 5: 'Excellent' };
const date = (d) => new Date(d).toLocaleDateString('en-US', { dateStyle: 'medium' });

/** Messages for viewers who can't post (ported from JanShop product.php alerts). */
const NOTICE = {
  login: { text: 'Log in to review products you have purchased.', action: { to: '/login', label: 'Log in' } },
  not_purchased: { text: 'Only verified buyers can review. Purchase this product to share your experience.' },
  not_received: { text: 'You can review this product once your order is delivered. Rate it from My Purchases → To Review.', action: { to: '/account/orders?tab=to_receive', label: 'Go to My Purchases' } },
  reviewed: { text: 'Thanks, you have already reviewed this product.' },
};

/** Interactive 1–5 star picker (radio group: arrow keys work natively). */
function StarPicker({ value, onChange }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-fg">Your rating</legend>
      <div className="flex items-center gap-3">
        <div className="flex" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer p-0.5" onMouseEnter={() => setHover(n)}>
              <input type="radio" name="rating" value={n} checked={value === n} onChange={() => onChange(n)} className="peer sr-only" aria-label={`${n} star${n > 1 ? 's' : ''} – ${LABELS[n]}`} />
              <StarIcon className={`h-7 w-7 rounded transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-primary ${n <= shown ? 'text-star' : 'text-line'}`} />
            </label>
          ))}
        </div>
        <span className="text-sm text-muted" aria-live="polite">{shown ? LABELS[shown] : 'Select a rating'}</span>
      </div>
    </fieldset>
  );
}

/**
 * Reviews section on the product page: average + 5→1 breakdown, review form for eligible buyers,
 * and the review list. Data: GET/POST /api/products/:id/reviews. Calls onChange(summary) after a post
 * so the product header rating updates immediately.
 */
export default function ProductReviews({ productId, onChange }) {
  const { showToast } = useToast();
  const { hash } = useLocation();
  const [data, setData] = useState(undefined);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setData(undefined);
    ReviewsAPI.list(productId).then(setData).catch(() => setData(null));
  }, [productId]);
  useLive('reviews', () => {
    ReviewsAPI.list(productId).then(setData).catch(() => {});
  });

  // Deep link from "Write a review" on the orders page → /product/:id#reviews
  useEffect(() => {
    if (data && hash === '#reviews') document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [data, hash]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!rating) return setError('Please choose a star rating.');
    if (text.trim().length < 3) return setError('Please write a short review (at least 3 characters).');
    setBusy(true);
    try {
      const d = await ReviewsAPI.create(productId, rating, text.trim());
      setData(d);
      setRating(0);
      setText('');
      onChange?.({ average: d.average, count: d.count });
      showToast(d.message || 'Your review has been posted.', true, 'Review posted');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (data === undefined) {
    return (
      <section id="reviews" className="mt-20 scroll-mt-36" aria-busy="true">
        <div className="h-7 w-48 animate-pulse rounded bg-raised" />
        <div className="mt-6 h-40 animate-pulse rounded-2xl bg-subtle" />
      </section>
    );
  }
  if (data === null) {
    return (
      <section id="reviews" className="mt-20 scroll-mt-36">
        <h2 className="text-2xl font-semibold">Customer reviews</h2>
        <p className="mt-3 flex items-center gap-2 text-sm text-muted"><AlertIcon className="h-4 w-4" /> Reviews couldn't be loaded right now.</p>
      </section>
    );
  }

  const { average, count, breakdown, reviews, viewer } = data;
  const eligible = viewer?.eligibility === 'eligible';
  const notice = NOTICE[viewer?.eligibility];

  return (
    <section id="reviews" className="mt-20 scroll-mt-36" aria-labelledby="reviews-title">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow mb-2">Verified buyers</p>
          <h2 id="reviews-title" className="text-2xl font-semibold sm:text-[28px]">Customer reviews</h2>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:gap-8">
        {/* Summary */}
        <div className="card h-fit p-6">
          {count > 0 ? (
            <>
              <div className="flex items-end gap-3">
                <p className="font-display text-5xl font-semibold leading-none text-fg">{average.toFixed(1)}</p>
                <div className="pb-1">
                  <Stars value={average} className="h-5 w-5" />
                  <p className="mt-1 text-xs text-muted">Based on {count} review{count === 1 ? '' : 's'}</p>
                </div>
              </div>
              <ul className="mt-6 space-y-2" aria-label="Rating breakdown">
                {[5, 4, 3, 2, 1].map((n) => {
                  const c = breakdown?.[n] || 0;
                  return (
                    <li key={n} className="flex items-center gap-3 text-xs">
                      <span className="flex w-8 items-center gap-0.5 font-medium text-fg">{n}<StarIcon className="h-3 w-3 text-star" /></span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-raised">
                        <span className="block h-full rounded-full bg-star" style={{ width: `${count ? (c / count) * 100 : 0}%` }} />
                      </span>
                      <span className="w-6 text-right text-muted">{c}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="text-center">
              <Stars value={0} className="mx-auto h-6 w-6" label="No ratings yet" />
              <p className="mt-3 font-display text-lg font-semibold text-fg">No reviews yet</p>
              <p className="mt-1 text-sm text-muted">Bought this product? Be the first to share your experience.</p>
            </div>
          )}
          <p className="mt-6 flex items-start gap-2 border-t border-line pt-4 text-xs text-muted">
            <CheckBadgeIcon className="h-4 w-4 shrink-0 text-primary" />
            Reviews can only be posted by customers who received this product.
          </p>
        </div>

        <div className="space-y-6 lg:col-span-2">
          {/* Form or eligibility notice */}
          {eligible ? (
            <form onSubmit={submit} className="card space-y-5 p-6" noValidate>
              <div>
                <h3 className="text-lg font-semibold">Write a review</h3>
                <p className="mt-1 text-sm text-muted">Your order was received. How was this product?</p>
              </div>
              <StarPicker value={rating} onChange={setRating} />
              <div>
                <label htmlFor="review-text" className="mb-2 block text-sm font-medium text-fg">Your review</label>
                <textarea id="review-text" rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="What did you like or dislike? How does it perform in your setup?" className="field min-h-28 py-3" />
                <p className="mt-1 text-right text-xs text-faint">{text.length}/1000</p>
              </div>
              {error && <p role="alert" className="flex items-center gap-2 rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger"><AlertIcon className="h-4 w-4 shrink-0" /> {error}</p>}
              <button type="submit" disabled={busy} className="btn btn-primary h-11 px-6">{busy ? 'Posting…' : 'Submit review'}</button>
            </form>
          ) : (
            notice && (
              <div className="flex flex-col gap-3 rounded-xl border border-line bg-subtle px-5 py-4 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
                <p>{notice.text}</p>
                {notice.action && <Link to={notice.action.to} className="btn btn-secondary h-9 shrink-0 px-4 text-[13px]">{notice.action.label}</Link>}
              </div>
            )
          )}

          {/* List */}
          {reviews.length > 0 && (
            <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
              {reviews.map((r) => (
                <li key={r.id} className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary-ink" aria-hidden="true">
                        {String(r.reviewer_name || 'V').charAt(0).toUpperCase()}
                      </span>
                      <div>
                        <p className="text-sm font-medium text-fg">{r.reviewer_name}</p>
                        <p className="flex items-center gap-1 text-xs text-success"><CheckBadgeIcon className="h-3.5 w-3.5" /> Verified purchase</p>
                      </div>
                    </div>
                    <time className="text-xs text-faint" dateTime={r.created_at}>{date(r.created_at)}</time>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <Stars value={r.rating} className="h-4 w-4" />
                    <span className="text-xs font-medium text-muted">{LABELS[r.rating]}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-fg">{r.review}</p>
                  {r.photos?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {r.photos.map((p, i) => (
                        <a key={p} href={p} target="_blank" rel="noreferrer" className="h-20 w-20 overflow-hidden rounded-lg border border-line bg-media" aria-label={`Open review photo ${i + 1}`}>
                          <img src={p} alt="" loading="lazy" className="h-full w-full object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                  {r.admin_reply && (
                    <div className="mt-3 rounded-lg border-l-2 border-primary bg-subtle px-4 py-3 text-sm">
                      <p className="text-xs font-semibold text-primary-ink">Response from HEXORA TECH</p>
                      <p className="mt-1 whitespace-pre-line text-muted">{r.admin_reply}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
