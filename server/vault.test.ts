import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { VaultError, VaultService } from './vault';
import type { VerifiedFirebaseUser } from './firebaseVerify';

function createTempVault(initialTime = 1_750_000_000_000) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gigbounty-vault-'));
  const storagePath = path.join(dir, 'vault.json');
  let now = initialTime;

  const vault = new VaultService({
    storagePath,
    encryptionSecret: 'unit-test-aes-secret-key-2026',
    sessionSecret: 'unit-test-hmac-secret-key-2026',
    adminEmails: ['admin@gigbounty.test'],
    now: () => now,
  });

  return {
    vault,
    storagePath,
    advanceTime: (ms: number) => {
      now += ms;
    },
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

const alice: VerifiedFirebaseUser = {
  uid: 'uid_alice_001',
  email: 'alice@gmail.com',
  displayName: 'Alice Mercer',
  emailVerified: true,
};

const bob: VerifiedFirebaseUser = {
  uid: 'uid_bob_002',
  email: 'bob@gmail.com',
  displayName: 'Bob Carter',
  emailVerified: true,
};

test('complete end-to-end user + admin + returning user + security lockout journey', () => {
  const ctx = createTempVault();
  try {
    // 1. NEW USER -> GOOGLE LOGIN -> CREATE PIN -> EMPTY REDEEM PAGE
    const initialStatus = ctx.vault.syncAuthenticatedUser(alice);
    assert.equal(initialStatus.pinSetupCompleted, false);

    // Mismatched PIN setup rejected
    assert.throws(() => ctx.vault.setupUserPin(alice, '123456', '654321'), VaultError);

    // Valid PIN setup succeeds
    const setupRes = ctx.vault.setupUserPin(alice, '492817', '492817');
    assert.equal(setupRes.user.pinSetupCompleted, true);
    assert.ok(setupRes.pinSessionToken);

    // Verify raw PIN is NEVER stored on disk
    const rawDiskAfterPin = fs.readFileSync(ctx.storagePath, 'utf8');
    assert.equal(rawDiskAfterPin.includes('492817'), false);

    // Empty reward page returns ZERO fake/demo cards
    const emptyRewards = ctx.vault.getUserRewards(alice, setupRes.pinSessionToken);
    assert.deepEqual(emptyRewards.giftCards, []);
    assert.deepEqual(emptyRewards.redemptionHistory, []);

    // Cannot bypass PIN verification
    assert.throws(() => ctx.vault.getUserRewards(alice, undefined), (err: unknown) => {
      return err instanceof VaultError && err.statusCode === 403;
    });

    // 2. ADMIN -> ADD REAL GIFT CARD -> ASSIGN TO USER
    const assigned = ctx.vault.assignGiftCard({
      brand: 'Amazon',
      country: 'USA',
      currency: 'USD',
      amount: 10,
      code: 'AMZN-REAL-8842-GB26',
      userEmail: 'alice@gmail.com',
    });
    assert.equal(assigned.giftCard.brand, 'Amazon');
    assert.equal(assigned.giftCard.status, 'assigned');

    // Verify plaintext gift card code is NEVER stored on disk
    const rawDiskAfterAssign = fs.readFileSync(ctx.storagePath, 'utf8');
    assert.equal(rawDiskAfterAssign.includes('AMZN-REAL-8842-GB26'), false);

    // Duplicate code cannot be assigned to another user
    assert.throws(
      () =>
        ctx.vault.assignGiftCard({
          brand: 'Amazon',
          country: 'USA',
          currency: 'USD',
          amount: 10,
          code: 'amzn-real-8842-gb26',
          userEmail: 'bob@gmail.com',
        }),
      (err: unknown) => err instanceof VaultError && err.statusCode === 409,
    );

    // 3. RETURNING USER -> WRONG PIN RATE LIMITING -> LOCKOUT -> RECOVERY -> REVEAL CODE
    for (let attempt = 1; attempt <= 4; attempt++) {
      assert.throws(
        () => ctx.vault.verifyUserPin(alice, '000000'),
        (err: unknown) => err instanceof VaultError && err.statusCode === 401,
      );
    }
    // 5th wrong attempt triggers 15-minute lockout (429)
    assert.throws(
      () => ctx.vault.verifyUserPin(alice, '000000'),
      (err: unknown) => err instanceof VaultError && err.statusCode === 429,
    );

    // Even correct PIN rejected while locked out
    assert.throws(
      () => ctx.vault.verifyUserPin(alice, '492817'),
      (err: unknown) => err instanceof VaultError && err.statusCode === 429,
    );

    // Advance 15 minutes + 1 second -> lockout expires -> correct PIN succeeds
    ctx.advanceTime(15 * 60 * 1000 + 1000);
    const verifyRes = ctx.vault.verifyUserPin(alice, '492817');
    assert.ok(verifyRes.pinSessionToken);

    // View assigned gift card metadata (plaintext code NOT returned in list)
    const rewards = ctx.vault.getUserRewards(alice, verifyRes.pinSessionToken);
    assert.equal(rewards.giftCards.length, 1);
    assert.equal(rewards.giftCards[0].brand, 'Amazon');
    assert.equal('code' in rewards.giftCards[0], false);

    // Bob cannot reveal Alice's gift card even with his own valid PIN session
    const bobSetup = ctx.vault.setupUserPin(bob, '112233', '112233');
    assert.throws(
      () => ctx.vault.revealUserGiftCard(bob, bobSetup.pinSessionToken, assigned.giftCard.giftCardId),
      (err: unknown) => err instanceof VaultError && err.statusCode === 403,
    );

    // Alice reveals her actual code
    const revealed = ctx.vault.revealUserGiftCard(
      alice,
      verifyRes.pinSessionToken,
      assigned.giftCard.giftCardId,
    );
    assert.equal(revealed.code, 'AMZN-REAL-8842-GB26');
    assert.equal(revealed.status, 'redeemed');

    // Redeemed card cannot be deleted by admin; audit trail preserved
    assert.throws(
      () => ctx.vault.removeUnclaimedGiftCard(assigned.giftCard.giftCardId),
      (err: unknown) => err instanceof VaultError && err.statusCode === 409,
    );

    // Unclaimed card CAN be removed by admin
    const unclaimed = ctx.vault.assignGiftCard({
      brand: 'Apple',
      country: 'USA',
      currency: 'USD',
      amount: 25,
      code: 'APPL-UNCLAIMED-5541',
      userEmail: 'bob@gmail.com',
    });
    ctx.vault.removeUnclaimedGiftCard(unclaimed.giftCard.giftCardId);
    const overview = ctx.vault.getAdminOverview();
    assert.equal(overview.giftCards.length, 1);
    assert.equal(overview.redemptionHistory.length, 1);
  } finally {
    ctx.cleanup();
  }
});

test('first-run admin passcode claim locks itself after claim and verifies passcode', () => {
  const ctx = createTempVault();
  try {
    assert.equal(ctx.vault.getAdminBootstrapStatus().canClaimFirstRunAdmin, true);

    const claimed = ctx.vault.claimFirstRunAdminPasscode('SuperSecure2026!', 'admin@gigbounty.test');
    assert.ok(ctx.vault.verifyAdminSessionToken(claimed.adminToken));
    assert.equal(ctx.vault.getAdminBootstrapStatus().canClaimFirstRunAdmin, false);

    // Second claim attempt rejected
    assert.throws(
      () => ctx.vault.claimFirstRunAdminPasscode('AnotherPass999!'),
      (err: unknown) => err instanceof VaultError && err.statusCode === 409,
    );

    // Wrong passcode rejected, right passcode succeeds
    assert.throws(
      () => ctx.vault.verifyAdminPasscodeLogin('WrongPass!'),
      (err: unknown) => err instanceof VaultError && err.statusCode === 401,
    );
    const loggedIn = ctx.vault.verifyAdminPasscodeLogin('SuperSecure2026!');
    assert.ok(ctx.vault.verifyAdminSessionToken(loggedIn.adminToken));
  } finally {
    ctx.cleanup();
  }
});
