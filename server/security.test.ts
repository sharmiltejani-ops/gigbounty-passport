import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCodeDigest,
  decryptGiftCardCode,
  encryptGiftCardCode,
  hashPin,
  isValidPin,
  signSessionToken,
  verifyPin,
  verifySessionToken,
} from './crypto';

test('validates strict 6-digit numerical PINs only', () => {
  assert.equal(isValidPin('123456'), true);
  assert.equal(isValidPin('000987'), true);
  assert.equal(isValidPin('12345'), false);
  assert.equal(isValidPin('1234567'), false);
  assert.equal(isValidPin('12a456'), false);
  assert.equal(isValidPin(''), false);
});

test('hashes PINs with unique random salts and verifies accurately', () => {
  const h1 = hashPin('482910');
  const h2 = hashPin('482910');
  assert.notEqual(h1, h2);
  assert.equal(h1.includes('482910'), false);
  assert.equal(verifyPin('482910', h1), true);
  assert.equal(verifyPin('482911', h1), false);
});

test('encrypts and decrypts real gift card codes via AES-256-GCM and rejects tampering', () => {
  const secret = 'test-vault-encryption-secret-32-chars';
  const actualCode = 'AMZN-REAL-9981-GB26';
  const encrypted = encryptGiftCardCode(actualCode, secret);

  assert.equal(encrypted.includes(actualCode), false);
  assert.equal(decryptGiftCardCode(encrypted, secret), actualCode);

  const tampered = encrypted.slice(0, -4) + 'AAAA';
  assert.throws(() => decryptGiftCardCode(tampered, secret));
});

test('normalizes code digest to prevent duplicate code assignments across spacing/case', () => {
  const secret = 'test-vault-encryption-secret-32-chars';
  const d1 = computeCodeDigest('AMZN-9981-GB', secret);
  const d2 = computeCodeDigest('  amzn-9981-gb ', secret);
  const d3 = computeCodeDigest('AMZN-9982-GB', secret);
  assert.equal(d1, d2);
  assert.notEqual(d1, d3);
});

test('signs, verifies, expires, and scope-isolates HMAC session tokens', () => {
  const secret = 'test-session-secret';
  const baseTime = 1_700_000_000_000;
  const pinToken = signSessionToken(
    { sub: 'uid_alice', email: 'alice@gmail.com', scope: 'pin' },
    secret,
    60_000,
    baseTime,
  );

  const valid = verifySessionToken(pinToken, secret, 'pin', baseTime + 30_000);
  assert.ok(valid);
  assert.equal(valid.sub, 'uid_alice');

  // Wrong scope rejected
  assert.equal(verifySessionToken(pinToken, secret, 'admin', baseTime + 30_000), null);
  // Expired rejected
  assert.equal(verifySessionToken(pinToken, secret, 'pin', baseTime + 61_000), null);
  // Tampered rejected
  assert.equal(verifySessionToken(`${pinToken}x`, secret, 'pin', baseTime + 10_000), null);
});
