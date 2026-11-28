import { useState } from 'react';
import { Link } from 'react-router-dom';
import { site } from '../config/site';
import { useToast } from '../context/ToastContext';

const Shell = ({ pill, title, subtitle, children }) => (
  <div className="mx-auto max-w-4xl px-6 py-10">
    <span className="mb-4 inline-block rounded-full bg-mint px-3 py-1 text-[11px] font-semibold tracking-wide text-brand">{pill}</span>
    <h1 className="text-3xl font-black">{title}</h1>
    {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
    <div className="mt-8">{children}</div>
  </div>
);

export function About() {
  return (
    <Shell pill="ABOUT US" title={`About ${site.name}`} subtitle="Genuine gaming gear, delivered with farm-fresh service.">
      <div className="grid gap-4 sm:grid-cols-3">
        {[['🖥️', '30+ curated products', 'Monitors, GPUs, CPUs, RAM and mice from trusted brands.'], ['🛡️', 'Warranty-backed', 'Every item is brand-new and covered by official warranty.'], ['🚚', 'Same-day delivery', 'Order before 2 PM. FREE within Nostalji Subdivision.']].map(([i, t, d]) => (
          <div key={t} className="rounded-xl border border-line-soft bg-white p-5"><p className="text-2xl">{i}</p><p className="mt-2 font-black">{t}</p><p className="mt-1 text-sm text-muted">{d}</p></div>
        ))}
      </div>
      <p className="mt-8 text-sm leading-relaxed text-muted">
        {site.name} started as a small PC-parts shop and now serves gamers across Cavite. This storefront reuses the Luntiang H.A.P.A.G. design system and
        shopping-cart engine — the same selected-item cart, coupons, and delivery-fee rules — while the catalogue comes straight from the JanShop inventory.
      </p>
      <Link to="/products" className="mt-6 inline-flex rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">Browse Products</Link>
    </Shell>
  );
}

const FAQS = [
  ['How is the delivery fee computed?', 'Delivery is a flat ₱50 when at least one item is selected for checkout. It is FREE if your default address is inside Nostalji Subdivision, if you choose store pick-up, or if you apply a free-delivery coupon.'],
  ['Why is my cart subtotal ₱0?', 'Only items you tick in the cart are counted. Use the checkboxes (or Select All) to choose which items to check out — unselected items stay in your cart for later.'],
  ['Do I need an account to add to cart?', 'No. Guests can add to cart; your cart is kept in your session. When you log in, your guest cart is merged into your saved account cart.'],
  ['How do coupons work?', 'Claim a coupon on the home page (login required), then open "Apply Coupon" in your cart. Each claimed coupon can be used once.'],
  ['What payment methods do you accept?', 'Cash on Delivery, GCash, Maya, and bank transfer.'],
];

export function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <Shell pill="FAQ" title="Frequently Asked Questions">
      <div className="space-y-3">
        {FAQS.map(([q, a], i) => (
          <div key={q} className="overflow-hidden rounded-xl border border-line-soft bg-white">
            <button onClick={() => setOpen(open === i ? -1 : i)} className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-black">
              {q}<span className={`text-brand transition-transform ${open === i ? 'rotate-45' : ''}`}>+</span>
            </button>
            {open === i && <p className="px-5 pb-4 text-sm leading-relaxed text-muted">{a}</p>}
          </div>
        ))}
      </div>
    </Shell>
  );
}

export function Contact() {
  const { showToast } = useToast();
  const [sent, setSent] = useState(false);
  return (
    <Shell pill="CONTACT SUPPORT" title="We're here to help" subtitle="Questions about an order, a build, or a bulk quote? Send us a message.">
      <div className="grid gap-6 md:grid-cols-5">
        <form
          onSubmit={(e) => { e.preventDefault(); setSent(true); showToast('Our team will get back to you shortly.', true, 'Message sent'); e.currentTarget.reset(); }}
          className="space-y-3 rounded-xl border border-line-soft bg-white p-5 md:col-span-3"
        >
          <input required placeholder="Your name" className="w-full rounded-xl border border-line px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-leaf/40" />
          <input required type="email" placeholder="Email" className="w-full rounded-xl border border-line px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-leaf/40" />
          <textarea required rows={4} placeholder="How can we help?" className="w-full rounded-xl border border-line px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-leaf/40" />
          <button className="w-full rounded-xl bg-brand py-3 text-sm font-bold text-white hover:bg-brand-dark">{sent ? 'Send another message' : 'Send Message'}</button>
        </form>
        <div className="space-y-3 rounded-xl border border-line-soft bg-white p-5 text-sm md:col-span-2">
          <p>📞 <b>{site.phone}</b></p>
          <p>📍 {site.address}</p>
          <p>🕐 {site.hours}</p>
        </div>
      </div>
    </Shell>
  );
}

export function Privacy() {
  return (
    <Shell pill="LEGAL" title="Privacy Policy">
      <div className="space-y-4 text-sm leading-relaxed text-muted">
        <p>We collect only what we need to fulfil your orders: your name, contact details, delivery address and order history.</p>
        <p>Your session (including your cart) is stored securely in our database and expires after inactivity. Passwords are hashed and never stored in plain text.</p>
        <p>We never sell your personal data. Contact us any time to request a copy or deletion of your data.</p>
      </div>
    </Shell>
  );
}

export function Terms() {
  return (
    <Shell pill="LEGAL" title="Terms of Service">
      <div className="space-y-4 text-sm leading-relaxed text-muted">
        <p>Prices are in Philippine Peso (₱) and may change without notice. Orders are confirmed once payment is verified (or upon delivery for COD).</p>
        <p>Quantities in your cart are limited by available stock. Coupons are single-use and may expire.</p>
        <p>Products are covered by their official manufacturer warranty.</p>
      </div>
    </Shell>
  );
}
