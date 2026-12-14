import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessSpread,
  formatCurrencyAmount,
  getNextAccessibleSpread,
  resolvePostAuthSpread,
} from './passportNavigation';

test('enforces strict authentication and PIN gates on passport spreads', () => {
  const guest = { isAuthenticated: false, isPinVerified: false };
  assert.equal(canAccessSpread(0, guest).allowed, true);
  assert.equal(canAccessSpread(1, guest).allowed, true);
  assert.equal(canAccessSpread(2, guest).allowed, false);
  assert.equal(canAccessSpread(3, guest).allowed, false);

  const authedNoPin = { isAuthenticated: true, isPinVerified: false };
  assert.equal(canAccessSpread(2, authedNoPin).allowed, true);
  assert.equal(canAccessSpread(3, authedNoPin).allowed, false);
  assert.equal(canAccessSpread(4, authedNoPin).allowed, false);

  const unlocked = { isAuthenticated: true, isPinVerified: true };
  assert.equal(canAccessSpread(3, unlocked).allowed, true);
  assert.equal(canAccessSpread(4, unlocked).allowed, true);
  assert.equal(canAccessSpread(5, unlocked).allowed, true);
  assert.equal(canAccessSpread(5, authedNoPin).allowed, false);
});

test('prevents stepping past locked spreads with next/prev controls', () => {
  const guest = { isAuthenticated: false, isPinVerified: false };
  const blockedNext = getNextAccessibleSpread(1, 'next', guest);
  assert.equal(blockedNext.target, 1);
  assert.ok(blockedNext.blockedReason);

  const closeFromFirst = getNextAccessibleSpread(1, 'prev', guest);
  assert.equal(closeFromFirst.target, 0);

  const unlocked = { isAuthenticated: true, isPinVerified: true };
  assert.equal(getNextAccessibleSpread(4, 'next', unlocked).target, 5);
  assert.equal(getNextAccessibleSpread(5, 'prev', unlocked).target, 4);

  assert.equal(resolvePostAuthSpread(guest), 1);
  assert.equal(resolvePostAuthSpread({ isAuthenticated: true, isPinVerified: false }), 2);
  assert.equal(resolvePostAuthSpread({ isAuthenticated: true, isPinVerified: true }), 3);
});

test('formats gift card amounts cleanly with currency symbols', () => {
  assert.equal(formatCurrencyAmount(10, 'USD'), '$10');
  assert.equal(formatCurrencyAmount(25.5, 'USD'), '$25.50');
});
