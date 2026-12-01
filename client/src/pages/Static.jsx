import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { site } from '../config/site';
import { POLICIES } from '../config/policies';
import { ProductsAPI, SupportAPI } from '../lib/api';
import { useChat } from '../context/ChatContext';
import { useSession } from '../context/SessionContext';
import { PageIntro, Spinner } from '../components/PageHeader';
import FeedbackForm from '../components/support/FeedbackForm';
import {
  ShieldIcon, TruckIcon, QuestionIcon, PlusIcon, MinusIcon, PhoneIcon, PinIcon, ClockIcon, ChatIcon, SearchIcon,
  WrenchIcon, BoxIcon, OrdersIcon, ChevronRight, CheckBadgeIcon, MailIcon,
} from '../components/Icons';

// Every info page shares the same container as the rest of the store (left edge lines up with the logo);
// reading pages keep a comfortable line length by limiting the content column, not the whole page.
const Shell = ({ pill, title, subtitle, crumb, wide = false, center = false, children }) => (
  <div className="container-page py-8">
    <PageIntro crumbs={[{ to: '/', label: 'Home' }, { label: crumb || title }]} eyebrow={pill} title={title} subtitle={subtitle} />
    <div className={wide ? '' : center ? 'mx-auto max-w-4xl' : 'max-w-4xl'}>{children}</div>
  </div>
);

/* ───────────────────────── About ───────────────────────── */
export function About() {
  const [stats, setStats] = useState({ products: null, brands: null, categories: null });
  useEffect(() => {
    ProductsAPI.categories().then((rows) => setStats((s) => ({ ...s, categories: rows.length, products: rows.reduce((n, r) => n + r.count, 0) }))).catch(() => {});
    ProductsAPI.brands('').then((rows) => setStats((s) => ({ ...s, brands: rows.length }))).catch(() => {});
  }, []);
  const STATS = [
    [stats.products ?? '–', 'Products in stock', 'Hand-picked, not a warehouse dump'],
    [stats.brands ?? '–', 'Trusted brands', 'NVIDIA, AMD, Intel, Corsair, Logitech…'],
    ['Same day', 'Cavite delivery', `Order before ${POLICIES.delivery.sameDayCutoff}`],
    [`${POLICIES.returnDays} days`, 'Replacement window', 'For defective or damaged items'],
  ];
  const VALUES = [
    [ShieldIcon, '100% genuine', 'Brand-new, sealed units from authorized distributors with official PH warranty. No grey-market or refurbished stock.'],
    [WrenchIcon, 'Builder support', 'Free compatibility checks, help choosing parts, and in-store installation for parts bought from us.'],
    [TruckIcon, 'Fast fulfilment', `Same-day delivery in Cavite for orders before ${POLICIES.delivery.sameDayCutoff}, or free store pick-up in ${POLICIES.pickup.prepTime}.`],
    [CheckBadgeIcon, 'Honest after-sales', `${POLICIES.returnDays}-day replacement for defective items, and we handle warranty claims with the brand for you.`],
  ];
  const VISIT = [
    [PinIcon, 'Visit the store', site.address, { href: site.mapsUrl, label: 'Get directions' }],
    [ClockIcon, 'Store hours', `${POLICIES.storeHours}. Pick-up orders placed after ${POLICIES.pickup.lastOrder} are ready the next morning.`],
    [PhoneIcon, 'Call or text', `${site.phone} · ${site.email}`, { href: site.phoneHref, label: 'Call now' }],
  ];
  return (
    <Shell pill="About us" crumb="About" wide title={`About ${site.name}`} subtitle="We're a Cavite-based PC hardware store for gamers, creators and builders who care about what's inside their rig.">
      {/* Our story + at a glance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="story-title" className="card p-6 sm:p-8">
          <h2 id="story-title" className="text-xl font-semibold">Our story</h2>
          <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-muted">
            <p className="font-medium text-fg">
              {site.name} started with a simple idea: buying a graphics card or a processor in the Philippines shouldn't mean guessing whether it's genuine, compatible or still under warranty.
            </p>
            <p>
              From our store in Trece Martires City, Cavite we stock a focused catalogue of processors, graphics cards, memory, monitors, keyboards, mice and headsets. Every unit is brand-new, sealed and sourced from authorized distributors, and comes with its official brand warranty and an official receipt.
            </p>
            <p>
              We're builders too. Our team checks socket, memory and power compatibility for free before you buy, tests DOA concerns in-store, and handles warranty claims with brand service centers for you.
            </p>
            <p>
              Order online with same-day delivery around Cavite, or pick up for free in {POLICIES.pickup.prepTime}. Pay with COD, GCash, Maya or bank transfer.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/products" className="btn btn-primary">Explore products</Link>
            <Link to="/contact" className="btn btn-secondary">Talk to our team</Link>
          </div>
        </section>

        <section aria-labelledby="glance-title" className="card flex flex-col p-6 sm:p-8">
          <h2 id="glance-title" className="text-xl font-semibold">At a glance</h2>
          <dl className="mb-6 mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
            {STATS.map(([v, l, d]) => (
              <div key={l} className="flex flex-col bg-surface p-4 sm:p-5">
                <dt className="text-sm font-medium text-fg">{l}</dt>
                <dd className="mt-1 font-display text-2xl font-semibold text-primary-ink sm:text-3xl">{v}</dd>
                <dd className="mt-1 text-xs leading-snug text-muted">{d}</dd>
              </div>
            ))}
          </dl>
          <ul className="mt-auto space-y-3 border-t border-line-soft pt-5 text-sm text-muted">
            <li className="flex gap-3"><PinIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{site.address}</span></li>
            <li className="flex gap-3"><ClockIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{POLICIES.storeHours}</span></li>
          </ul>
        </section>
      </div>

      {/* Values */}
      <section aria-labelledby="values-title" className="mt-12">
        <h2 id="values-title" className="text-2xl font-semibold">What we stand for</h2>
        <div className="mt-6 grid auto-rows-fr grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {VALUES.map(([Icon, t, d]) => (
            <div key={t} className="card flex flex-col p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary-ink"><Icon className="h-5 w-5" /></span>
              <p className="mt-4 font-display font-semibold">{t}</p>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Visit */}
      <section aria-labelledby="visit-title" className="mt-12">
        <h2 id="visit-title" className="text-2xl font-semibold">Visit or reach us</h2>
        <div className="mt-6 grid auto-rows-fr grid-cols-1 gap-6 md:grid-cols-3">
          {VISIT.map(([Icon, t, d, a]) => (
            <div key={t} className="card flex gap-4 p-6">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-ink"><Icon className="h-5 w-5" /></span>
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="font-semibold">{t}</p>
                <p className="mt-1 flex-1 break-words text-sm leading-relaxed text-muted">{d}</p>
                {a && <a href={a.href} target={a.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="mt-3 inline-block text-sm font-medium text-primary-ink hover:text-primary-hover">{a.label} →</a>}
              </div>
            </div>
          ))}
        </div>
      </section>
    </Shell>
  );
}

/* ───────────────────────── FAQ ───────────────────────── */
export function Faq() {
  const chat = useChat();
  const [faqs, setFaqs] = useState(null);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(() => new Set()); // all collapsed on load
  const [cat, setCat] = useState('All');
  const [q, setQ] = useState('');

  useEffect(() => {
    // Show categories in a customer-friendly order (buying → delivery → after-sales), then by the admin's sort order
    const ORDER = ['Orders & Payment', 'Delivery & Pick-Up', 'Warranty & Returns', 'Products & Compatibility', 'Account & Support'];
    const rank = (c) => (ORDER.indexOf(c) === -1 ? ORDER.length : ORDER.indexOf(c));
    SupportAPI.faqs()
      .then((rows) => setFaqs([...rows].sort((a, b) => rank(a.category) - rank(b.category) || (a.sort_order || 0) - (b.sort_order || 0))))
      .catch((e) => setError(e.message));
  }, []);

  const cats = useMemo(() => ['All', ...new Set((faqs || []).map((f) => f.category || 'General'))], [faqs]);
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (faqs || []).filter((f) => (cat === 'All' || (f.category || 'General') === cat) && (!term || `${f.question} ${f.answer}`.toLowerCase().includes(term)));
  }, [faqs, cat, q]);
  const toggle = (id) => setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <Shell center pill="Help centre" crumb="FAQ" title="Frequently asked questions" subtitle="Answers about our catalogue, warranties, delivery, pick-up, payments and returns.">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search FAQs</span>
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input type="search" className="field h-11 pl-10" placeholder="Search e.g. warranty, same-day, GCash" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      {faqs && cats.length > 2 && (
        <div className="scrollbar-none -mx-5 mb-6 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          {/* One row: tabs share the full width (scrolls sideways only if a screen is too narrow) */}
          <div role="tablist" aria-label="FAQ categories" className="flex w-max gap-1.5 sm:w-full sm:min-w-max">
            {cats.map((c) => (
              <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)} className={`h-9 shrink-0 whitespace-nowrap rounded-full border px-3 text-sm font-medium transition-colors sm:flex-1 ${cat === c ? 'border-fg bg-inverse text-on-inverse' : 'border-line bg-surface text-muted hover:text-fg'}`}>{c}</button>
            ))}
          </div>
        </div>
      )}
      {error ? (
        <p className="card px-6 py-10 text-center text-sm text-danger">{error}</p>
      ) : !faqs ? (
        <Spinner label="Loading FAQs…" />
      ) : faqs.length === 0 ? (
        <p className="card px-6 py-10 text-center text-sm text-muted">Our FAQs are being updated. Please ask us in live chat or call {site.phone}.</p>
      ) : shown.length === 0 ? (
        <p className="card px-6 py-10 text-center text-sm text-muted">No questions match “{q}”. Try another keyword or ask us in live chat.</p>
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {shown.map((f) => {
            const isOpen = open.has(f.id);
            return (
              <div key={f.id}>
                <h3>
                  <button type="button" onClick={() => toggle(f.id)} aria-expanded={isOpen} aria-controls={`faq-${f.id}`} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium text-fg transition-colors hover:bg-raised sm:px-6">
                    <span>{f.question}</span>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line text-muted">{isOpen ? <MinusIcon className="h-3.5 w-3.5" /> : <PlusIcon className="h-3.5 w-3.5" />}</span>
                  </button>
                </h3>
                {isOpen && (
                  <div id={`faq-${f.id}`} className="px-5 pb-5 text-sm leading-relaxed text-muted sm:px-6">
                    {cat === 'All' && f.category && <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary-ink">{f.category}</p>}
                    <p className="whitespace-pre-line">{f.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="mt-10 flex flex-col items-start gap-4 rounded-2xl border border-line bg-subtle p-6 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="font-semibold">Still have questions?</p>
          <p className="text-sm text-muted">Our PC specialists are online {POLICIES.supportHours.toLowerCase()}.</p>
        </div>
        <button type="button" onClick={chat.open} className="btn btn-primary"><ChatIcon className="h-4 w-4" /> Live chat</button>
        <Link to="/contact" className="btn btn-secondary">Contact us</Link>
      </div>
    </Shell>
  );
}

/* ───────────────────────── Contact ───────────────────────── */
export function Contact() {
  const chat = useChat();
  const { isLoggedIn } = useSession();
  const acct = (to) => (isLoggedIn ? to : `/login?next=${encodeURIComponent(to)}`);
  const CHANNELS = [
    { icon: PhoneIcon, title: 'Call us', value: site.phone, hours: 'Daily, 9:00 AM – 8:00 PM', note: 'Calls & SMS · Globe / Smart', action: <a href={site.phoneHref} className="btn btn-primary h-10 w-full text-sm">Call now</a> },
    { icon: MailIcon, title: 'Email us', value: site.email, hours: 'Replies within 24 hours', note: 'Include your order number (e.g. HX-0421)', action: <a href={`mailto:${site.email}?subject=${encodeURIComponent('HEXORA TECH support request')}`} className="btn btn-primary h-10 w-full text-sm">Send email</a> },
    { icon: ChatIcon, title: 'Live chat', value: 'Chat with a PC specialist', hours: 'Daily, 9:00 AM – 8:00 PM', note: 'Average first reply under 5 minutes', action: <button type="button" onClick={chat.open} className="btn btn-primary h-10 w-full text-sm">Start chat</button> },
  ];
  const TOPICS = [
    { icon: BoxIcon, label: 'Return & refund request', text: `Within ${POLICIES.returnDays} days after you confirm the order was received`, to: acct('/account/orders?tab=returns') },
    { icon: OrdersIcon, label: 'Track your orders', text: 'Delivery status, returns and refunds', to: acct('/account/orders') },
    { icon: QuestionIcon, label: 'FAQ', text: 'Delivery, warranty, payments', to: '/faq' },
    { icon: ChatIcon, label: 'Live chat', text: 'Talk to us right now', onClick: chat.open },
  ];

  return (
    <Shell pill="Support" crumb="Contact" wide title="Contact HEXORA TECH" subtitle="Questions about compatibility, an order or a warranty claim? Reach us however you like. Real PC people answer.">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {CHANNELS.map((c) => (
          <article key={c.title} className="card flex flex-col p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-soft text-primary-ink"><c.icon className="h-5 w-5" /></span>
            <h2 className="mt-4 text-lg font-semibold">{c.title}</h2>
            <p className="mt-0.5 break-words font-medium text-fg">{c.value}</p>
            <p className="mt-3 flex items-center gap-1.5 text-sm text-muted"><ClockIcon className="h-4 w-4 shrink-0" /> {c.hours}</p>
            <p className="mt-1 text-xs text-faint">{c.note}</p>
            <div className="mt-auto pt-5">{c.action}</div>
          </article>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="card p-6 sm:p-8" aria-labelledby="fb-title">
          <h2 id="fb-title" className="text-xl font-semibold">Send us your feedback</h2>
          <p className="mb-6 mt-1 text-sm text-muted">Tell us about your experience with our products, delivery or website. We read every message.</p>
          <FeedbackForm />
        </section>

        <aside className="space-y-6">
          <section className="card p-5" aria-labelledby="topics-title">
            <h2 id="topics-title" className="mb-3 px-1 text-lg font-semibold">Common support topics</h2>
            <ul className="space-y-1">
              {TOPICS.map((t) => {
                const inner = (
                  <>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-primary"><t.icon className="h-[18px] w-[18px]" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-fg">{t.label}</span>
                      <span className="block truncate text-xs text-muted">{t.text}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
                  </>
                );
                const cls = 'flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-raised';
                return <li key={t.label}>{t.to ? <Link to={t.to} className={cls}>{inner}</Link> : <button type="button" onClick={t.onClick} className={cls}>{inner}</button>}</li>;
              })}
            </ul>
          </section>
          <section className="card p-5">
            <div className="flex gap-3">
              <PinIcon className="h-5 w-5 shrink-0 text-primary" />
              <div className="text-sm">
                <p className="font-semibold">Store & pick-up point</p>
                <p className="text-muted">{site.address}</p>
                <p className="mt-1 text-muted">{POLICIES.storeHours}</p>
                <a href={site.mapsUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block font-medium text-primary-ink hover:text-primary-hover">Open in Google Maps →</a>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </Shell>
  );
}

/* ───────────────────────── Legal ───────────────────────── */
function Legal({ pill, crumb, title, updated, intro, sections }) {
  return (
    <Shell pill={pill} crumb={crumb} title={title} subtitle={`Last updated ${updated}. ${intro}`}>
      <nav aria-label="On this page" className="mb-10 rounded-xl border border-line bg-subtle p-5">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">On this page</p>
        <ol className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {sections.map(([h], i) => <li key={h}><a href={`#s${i + 1}`} className="text-primary-ink hover:text-primary-hover">{i + 1}. {h}</a></li>)}
        </ol>
      </nav>
      <div className="space-y-10">
        {sections.map(([h, body], i) => (
          <section key={h} id={`s${i + 1}`} className="scroll-mt-36">
            <h2 className="text-xl font-semibold">{i + 1}. {h}</h2>
            <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-muted [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_strong]:text-fg">{body}</div>
          </section>
        ))}
      </div>
      <p className="mt-12 rounded-xl border border-line bg-subtle p-5 text-sm text-muted">
        Questions about this policy? Email <a href={`mailto:${site.email}`} className="font-medium text-primary-ink">{site.email}</a> or call {site.phone} ({POLICIES.supportHours}).
      </p>
    </Shell>
  );
}

export function Terms() {
  const d = POLICIES.delivery;
  const p = POLICIES.pickup;
  return (
    <Legal
      pill="Legal"
      crumb="Terms"
      title="Terms of Service"
      updated="November 2026"
      intro={`These terms apply to all purchases made on the ${site.name} website and in our store.`}
      sections={[
        ['Accounts', <>
          <p>You need an account to check out, claim coupons and request support. Keep your password private. You're responsible for orders placed under your account. Provide accurate contact and delivery details. We may suspend accounts used for fraud, abuse or reselling coupons.</p>
        </>],
        ['Products, pricing & stock', <>
          <p>All products are <strong>brand-new, sealed and genuine</strong>, sourced from authorized distributors. Prices are in Philippine pesos (₱), VAT-inclusive, and may change without notice. The price at checkout is the price you pay.</p>
          <p>Stock is reserved only when an order is placed. If an item becomes unavailable or was listed at an obvious pricing error, we'll contact you and offer a replacement, a wait-list or a full refund.</p>
          <p>Product photos are for illustration. Check the specifications (socket, memory type, size, power) for compatibility, or ask us before buying.</p>
        </>],
        ['Orders & cancellation', <>
          <p>An order is confirmed once you receive an order number (e.g. HX-0421). You can cancel online while the status is <strong>Order placed</strong>. Once we start preparing it, contact support. Prepaid amounts for cancelled orders are refunded within {POLICIES.refundDays}.</p>
        </>],
        ['Payment', <>
          <p>We accept Cash on Delivery, GCash, Maya and bank transfer (BDO/BPI). E-wallet and bank payments are verified before dispatch. Orders unpaid after 24 hours may be cancelled. COD orders must be paid in exact amount on handover or pick-up.</p>
        </>],
        ['Delivery & pick-up', <>
          <ul>
            <li>Flat delivery fee of ₱{d.fee}; free inside {d.freeZone}, for store pick-up, or with a free-delivery coupon.</li>
            <li>Same-day delivery (by 8:00 PM) for orders placed before {d.sameDayCutoff} – or paid before {d.sameDayCutoff} for GCash, Maya and bank transfer – within {d.sameDayArea.join(', ')}; next-day for {d.nextDayArea}; {d.provincial}. Orders after the cut-off add one day. The estimated delivery shown at checkout and on your order uses these rules. Delivery times are estimates and may be affected by weather, holidays or courier delays.</li>
            <li>Store pick-up orders are usually ready in {p.prepTime}; bring your order number and a valid ID. Unclaimed pick-ups are cancelled after {p.holdDays} days.</li>
            <li>Inspect the package seal on delivery. Report visible damage to the rider and to us within 24 hours.</li>
          </ul>
        </>],
        ['Coupons', <>
          <p>Coupons must be claimed while logged in, can be used once, and only one coupon applies per order. Some have a minimum spend, a validity period after claiming, or a global expiry date. Coupons have no cash value and can't be combined or exchanged.</p>
        </>],
        ['Warranty', <>
          <p>Every product carries its <strong>official manufacturer warranty</strong> (typically 1–3 years for GPUs, CPUs, monitors and peripherals; limited lifetime for many memory kits). Keep your official receipt and original box. Warranty doesn't cover physical damage, liquid damage, burnt components, removed or tampered serial stickers, overclocking/BIOS modifications beyond manufacturer specs, or normal wear.</p>
          <p>For defects after the return window, message us on <em>live chat</em> with your order number and photos (you can attach them in the chat). We'll coordinate with the brand's service center on your behalf.</p>
        </>],
        ['Returns, replacements & refunds', <>
          <ul>
            <li>Within <strong>{POLICIES.returnDays} days after the order is confirmed as received</strong> (you tap “Order received”, or it is confirmed automatically 3 days after delivery), request a replacement, return or refund for items that are defective (DOA), damaged on arrival, wrong, or missing parts.</li>
            <li>Change-of-mind returns are accepted within {POLICIES.returnDays} days only if the item is unopened with the factory seal intact.</li>
            <li>Items must include all accessories, manuals and packaging. Defects are verified in-store (1–2 business days).</li>
            <li>Approved refunds are sent within {POLICIES.refundDays} to your original payment method. COD orders are refunded via GCash, Maya or bank transfer.</li>
            <li>Software, opened consumables (e.g. thermal paste) and items with customer-caused damage aren't returnable.</li>
          </ul>
        </>],
        ['Reviews & content', <>
          <p>Only customers with a completed order can review a product. Reviews must be honest and relevant. We may remove reviews with offensive content, personal data or spam. By posting, you allow us to display your review on our website.</p>
        </>],
        ['Liability & governing law', <>
          <p>To the extent permitted by law, our liability for any order is limited to the amount paid for it. We're not liable for data loss. Back up your files before installing new hardware. These terms are governed by the laws of the Republic of the Philippines, including the Consumer Act (RA 7394); disputes are subject to the courts of Cavite.</p>
        </>],
      ]}
    />
  );
}

export function Privacy() {
  return (
    <Legal
      pill="Legal"
      crumb="Privacy"
      title="Privacy Policy"
      updated="November 2026"
      intro={`${site.name} respects your privacy and processes personal data in accordance with the Data Privacy Act of 2012 (RA 10173).`}
      sections={[
        ['Information we collect', <>
          <ul>
            <li><strong>Account details:</strong> name, email, mobile number, password (stored only as a secure hash) and optional profile picture.</li>
            <li><strong>Order details:</strong> delivery addresses, items purchased, delivery preferences and notes, gift notes, and payment method. For GCash/Maya we store the mobile number you paid from; we never store card numbers or e-wallet PINs.</li>
            <li><strong>Support data:</strong> return requests and photos you upload, live chat messages and attachments, feedback and product reviews.</li>
            <li><strong>Technical data:</strong> a session cookie to keep you logged in and remember your cart, recent searches and theme preference.</li>
          </ul>
        </>],
        ['How we use it', <>
          <ul>
            <li>To process, deliver and support your orders, including sending updates by email or SMS.</li>
            <li>To verify payments, prevent fraud and handle returns, refunds and warranty claims.</li>
            <li>To answer live chat messages, and to improve our catalogue and service from your feedback.</li>
            <li>To send promotions, but only if you opt in. You can opt out anytime.</li>
          </ul>
        </>],
        ['Sharing', <>
          <p>We don't sell your data. We share only what's necessary with delivery riders/couriers (name, phone, address), payment providers (to verify payments), and brand service centers (for warranty claims). We may disclose data when required by law.</p>
        </>],
        ['Storage & security', <>
          <p>Data is stored in secured cloud databases with access limited to authorized staff. Passwords are hashed with bcrypt. Uploaded images are limited to JPG/PNG/WebP. No system is perfectly secure. Please use a strong, unique password.</p>
        </>],
        ['Retention', <>
          <p>We keep order and invoice records for as long as required by tax regulations (generally 10 years under BIR rules). Support conversations and uploads are kept for up to 2 years. When you close your account, personal data not needed for legal records is deleted or anonymized.</p>
        </>],
        ['Your rights', <>
          <p>Under the Data Privacy Act you may access, correct, object to processing, and request deletion or a copy of your data. You can update most details yourself in <Link to="/account/profile" className="font-medium text-primary-ink">My Account → Profile</Link>. For other requests, email {site.email}. You may also file a complaint with the National Privacy Commission.</p>
        </>],
        ['Cookies', <>
          <p>We use a strictly necessary session cookie and local storage (for your light/dark theme). We don't use third-party advertising trackers.</p>
        </>],
        ['Changes', <>
          <p>We may update this policy; the date above shows the latest version. Significant changes will be announced on the website.</p>
        </>],
      ]}
    />
  );
}

