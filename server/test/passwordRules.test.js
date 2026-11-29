import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passwordProblem, isValidEmail, isMobile } from '../services/passwordRules.js';

test('strong password passes', () => {
  assert.equal(passwordProblem('Hexora@2026'), '');
  assert.equal(passwordProblem('Gpu#Rtx4060'), '');
});

test('weak passwords list every missing rule', () => {
  assert.match(passwordProblem('Ab1!'), /at least 8 characters/);
  assert.match(passwordProblem('hexora@2026'), /uppercase/);
  assert.match(passwordProblem('HEXORA@2026'), /lowercase/);
  assert.match(passwordProblem('Hexora@Tech'), /number/);
  assert.match(passwordProblem('Hexora2026'), /special character/);
  assert.notEqual(passwordProblem(''), '');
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
