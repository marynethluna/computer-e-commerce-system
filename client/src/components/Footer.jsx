import { Link } from 'react-router-dom';
import Logo from './Logo';
import { site } from '../config/site';
import { SocialIcon, PhoneIcon, PinIcon, ClockIcon } from './Icons';

// Only the essentials: where to shop, where to get help, and the legal pages.
const GROUPS = [
  { title: 'Shop', links: [
    { to: '/products', label: 'All Products' },
    { to: '/category/gpu', label: 'Graphics Cards' },
    { to: '/category/cpu', label: 'Processors' },
    { to: '/category/monitor', label: 'Monitors' },
  ] },
  { title: 'Help', links: [
    { to: '/contact', label: 'Contact Us' },
    { to: '/faq', label: 'FAQ' },
    { to: '/account/orders', label: 'Track My Order' },
    { to: '/account/support?section=returns', label: 'Returns & Refunds' },
  ] },
  { title: 'Company', links: [
    { to: '/about', label: 'About Us' },
    { to: '/privacy', label: 'Privacy Policy' },
    { to: '/terms', label: 'Terms of Service' },
  ] },
];

const linkCls = 'text-sm text-silver/80 transition-colors hover:text-white';

/** Footer is Midnight Black in both themes (brand anchor), with silver text and electric-blue accents. */
export default function Footer({ reserveChatSpace = false }) {
  return (
    <footer className="mt-16 bg-footer text-silver">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-12">
        <div className="sm:col-span-2 lg:col-span-3">
          <Logo tone="dark" className="h-10" />
          <p className="mt-4 font-display text-lg font-medium text-white">{site.tagline}</p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-silver/70">
            Premium PC components, peripherals and technology essentials — genuine, warranty-backed and delivered fast.
          </p>
          <div className="mt-5 flex items-center gap-2">
            {site.social.map((s) => (
              <a
                key={s.label}
                href={s.href}
                target="_blank"
                rel="noreferrer"
                aria-label={s.label}
                title={s.label}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-silver transition-colors hover:border-electric/50 hover:text-electric"
              >
                <SocialIcon name={s.icon} className="h-4 w-4" />
              </a>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 sm:col-span-2 sm:grid-cols-3 lg:col-span-5">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <h2 className="mb-4 font-sans text-xs font-semibold uppercase tracking-[0.14em] text-white">{g.title}</h2>
              <ul className="space-y-2.5">
                {g.links.map((l) => <li key={l.to}><Link to={l.to} className={linkCls}>{l.label}</Link></li>)}
              </ul>
            </div>
          ))}
        </div>

        <div className="sm:col-span-2 lg:col-span-4">
          <h2 className="mb-4 font-sans text-xs font-semibold uppercase tracking-[0.14em] text-white">Visit or call us</h2>
          <ul className="space-y-3 text-sm text-silver/80">
            <li className="flex gap-3"><PhoneIcon className="mt-0.5 h-4 w-4 shrink-0 text-electric" /><a href={site.phoneHref} className="hover:text-white">{site.phone}</a></li>
            <li className="flex gap-3"><PinIcon className="mt-0.5 h-4 w-4 shrink-0 text-electric" /><a href={site.mapsUrl} target="_blank" rel="noreferrer" className="hover:text-white">{site.address}</a></li>
            <li className="flex gap-3"><ClockIcon className="mt-0.5 h-4 w-4 shrink-0 text-electric" />{site.hours}</li>
          </ul>
          <p className="mb-3 mt-7 text-xs font-semibold uppercase tracking-[0.14em] text-white">We accept</p>
          <div className="flex flex-wrap items-center gap-2">
            {['gcash.png', 'maya.png', 'BDO.png', 'visa.png', 'mastercard.png'].map((f) => (
              <span key={f} className="flex h-8 w-14 items-center justify-center rounded-md bg-white px-1.5">
                <img src={`/images/products/${f}`} alt={f.split('.')[0]} className="max-h-5 w-auto object-contain" />
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className={`container-page flex flex-col gap-2 py-5 text-xs text-silver/60 sm:flex-row sm:items-center sm:justify-between ${reserveChatSpace ? 'pb-24 sm:pb-5 md:pr-48' : ''}`}>
          <span>© {site.year} {site.name}. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}
