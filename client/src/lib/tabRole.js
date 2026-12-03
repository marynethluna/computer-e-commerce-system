/**
 * Per-TAB role (sessionStorage is separate for every browser tab).
 *
 * The browser shares one session cookie, so a customer and an admin can be signed in at the same time – in
 * different tabs. What must not happen is opening the admin panel from a tab that is being used as the
 * customer: a tab where the store was used while signed in as a customer becomes a "customer" tab, and every
 * /admin/... address in that tab shows "Access denied". The admin panel is used from its own tab ("admin" tab).
 *
 *   'customer' – set when the store shows a signed-in customer (unless the tab is already an admin tab) and on
 *                customer login; cleared when that customer logs out / is no longer signed in
 *   'admin'    – set when the admin panel is opened with an admin signed in, and on admin login; cleared on admin logout
 *
 * Every API call sends it as X-Tab-Role, so the server also refuses admin API calls made from a customer tab.
 */
const KEY = 'hx_tab_role';
const EVENT = 'hx:tab-role';

export function getTabRole() {
  try {
    return sessionStorage.getItem(KEY) || '';
  } catch {
    return '';
  }
}

export function setTabRole(role) {
  const before = getTabRole();
  try {
    if (role) sessionStorage.setItem(KEY, role);
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage blocked – the server-side session checks still apply */
  }
  // Tell the store (SessionContext) right away – e.g. after an admin login in this tab the store must
  // re-check the session, otherwise /account/... would still open here until a full page reload.
  if (before !== getTabRole()) window.dispatchEvent(new Event(EVENT));
}

/** Subscribe to tab-role changes made in THIS tab. Returns the unsubscribe function. */
export function onTabRoleChange(fn) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
