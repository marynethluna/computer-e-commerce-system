import { useState } from 'react';
import { Link } from 'react-router-dom';
import { site } from '../config/site';
import { useToast } from '../context/ToastContext';
import { Breadcrumb } from '../components/PageHeader';
import { ShieldIcon, TruckIcon, CategoryIcon, PlusIcon, PhoneIcon, PinIcon, ClockIcon } from '../components/Icons';

const Shell = ({ pill, title, subtitle, crumb, children }) => (
  <div className="container-page max-w-4xl py-8">
    <Breadcrumb items={[{ to: '/', label: 'Home' }, { label: crumb || title }]} />
    <p className="eyebrow mb-3">{pill}</p>
    <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
    {subtitle && <p className="mt-3 max-w-2xl text-[15px] text-muted">{subtitle}</p>}
    <div className="mt-10">{children}</div>
  </div>
);

export function About() {
  return (
    <Shell pill="About us" crumb="About" title={`About ${site.name}`} subtitle={`${site.tagline} We're a premium computer hardware and peripherals retailer serving builders, gamers and professionals.`}>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          [CategoryIcon, 'Curated catalogue', 'Processors, graphics cards, memory, monitors, keyboards, mice and headsets from brands we trust.'],
          [ShieldIcon, 'Warranty-backed', 'Every item is brand-new and covered by its official manufacturer warranty.'],
          [TruckIcon, 'Fast fulfilment', 'Same-day delivery for orders before 2 PM, or free pick-up in store.'],
        ].map(([Icon, t, d]) => (
          <div key={t} className="card p-6">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary-ink"><Icon className="h-5 w-5" name="cpu" /></span>
            <p className="mt-4 font-display font-semibold">{t}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{d}</p>
          </div>
        ))}
      </div>
      <div className="mt-10 space-y-4 text-[15px] leading-relaxed text-muted">
        <p>
          {site.name} started as a small PC-parts shop in Cavite and has grown into a destination for people who care about the hardware behind their setup.
          We stock the components that matter — from flagship graphics cards to everyday peripherals — and we test and pack every order with care.
        </p>
        <p>
          Shopping with us is simple: pick the items you want in your cart, apply a claimed coupon, choose delivery or store pick-up, and pay the way that suits you.
        </p>
      </div>
      <Link to="/products" className="btn btn-primary mt-8">Explore products</Link>
    </Shell>
  );
}

const FAQS = [
  ['How is the delivery fee computed?', 'Delivery is a flat ₱50 when at least one item is selected for checkout. It is free if your default address is inside Nostalji Subdivision, if you choose store pick-up, or if you apply a free-delivery coupon.'],
  ['Why is my cart subtotal ₱0?', 'Only the items you tick in the cart are counted. Use the checkboxes (or Select all) to choose which items to check out — unselected items stay in your cart for later.'],
  ['Do I need an account to add to cart?', 'No. Guests can add to cart; your cart is kept in your session. When you log in, your guest cart is merged into your saved account cart.'],
  ['How do coupons work?', 'Claim a coupon on the home page (login required), then open "Apply a coupon" in your cart. Each claimed coupon can be used once.'],
  ['What payment methods do you accept?', 'Cash on Delivery, GCash, Maya and bank transfer.'],
  ['Are your products covered by warranty?', 'Yes. Every product is brand-new, authentic and covered by its official manufacturer warranty.'],
];

export function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <Shell pill="Help centre" crumb="FAQ" title="Frequently asked questions" subtitle="Quick answers about delivery, your cart, coupons and payments.">
      <div className="card divide-y divide-line overflow-hidden">
        {FAQS.map(([q, a], i) => (
          <div key={q}>
            <button
              onClick={() => setOpen(open === i ? -1 : i)}
              aria-expanded={open === i}
              className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-medium text-fg transition-colors hover:bg-subtle"
            >
              {q}
              <PlusIcon className={`h-5 w-5 shrink-0 text-primary transition-transform duration-200 ${open === i ? 'rotate-45' : ''}`} />
            </button>
            {open === i && <p className="-mt-1 px-6 pb-5 text-sm leading-relaxed text-muted">{a}</p>}
          </div>
        ))}
      </div>
      <p className="mt-8 text-sm text-muted">Still need help? <Link to="/contact" className="font-medium text-primary-ink hover:text-primary-hover">Contact our support team →</Link></p>
    </Shell>
  );
}

export function Contact() {
  const { showToast } = useToast();
  const [sent, setSent] = useState(false);
  return (
    <Shell pill="Customer support" crumb="Support" title="We're here to help" subtitle="Questions about an order, a build or a bulk quote? Send us a message and our team will get back to you.">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-5">
        <form
          onSubmit={(e) => { e.preventDefault(); setSent(true); showToast('Our team will get back to you shortly.', true, 'Message sent'); e.currentTarget.reset(); }}
          className="card space-y-4 p-6 md:col-span-3"
        >
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Name</span><input required placeholder="Your name" className="field h-11" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Email</span><input required type="email" placeholder="you@example.com" className="field h-11" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Message</span><textarea required rows={5} placeholder="How can we help?" className="field" /></label>
          <button className="btn btn-primary h-11 w-full">{sent ? 'Send another message' : 'Send message'}</button>
        </form>
        <div className="card h-fit space-y-5 p-6 text-sm md:col-span-2">
          <p className="font-display text-lg font-semibold">Store details</p>
          <p className="flex gap-3"><PhoneIcon className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><span><span className="block text-muted">Phone</span><a href={`tel:${site.phone.replace(/\D/g, '')}`} className="font-medium text-fg">{site.phone}</a></span></p>
          <p className="flex gap-3"><PinIcon className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><span><span className="block text-muted">Address</span><a href={site.mapsUrl} target="_blank" rel="noreferrer" className="font-medium text-fg hover:text-primary-ink">{site.address}</a></span></p>
          <p className="flex gap-3"><ClockIcon className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><span><span className="block text-muted">Hours</span><span className="font-medium text-fg">{site.hours}</span></span></p>
        </div>
      </div>
    </Shell>
  );
}

export function Privacy() {
  return (
    <Shell pill="Legal" title="Privacy Policy">
      <div className="max-w-3xl space-y-4 text-[15px] leading-relaxed text-muted">
        <p>We collect only what we need to fulfil your orders: your name, contact details, delivery address and order history.</p>
        <p>Your session (including your cart) is stored securely in our database and expires after inactivity. Passwords are hashed and never stored in plain text.</p>
        <p>We never sell your personal data. Contact us any time to request a copy or deletion of your data.</p>
      </div>
    </Shell>
  );
}

export function Terms() {
  return (
    <Shell pill="Legal" title="Terms of Service">
      <div className="max-w-3xl space-y-4 text-[15px] leading-relaxed text-muted">
        <p>Prices are in Philippine Peso (₱) and may change without notice. Orders are confirmed once payment is verified (or upon delivery for COD).</p>
        <p>Quantities in your cart are limited by available stock. Coupons are single-use and may expire.</p>
        <p>Products are covered by their official manufacturer warranty.</p>
      </div>
    </Shell>
  );
}
