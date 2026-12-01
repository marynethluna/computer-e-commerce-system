import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../services/deliveryEta.js';

const T = (local) => new Date(`${local}+08:00`); // Manila wall clock
const eta = (local, o = {}) => E.deliveryEta({ now: T(local), province: 'Cavite', city: 'Trece Martires', ...o });
const iso = (d) => new Date(d).toISOString();

test('same-day zone: before 2 PM → today by 8 PM; from 2 PM → tomorrow', () => {
  let e = eta('2026-12-01T09:00');
  assert.equal(e.same_day, true);
  assert.equal(iso(e.by), iso(T('2026-12-01T20:00')));
  e = eta('2026-12-01T13:59:59');
  assert.equal(e.same_day, true, 'one second before the cut-off still counts');
  e = eta('2026-12-01T14:00');
  assert.equal(e.same_day, false);
  assert.equal(e.cutoff_met, false);
  assert.equal(iso(e.by), iso(T('2026-12-02T20:00')));
  assert.equal(E.serviceName(e), 'Next-day');
  e = eta('2026-12-01T23:30');
  assert.equal(iso(e.by), iso(T('2026-12-02T20:00')), 'late evening → tomorrow, not the day after');
  e = eta('2026-12-02T00:10');
  assert.equal(iso(e.by), iso(T('2026-12-02T20:00')), 'just after midnight → same-day again');
});

test('zones: same-day cities, next-day provinces, provincial business days', () => {
  assert.equal(E.deliveryZone('Cavite', 'Dasmarinas'), 'same_day', 'accents are optional');
  assert.equal(E.deliveryZone('cavite', ' general trias '), 'same_day');
  assert.equal(E.deliveryZone('Cavite', 'Bacoor'), 'next_day', 'rest of Cavite');
  assert.equal(E.deliveryZone('Metro Manila', 'Makati'), 'next_day');
  assert.equal(E.deliveryZone('Laguna', 'Calamba'), 'next_day');
  assert.equal(E.deliveryZone('Pampanga', 'Angeles'), 'provincial');
  assert.equal(E.deliveryZone('', ''), 'provincial');
  let e = eta('2026-12-01T10:00', { province: 'Metro Manila', city: 'Makati' });
  assert.equal(iso(e.by), iso(T('2026-12-02T20:00')));
  e = eta('2026-12-01T15:00', { province: 'Metro Manila', city: 'Makati' });
  assert.equal(iso(e.by), iso(T('2026-12-03T20:00')));
  // Friday 10 AM → +2 business days = Tue, +5 = Fri (weekend skipped)
  e = eta('2026-12-04T10:00', { province: 'Pampanga', city: 'Angeles' });
  assert.equal(iso(e.from), iso(T('2026-12-08T09:00')));
  assert.equal(iso(e.by), iso(T('2026-12-11T20:00')));
  assert.equal(E.etaText(e, T('2026-12-04T10:00')), 'Tue, Dec 8 – Fri, Dec 11');
});

test('preferred time slots', () => {
  assert.deepEqual(E.slotHours('12:00 NN – 3:00 PM'), [12, 15]);
  assert.deepEqual(E.slotHours('9:00 AM – 12:00 NN'), [9, 12]);
  assert.equal(E.slotHours('Anytime'), null);
  let e = eta('2026-12-01T10:00', { slot: '3:00 PM – 6:00 PM' });
  assert.equal(iso(e.by), iso(T('2026-12-01T18:00')), 'slot end replaces 8 PM');
  e = eta('2026-12-01T11:00', { slot: '9:00 AM – 12:00 NN' });
  assert.equal(e.same_day, false, 'a slot that has (almost) passed moves to tomorrow');
  assert.equal(iso(e.by), iso(T('2026-12-02T12:00')));
  assert.equal(E.slotReachableToday('9:00 AM – 12:00 NN', T('2026-12-01T09:30')), true);
  assert.equal(E.slotReachableToday('9:00 AM – 12:00 NN', T('2026-12-01T10:30')), false);
  assert.equal(E.slotReachableToday('Anytime', T('2026-12-01T19:30')), true);
});

test('store pick-up', () => {
  let e = E.deliveryEta({ now: T('2026-12-01T13:05'), method: 'pickup' });
  assert.equal(iso(e.by), iso(T('2026-12-01T14:15')), '≤ 60 min, rounded up to the quarter hour');
  e = E.deliveryEta({ now: T('2026-12-01T07:00'), method: 'pickup' });
  assert.equal(iso(e.by), iso(T('2026-12-01T10:00')), 'before opening → an hour after opening');
  e = E.deliveryEta({ now: T('2026-12-01T18:30'), method: 'pickup' });
  assert.equal(iso(e.by), iso(T('2026-12-02T10:00')), 'after 6 PM → tomorrow 10 AM');
  assert.equal(E.etaText(e, T('2026-12-01T18:30')), 'Ready tomorrow, Dec 2 by 10:00 AM');
});

test('wording + countdown', () => {
  const now = T('2026-12-01T11:30');
  assert.equal(E.msUntilCutoff(now), 150 * 60e3);
  assert.equal(E.msUntilCutoff(T('2026-12-01T14:01')), 0);
  assert.equal(E.etaText(eta('2026-12-01T11:30'), now), 'Today by 8:00 PM');
  assert.equal(E.etaText(eta('2026-12-01T15:00'), T('2026-12-01T15:00')), 'Tomorrow, Dec 2 by 8:00 PM');
  assert.equal(E.serviceName(eta('2026-12-01T11:30')), 'Same-day');
});

test('storefront copy (client/src/lib/deliveryEta.js) is identical to the server rules', () => {
  const server = readFileSync(new URL('../services/deliveryEta.js', import.meta.url), 'utf8');
  let client;
  try {
    client = readFileSync(new URL('../../client/src/lib/deliveryEta.js', import.meta.url), 'utf8');
  } catch {
    return; // server deployed on its own – nothing to compare
  }
  assert.equal(client, server, 'copy server/services/deliveryEta.js over client/src/lib/deliveryEta.js');
});
