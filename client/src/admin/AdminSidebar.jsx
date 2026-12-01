import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import Logo from '../components/Logo';
import { CloseIcon, ExternalIcon, PushPinIcon } from '../components/Icons';

const PIN_KEY = 'hx-admin-sidebar-pinned';
const OPEN_DELAY = 60; // ms – ignores the cursor merely brushing across the rail
const CLOSE_DELAY = 120; // ms – tolerates tiny exits at the edge without flicker

/**
 * Sidebar state for the admin shell.
 *   expanded = pinned || hovered || keyboard focus inside
 *   mode     = 'pinned'  → expanded and pushes the page (main column gets the full width as padding)
 *              'overlay' → expanded on hover/focus and floats over the page
 *              'collapsed' → icon rail
 * Unpinning while the cursor is still inside keeps it open (as an overlay) until the cursor leaves.
 */
export function useAdminSidebar() {
  const [pinned, setPinned] = useState(() => {
    try {
      return localStorage.getItem(PIN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(PIN_KEY, pinned ? '1' : '0');
    } catch {
      /* private mode – pin just won't persist */
    }
  }, [pinned]);
  useEffect(() => {
    return () => clearTimeout(timer.current);
  }, []);

  const schedule = (value, delay) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHovered(value), delay);
  };

  const handlers = {
    // Mouse/pen only: on touch screens a tap should just navigate.
    onPointerEnter: (e) => {
      if (e.pointerType !== 'touch') schedule(true, OPEN_DELAY);
    },
    onPointerLeave: (e) => {
      if (e.pointerType !== 'touch') schedule(false, CLOSE_DELAY);
    },
    // Keyboard users get the same expansion as hover; mouse clicks don't (focus-visible only).
    onFocus: (e) => {
      if (e.target.matches?.(':focus-visible')) setFocused(true);
    },
    onBlur: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
    },
  };

  const togglePin = useCallback(() => setPinned((p) => !p), []);
  const expanded = pinned || hovered || focused;
  const mode = pinned ? 'pinned' : expanded ? 'overlay' : 'collapsed';
  return { pinned, expanded, mode, togglePin, handlers };
}

/**
 * The one admin sidebar, used twice: the fixed desktop rail (variant="rail") and the mobile drawer (variant="drawer").
 * Geometry: rail 72px, icons at a fixed 36px centre line, labels/headings/badges fade with the width.
 */
export default function AdminSidebar({ nav, unread = 0, variant = 'rail', expanded = true, mode = 'pinned', pinned = false, onTogglePin, onClose, handlers = {} }) {
  const isRail = variant === 'rail';
  const open = isRail ? expanded : true;
  return (
    <aside
      className="hx-sidebar h-full"
      data-variant={variant}
      data-expanded={open}
      data-mode={isRail ? mode : 'drawer'}
      aria-label="Admin navigation"
      {...(isRail ? handlers : {})}
    >
      <div className="hx-sidebar__inner flex h-full flex-col">
        {/* Brand row – same height as the page header so their borders line up */}
        <div className="relative flex h-16 shrink-0 items-center border-b border-line">
          <Link to="/admin/dashboard" className="relative ml-[23px] flex h-7 items-center rounded-md" aria-label="HEXORA TECH admin dashboard">
            {/* The hexagon mark always shows; the full lock-up (identical hexagon + wordmark) fades in on top. */}
            <span className="absolute left-0 top-0"><Logo mark className="h-7" linked={false} /></span>
            <span className="hx-fade flex items-center gap-2">
              <Logo className="h-7" linked={false} />
              <span className="hx-sidebar-badge rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">Admin</span>
            </span>
          </Link>
          {isRail ? (
            <button
              type="button"
              onClick={onTogglePin}
              aria-pressed={pinned}
              aria-label={pinned ? 'Unpin sidebar' : 'Pin sidebar open'}
              title={pinned ? 'Unpin sidebar' : 'Pin sidebar open'}
              className="hx-pin hx-fade absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg"
            >
              <PushPinIcon filled={pinned} className="h-[17px] w-[17px]" />
            </button>
          ) : (
            <button type="button" onClick={onClose} className="hx-pin absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg" aria-label="Close menu">
              <CloseIcon className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav aria-label="Admin" className="hx-sidebar__scroll flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-3 py-3">
          {nav.map(([group, items]) => (
            <div key={group}>
              {/* Section title ↔ short divider, same height so the icons never shift vertically */}
              <div className="relative mb-1 h-6">
                <p className="hx-fade absolute inset-y-0 left-0 flex items-center whitespace-nowrap px-[14px] text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">{group}</p>
                <span aria-hidden="true" className="hx-fade-out absolute left-[14px] top-1/2 h-px w-5 bg-line" />
              </div>
              <ul className="space-y-0.5">
                {items.map(([to, label, Icon]) => {
                  const badge = to === '/admin/notifications' && unread > 0;
                  return (
                    <li key={to}>
                      <NavLink to={to} className="hx-nav-item relative flex h-10 items-center gap-3 rounded-lg pl-[14px] pr-3 text-sm font-medium">
                        <span className="relative flex shrink-0">
                          <Icon className="h-5 w-5" />
                          {badge && <span aria-hidden="true" className="hx-sidebar-dot hx-fade-out absolute -right-1 -top-1 h-2 w-2 rounded-full" />}
                        </span>
                        <span className="hx-fade min-w-0 flex-1 truncate whitespace-nowrap">{label}</span>
                        {badge && (
                          <span className="hx-fade hx-sidebar-badge rounded-full px-1.5 text-[10px] font-bold leading-[18px]" aria-label={`${unread} unread`}>
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-line px-3 py-2.5">
          <a href="/" target="_blank" rel="noreferrer" className="hx-nav-item relative flex h-10 items-center gap-3 rounded-lg pl-[14px] pr-3 text-sm font-medium">
            <ExternalIcon className="h-5 w-5 shrink-0" />
            <span className="hx-fade flex-1 whitespace-nowrap">View storefront</span>
          </a>
        </div>
      </div>
    </aside>
  );
}
