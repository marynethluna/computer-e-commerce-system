import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passwordProblem, passwordStrength, isValidEmail, isMobile, PASSWORD_MIN } from '../services/passwordRules.js';

test('only the length is required (8+ characters)', () => {
  assert.equal(PASSWORD_MIN, 8);
  for (const ok of ['Hexora@2026', 'Gpu#Rtx4060', 'hexora2026', 'HEXORA2026', 'abcdefgh', 'password', '12345678', 'correct horse battery']) assert.equal(passwordProblem(ok), '', ok);
  assert.equal(passwordProblem('Ab1!xyz'), 'Password must be at least 8 characters.');
  assert.notEqual(passwordProblem(''), '');
  assert.notEqual(passwordProblem(undefined), '');
  assert.equal(passwordProblem('ññññññññ'), ''); // counts characters, not bytes
});

test('strength meter: Too short → Weak → Medium → Strong', () => {
  const lvl = (p) => passwordStrength(p).label;
  assert.equal(lvl(''), 'Too short');
  assert.equal(lvl('Ab1!'), 'Too short');
  assert.equal(lvl('hexoratk'), 'Weak'); // one kind of character
  assert.equal(lvl('hexora26'), 'Weak'); // two kinds, short
  assert.equal(lvl('password'), 'Weak'); // common
  assert.equal(lvl('Password1'), 'Weak'); // common, even with three kinds of characters
  assert.equal(lvl('12345678'), 'Weak'); // sequence
  assert.equal(lvl('aaaaaaaa'), 'Weak'); // repeated
  assert.equal(lvl('Hexora26'), 'Medium'); // three kinds
  assert.equal(lvl('correcthorsebattery'), 'Medium'); // long lowercase passphrase
  assert.equal(lvl('Hexora@2026'), 'Strong'); // all four kinds, 10+ characters
  assert.equal(lvl('Gpu#Rtx4060'), 'Strong');
  assert.equal(lvl('mechanical keyboard 2026'), 'Strong'); // long passphrase with spaces and digits
  const s = passwordStrength('Hexora26');
  assert.deepEqual([s.checks.lower, s.checks.upper, s.checks.number, s.checks.symbol, s.checks.long], [true, true, true, false, false]);
});

test('email must be well-formed with alphanumerics before @', () => {
  assert.ok(isValidEmail('juan.delacruz@gmail.com'));
  assert.ok(isValidEmail('gamer_99@hexoratech.ph'));
  assert.ok(!isValidEmail('...@gmail.com'));
  assert.ok(!isValidEmail('.juan@gmail.com'));
  assert.ok(!isValidEmail('juan..cruz@gmail.com'));
  assert.ok(!isValidEmail('juan@gmail'));
  assert.ok(!isValidEmail('juan gmail.com'));
});

test('mobile must be 11 digits starting with 09', () => {
  assert.ok(isMobile('09123456789'));
  assert.ok(!isMobile('9123456789'));
  assert.ok(!isMobile('0912345678a'));
  assert.ok(!isMobile('091234567890'));
  assert.ok(!isMobile('+639123456789'));
});
