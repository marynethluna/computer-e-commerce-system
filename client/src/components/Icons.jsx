// Inline SVG icon set (no icon fonts / CDNs). 24×24 outline icons that inherit currentColor.
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24', 'aria-hidden': true };

export const CartIcon = (p) => (
  <svg {...base} {...p}><path d="M3 3.5h2.2l2.3 11.1a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 1.9-1.4L21 7.5H6.1" /><circle cx="10" cy="20" r="1.1" /><circle cx="17.5" cy="20" r="1.1" /></svg>
);
export const SearchIcon = (p) => (
  <svg {...base} strokeWidth={1.9} {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
);
export const UserIcon = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="8.5" r="3.75" /><path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4" /></svg>
);
export const SunIcon = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" /></svg>
);
export const MoonIcon = (p) => (
  <svg {...base} {...p}><path d="M20.4 14.6A8.5 8.5 0 0 1 9.4 3.6a8.5 8.5 0 1 0 11 11Z" /></svg>
);
export const ArrowRight = (p) => (
  <svg {...base} strokeWidth={1.9} {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const ArrowLong = ArrowRight;
export const ChevronDown = (p) => (
  <svg {...base} strokeWidth={1.9} {...p}><path d="m6 9 6 6 6-6" /></svg>
);
export const ChevronRight = (p) => (
  <svg {...base} strokeWidth={1.9} {...p}><path d="m9 6 6 6-6 6" /></svg>
);
export const BoltIcon = (p) => (
  <svg {...base} {...p}><path d="M13 3 5 13.5h6L10.5 21 19 10.5h-6L13 3Z" /></svg>
);
export const EyeIcon = (p) => (
  <svg {...base} {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" /></svg>
);
export const EyeOffIcon = (p) => (
  <svg {...base} {...p}><path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.4 6.4C3.9 8 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" /></svg>
);
export const ChatIcon = (p) => (
  <svg {...base} {...p}><path d="M20.5 12c0 4.1-3.8 7.5-8.5 7.5-1.3 0-2.5-.2-3.6-.7L3.5 20l1.3-3.6A7 7 0 0 1 3.5 12C3.5 7.9 7.3 4.5 12 4.5s8.5 3.4 8.5 7.5Z" /></svg>
);
export const MenuIcon = (p) => (
  <svg {...base} strokeWidth={1.9} {...p}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
);
export const CloseIcon = (p) => (
  <svg {...base} strokeWidth={1.9} {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const GridIcon = (p) => (
  <svg {...base} {...p}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></svg>
);
export const ShieldIcon = (p) => (
  <svg {...base} {...p}><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z" /><path d="m9 12 2 2 4-4" /></svg>
);
export const TruckIcon = (p) => (
  <svg {...base} {...p}><path d="M3 6.5h11v9H3zM14 9.5h3.6l3.4 3.4v2.6h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17.5" cy="17.5" r="1.8" /></svg>
);
export const StoreIcon = (p) => (
  <svg {...base} {...p}><path d="M4 9.5V20h16V9.5M3 9.5 5 4h14l2 5.5a2.6 2.6 0 0 1-4.5 1.6 2.6 2.6 0 0 1-4.5 0 2.6 2.6 0 0 1-4.5 0A2.6 2.6 0 0 1 3 9.5ZM10 20v-5h4v5" /></svg>
);
export const CheckBadgeIcon = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="m8.5 12 2.4 2.4 4.6-4.8" /></svg>
);
export const CheckIcon = (p) => (
  <svg {...base} strokeWidth={2.2} {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
export const TagIcon = (p) => (
  <svg {...base} {...p}><path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.5 1.5 0 0 1 0 2.1l-6.6 6.6a1.5 1.5 0 0 1-2.1 0l-8.3-8.3Z" /><circle cx="8" cy="8" r="1.4" /></svg>
);
export const BoxIcon = (p) => (
  <svg {...base} {...p}><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></svg>
);
export const WrenchIcon = (p) => (
  <svg {...base} {...p}><path d="M14.7 6.3a4 4 0 0 0 5 5L21 12.6 12.6 21a2.1 2.1 0 0 1-3-3L18 9.7M14.7 6.3 11.5 3.1a4.5 4.5 0 0 0-6 6l3.3 3.2" /></svg>
);
export const CreditCardIcon = (p) => (
  <svg {...base} {...p}><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="M2.5 10h19M6.5 15h3" /></svg>
);
export const PhoneIcon = (p) => (
  <svg {...base} {...p}><path d="M5 3.5h3.2l1.6 4-2 1.3a10.5 10.5 0 0 0 5.4 5.4l1.3-2 4 1.6V17a2 2 0 0 1-2 2A15.5 15.5 0 0 1 3 5.5a2 2 0 0 1 2-2Z" /></svg>
);
export const PinIcon = (p) => (
  <svg {...base} {...p}><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></svg>
);
export const ClockIcon = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
);
export const LogoutIcon = (p) => (
  <svg {...base} {...p}><path d="M15 4.5h3a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-3M10 16.5 14.5 12 10 7.5M14.5 12H4" /></svg>
);
export const OrdersIcon = (p) => (
  <svg {...base} {...p}><path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2v-17Z" /><path d="M9 8h6M9 11.5h6M9 15h3" /></svg>
);
export const TrashIcon = (p) => (
  <svg {...base} {...p}><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7" /></svg>
);
export const AlertIcon = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.8v5M12 16.2v.1" /></svg>
);
export const CashIcon = (p) => (
  <svg {...base} {...p}><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5v5M18 9.5v5" /></svg>
);
export const PlusIcon = (p) => (
  <svg {...base} strokeWidth={1.9} {...p}><path d="M12 5v14M5 12h14" /></svg>
);
export const MinusIcon = (p) => (
  <svg {...base} strokeWidth={1.9} {...p}><path d="M5 12h14" /></svg>
);

export const SocialIcon = ({ name, ...p }) =>
  name === 'facebook' ? (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}><path d="M24 12.07C24 5.44 18.63.07 12 .07S0 5.44 0 12.07c0 5.99 4.39 10.95 10.13 11.85v-8.38H7.08v-3.47h3.05V9.43c0-3.01 1.79-4.67 4.53-4.67 1.31 0 2.69.24 2.69.24v2.95h-1.52c-1.49 0-1.95.93-1.95 1.87v2.25h3.33l-.53 3.47h-2.8v8.38C19.61 23.03 24 18.06 24 12.07Z" /></svg>
  ) : (
    <PinIcon {...p} />
  );

/* Category icons */
export const CategoryIcon = ({ name, ...p }) => {
  switch (name) {
    case 'monitor':
      return <svg {...base} {...p}><rect x="2.5" y="4" width="19" height="12.5" rx="1.8" /><path d="M8.5 20.5h7M12 16.5v4" /></svg>;
    case 'gpu':
      return <svg {...base} {...p}><rect x="2.5" y="6" width="19" height="10" rx="1.5" /><circle cx="9" cy="11" r="2.5" /><circle cx="16" cy="11" r="2.5" /><path d="M5 16v2.5M8 16v2.5M11 16v2.5" /></svg>;
    case 'cpu':
      return <svg {...base} {...p}><rect x="6" y="6" width="12" height="12" rx="1.8" /><rect x="9.5" y="9.5" width="5" height="5" rx="0.8" /><path d="M9 2.5v3M15 2.5v3M9 18.5v3M15 18.5v3M2.5 9h3M2.5 15h3M18.5 9h3M18.5 15h3" /></svg>;
    case 'ram':
      return <svg {...base} {...p}><rect x="2.5" y="7" width="19" height="9" rx="1.4" /><path d="M6.5 10v3M10 10v3M14 10v3M17.5 10v3M5 16v2.5M19 16v2.5M12 16v1.5" /></svg>;
    case 'keyboard':
      return <svg {...base} {...p}><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M6 13.5h.01M9.5 13.5h.01M13 13.5h.01M16.5 13.5h.01M8 15.5h8" /></svg>;
    case 'headset':
      return <svg {...base} {...p}><path d="M4 15v-3a8 8 0 0 1 16 0v3" /><rect x="3" y="14" width="4.5" height="6" rx="1.5" /><rect x="16.5" y="14" width="4.5" height="6" rx="1.5" /><path d="M19 20v.5a2.5 2.5 0 0 1-2.5 2.5H13" /></svg>;
    case 'mouse':
      return <svg {...base} {...p}><rect x="6.5" y="2.5" width="11" height="19" rx="5.5" /><path d="M12 6.5v3.5" /></svg>;
    default:
      return <GridIcon {...p} />;
  }
};

/** Solid star used by ratings (fill follows currentColor). */
export const StarIcon = (p) => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M10 1.6l2.47 5.2 5.66.7-4.17 3.9 1.08 5.6L10 14.25 4.96 17l1.08-5.6L1.87 7.5l5.66-.7L10 1.6z" />
  </svg>
);

/* Admin panel icons */
export const ChartIcon = (p) => (
  <svg {...base} {...p}><path d="M4 20V4M4 20h16" /><path d="m7.5 15 3.5-4 3 2.5L19 8" /></svg>
);
export const BellIcon = (p) => (
  <svg {...base} {...p}><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15Z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></svg>
);
export const UsersIcon = (p) => (
  <svg {...base} {...p}><circle cx="9" cy="8.5" r="3.25" /><path d="M3 19.5c.9-3.2 3.2-4.8 6-4.8s5.1 1.6 6 4.8" /><path d="M15.5 5.6a3.2 3.2 0 0 1 0 6M17.5 14.9c1.8.5 3 1.9 3.5 4.6" /></svg>
);
export const ReturnIcon = (p) => (
  <svg {...base} {...p}><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
);
export const QuestionIcon = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 16.8v.2" /></svg>
);
export const MailIcon = (p) => (
  <svg {...base} {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 7 8.5 6 8.5-6" /></svg>
);
export const EditIcon = (p) => (
  <svg {...base} {...p}><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></svg>
);
export const PowerIcon = (p) => (
  <svg {...base} {...p}><path d="M12 3.5v8" /><path d="M7 6.5a7 7 0 1 0 10 0" /></svg>
);
export const ExternalIcon = (p) => (
  <svg {...base} {...p}><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
);

/** Thumbtack for "pin sidebar". `filled` = pinned state. */
export const PushPinIcon = ({ filled = false, ...p }) => (
  <svg {...base} strokeWidth={1.8} {...p}>
    <path d="M12 17v5" />
    <path fill={filled ? 'currentColor' : 'none'} d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
  </svg>
);
export const ChevronLeftIcon = (p) => (
  <svg {...base} strokeWidth={2} {...p}><path d="M15 6l-6 6 6 6" /></svg>
);
export const ChevronRightIcon = (p) => (
  <svg {...base} strokeWidth={2} {...p}><path d="M9 6l6 6-6 6" /></svg>
);
