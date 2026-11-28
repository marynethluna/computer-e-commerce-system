// Inline SVG icons (replaces Project B's icon-font CDN – no icon font / CDN).
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24' };

export const CartIcon = (p) => (
  <svg {...base} {...p}><path d="M3 3h2l2.4 11.4a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 1.9-1.4L21 7H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></svg>
);
export const SearchIcon = (p) => (
  <svg {...base} strokeWidth={2} {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
);
export const ArrowRight = (p) => (
  <svg viewBox="0 0 20 20" fill="none" {...p}><path d="M7 4.5L13.5 10L7 15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const ArrowLong = (p) => (
  <svg viewBox="0 0 20 20" fill="none" {...p}><path d="M5 10H15M15 10L10.5 5.5M15 10L10.5 14.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const BoltIcon = (p) => (
  <svg {...base} strokeWidth={2} {...p}><path d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
);
export const EyeIcon = (p) => (
  <svg {...base} strokeWidth={2} {...p}><path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
);
export const EyeOffIcon = (p) => (
  <svg {...base} strokeWidth={2} {...p}><path d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.542-7a10.025 10.025 0 012.132-3.532m3.32-2.454A9.958 9.958 0 0112 5c4.478 0 8.268 2.943 9.542 7a9.973 9.973 0 01-4.132 5.411M14.121 14.121A3 3 0 019.88 9.88M9.879 9.879l4.242 4.242M9.879 9.879L3 3m6.879 6.879L21 21" /></svg>
);
export const ChatIcon = (p) => (
  <svg {...base} strokeWidth={2} {...p}><path d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
);
export const MenuIcon = (p) => (
  <svg {...base} strokeWidth={2} {...p}><path d="M4 6h16M4 12h16M4 18h16" /></svg>
);
export const CloseIcon = (p) => (
  <svg {...base} strokeWidth={2} {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>
);
export const GridIcon = (p) => (
  <svg {...base} {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
);

/* Category icons (replace bi-display / bi-gpu-card / bi-cpu / bi-memory / bi-mouse) */
export const CategoryIcon = ({ name, ...p }) => {
  switch (name) {
    case 'monitor':
      return <svg {...base} {...p}><rect x="2.5" y="4" width="19" height="12.5" rx="2" /><path d="M8 20.5h8M12 16.5v4" /></svg>;
    case 'gpu':
      return <svg {...base} {...p}><rect x="2.5" y="6" width="19" height="10" rx="1.5" /><circle cx="9" cy="11" r="2.6" /><circle cx="16" cy="11" r="2.6" /><path d="M4.5 16v3M7.5 16v3M10.5 16v3" /></svg>;
    case 'cpu':
      return <svg {...base} {...p}><rect x="6" y="6" width="12" height="12" rx="2" /><rect x="9.5" y="9.5" width="5" height="5" rx="1" /><path d="M9 2.5v3M15 2.5v3M9 18.5v3M15 18.5v3M2.5 9h3M2.5 15h3M18.5 9h3M18.5 15h3" /></svg>;
    case 'ram':
      return <svg {...base} {...p}><rect x="2.5" y="7" width="19" height="9" rx="1.5" /><path d="M6 10v3M9.5 10v3M14.5 10v3M18 10v3M5 16v2.5M19 16v2.5M12 16v1.5" /></svg>;
    case 'mouse':
      return <svg {...base} {...p}><rect x="6.5" y="2.5" width="11" height="19" rx="5.5" /><path d="M12 6.5v3.5" /></svg>;
    default:
      return <GridIcon {...p} />;
  }
};
