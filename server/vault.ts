import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminBootstrapStatus,
  GiftCardAdminRecord,
  GiftCardPublic,
  PinStatusResponse,
  RedemptionRecord,
  RevealedGiftCard,
  UserProfile,
} from '../shared/types';
import {
  ADMIN_SESSION_TTL_MS,
  MAX_PIN_ATTEMPTS,
  PIN_LOCKOUT_MS,
  PIN_SESSION_TTL_MS,
  computeCodeDigest,
  decryptGiftCardCode,
  encryptGiftCardCode,
  hashPin,
  hashSecretScrypt,
  isValidPin,
  signSessionToken,
  verifyPin,
  verifySecretScrypt,
  verifySessionToken,
} from './crypto';
import type { VerifiedFirebaseUser } from './firebaseVerify';

interface PinSecurityRecord {
  pinHash: string;
  failedAttempts: number;
  lockedUntil: number | null;
  updatedAt: string;
}

interface StoredGiftCard {
  giftCardId: string;
  brand: string;
  country: string;
  currency: string;
  amount: number;
  encryptedCode: string;
  codeDigest: string;
  assignedUserId: string;
  assignedUserEmail: string;
  imageUrl?: string;
  status: 'assigned' | 'redeemed';
  assignedAt: string;
  expiryDate?: string;
  redeemedAt?: string;
}

interface VaultData {
  users: Record<string, UserProfile>;
  pins: Record<string, PinSecurityRecord>;
  giftCards: Record<string, StoredGiftCard>;
  redemptionHistory: RedemptionRecord[];
  claimedAdminPasscodeHash: string | null;
}

export class VaultError extends Error {
  statusCode: number;
  details?: Record<string, unknown>;

  constructor(statusCode: number, message: string, details?: Record<string, unknown>) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export interface VaultOptions {
  storagePath: string;
  encryptionSecret: string;
  sessionSecret: string;
  adminEmails: string[];
  adminPasscodeEnv?: string;
  now?: () => number;
}

export interface AssignGiftCardInput {
  brand: string;
  country: string;
  currency: string;
  amount: number;
  code: string;
  userEmail: string;
  userId?: string;
  imageUrl?: string;
  expiryDate?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function sanitizeImageUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('data:image/png;base64,') || trimmed.startsWith('data:image/jpeg;base64,') || trimmed.startsWith('data:image/webp;base64,')) {
    if (trimmed.length > 750_000) {
      throw new VaultError(400, 'Uploaded gift card image must be under 500 KB.');
    }
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  throw new VaultError(400, 'Gift card image must be an uploaded PNG/JPEG/WebP image or a valid https:// URL.');
}

export class VaultService {
  private readonly storagePath: string;
  private readonly encryptionSecret: string;
  private readonly sessionSecret: string;
  private readonly adminEmails: Set<string>;
  private readonly adminPasscodeEnv: string;
  private readonly now: () => number;
  private data: VaultData;

  constructor(options: VaultOptions) {
    this.storagePath = options.storagePath;
    this.encryptionSecret = options.encryptionSecret;
    this.sessionSecret = options.sessionSecret;
    this.adminEmails = new Set(
      options.adminEmails
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    );
    this.adminPasscodeEnv = (options.adminPasscodeEnv || '').trim();
    this.now = options.now || (() => Date.now());
    this.data = this.load();
  }

  private load(): VaultData {
    try {
      if (fs.existsSync(this.storagePath)) {
        const raw = fs.readFileSync(this.storagePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<VaultData>;
        return {
          users: parsed.users || {},
          pins: parsed.pins || {},
          giftCards: parsed.giftCards || {},
          redemptionHistory: Array.isArray(parsed.redemptionHistory) ? parsed.redemptionHistory : [],
          claimedAdminPasscodeHash: parsed.claimedAdminPasscodeHash || null,
        };
      }
    } catch {
      // fall through to clean empty state
    }
    return {
      users: {},
      pins: {},
      giftCards: {},
      redemptionHistory: [],
      claimedAdminPasscodeHash: null,
    };
  }

  private persist(): void {
    const dir = path.dirname(this.storagePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tempPath = `${this.storagePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(this.data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tempPath, this.storagePath);
  }

  isEmailAdmin(email: string): boolean {
    const normalized = email.trim().toLowerCase();
    if (this.adminEmails.has(normalized)) return true;
    const existing = Object.values(this.data.users).find((u) => u.email.toLowerCase() === normalized);
    return existing?.role === 'admin';
  }

  getAdminBootstrapStatus(): AdminBootstrapStatus {
    const adminConfiguredViaEnv = this.adminPasscodeEnv.length > 0;
    const adminPasscodeClaimed = Boolean(this.data.claimedAdminPasscodeHash);
    return {
      adminConfiguredViaEnv,
      adminPasscodeClaimed,
      canClaimFirstRunAdmin: !adminConfiguredViaEnv && !adminPasscodeClaimed,
      googleAdminEmailsConfigured: this.adminEmails.size > 0,
    };
  }

  claimFirstRunAdminPasscode(passcode: string, adminEmail?: string): { adminToken: string; email: string } {
    if (this.adminPasscodeEnv.length > 0) {
      throw new VaultError(409, 'An administrator passcode is already configured via server environment.');
    }
    if (this.data.claimedAdminPasscodeHash) {
      throw new VaultError(409, 'Administrator passcode has already been claimed.');
    }
    if (typeof passcode !== 'string' || passcode.trim().length < 8) {
      throw new VaultError(400, 'Administrator passcode must be at least 8 characters.');
    }
    const email = (adminEmail && EMAIL_REGEX.test(adminEmail.trim())
      ? adminEmail.trim().toLowerCase()
      : Array.from(this.adminEmails)[0] || 'admin@gigbounty.local');

    this.data.claimedAdminPasscodeHash = hashSecretScrypt(passcode.trim());
    this.persist();

    const adminToken = signSessionToken(
      { sub: `admin:${email}`, email, scope: 'admin' },
      this.sessionSecret,
      ADMIN_SESSION_TTL_MS,
      this.now(),
    );
    return { adminToken, email };
  }

  verifyAdminPasscodeLogin(passcode: string): { adminToken: string; email: string } {
    if (typeof passcode !== 'string' || !passcode.trim()) {
      throw new VaultError(400, 'Passcode is required.');
    }
    const candidate = passcode.trim();
    let valid = false;

    if (this.adminPasscodeEnv.length > 0) {
      const a = Buffer.from(candidate, 'utf8');
      const b = Buffer.from(this.adminPasscodeEnv, 'utf8');
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (this.data.claimedAdminPasscodeHash) {
      valid = verifySecretScrypt(candidate, this.data.claimedAdminPasscodeHash);
    } else {
      throw new VaultError(403, 'Administrator passcode has not been configured yet.');
    }

    if (!valid) {
      throw new VaultError(401, 'Invalid administrator passcode.');
    }

    const email = Array.from(this.adminEmails)[0] || 'admin@gigbounty.local';
    const adminToken = signSessionToken(
      { sub: `admin:${email}`, email, scope: 'admin' },
      this.sessionSecret,
      ADMIN_SESSION_TTL_MS,
      this.now(),
    );
    return { adminToken, email };
  }

  verifyAdminSessionToken(token: string): { sub: string; email: string } | null {
    const payload = verifySessionToken(token, this.sessionSecret, 'admin', this.now());
    if (!payload) return null;
    return { sub: payload.sub, email: payload.email };
  }

  syncAuthenticatedUser(authUser: VerifiedFirebaseUser): PinStatusResponse {
    const normalizedEmail = authUser.email.toLowerCase();
    const existing = this.data.users[authUser.uid];
    const hasPin = Boolean(this.data.pins[authUser.uid]?.pinHash);
    const isAdmin = this.isEmailAdmin(normalizedEmail) || existing?.role === 'admin';

    const profile: UserProfile = {
      uid: authUser.uid,
      email: normalizedEmail,
      displayName: authUser.displayName || existing?.displayName || normalizedEmail.split('@')[0],
      photoURL: authUser.photoURL || existing?.photoURL,
      pinSetupCompleted: hasPin,
      role: isAdmin ? 'admin' : 'user',
      createdAt: existing?.createdAt || new Date(this.now()).toISOString(),
    };

    this.data.users[authUser.uid] = profile;

    // Auto-link any gift cards pre-assigned to this Google email
    let linkedCards = false;
    for (const card of Object.values(this.data.giftCards)) {
      if (card.assignedUserEmail.toLowerCase() === normalizedEmail && !card.assignedUserId) {
        card.assignedUserId = authUser.uid;
        linkedCards = true;
      }
    }

    if (!existing || linkedCards || existing.pinSetupCompleted !== profile.pinSetupCompleted || existing.role !== profile.role) {
      this.persist();
    }

    return this.getPinStatusForUid(authUser.uid);
  }

  getPinStatusForUid(uid: string): PinStatusResponse {
    const user = this.data.users[uid];
    if (!user) {
      throw new VaultError(404, 'User profile not found.');
    }
    const pinRec = this.data.pins[uid];
    const nowMs = this.now();
    const lockedUntil = pinRec?.lockedUntil ?? null;
    const isLocked = Boolean(lockedUntil && lockedUntil > nowMs);
    const lockoutRemainingSeconds = isLocked && lockedUntil ? Math.ceil((lockedUntil - nowMs) / 1000) : 0;
    const failedAttempts = isLocked ? MAX_PIN_ATTEMPTS : (lockedUntil && lockedUntil <= nowMs ? 0 : (pinRec?.failedAttempts || 0));

    return {
      user,
      pinSetupCompleted: Boolean(pinRec?.pinHash),
      isLocked,
      lockoutRemainingSeconds,
      attemptsRemaining: Math.max(0, MAX_PIN_ATTEMPTS - failedAttempts),
    };
  }

  setupUserPin(
    authUser: VerifiedFirebaseUser,
    pin: string,
    confirmPin: string,
  ): { pinSessionToken: string; user: UserProfile } {
    this.syncAuthenticatedUser(authUser);

    if (this.data.pins[authUser.uid]?.pinHash) {
      throw new VaultError(409, 'A passport PIN has already been created for this account.');
    }
    if (!isValidPin(pin)) {
      throw new VaultError(400, 'PIN must be exactly 6 numerical digits.');
    }
    if (pin !== confirmPin) {
      throw new VaultError(400, 'PIN entries do not match. Please re-enter the same 6-digit PIN.');
    }

    const nowIso = new Date(this.now()).toISOString();
    this.data.pins[authUser.uid] = {
      pinHash: hashPin(pin),
      failedAttempts: 0,
      lockedUntil: null,
      updatedAt: nowIso,
    };
    this.data.users[authUser.uid] = {
      ...this.data.users[authUser.uid],
      pinSetupCompleted: true,
    };
    this.persist();

    const pinSessionToken = signSessionToken(
      { sub: authUser.uid, email: authUser.email.toLowerCase(), scope: 'pin' },
      this.sessionSecret,
      PIN_SESSION_TTL_MS,
      this.now(),
    );

    return { pinSessionToken, user: this.data.users[authUser.uid] };
  }

  verifyUserPin(
    authUser: VerifiedFirebaseUser,
    pin: string,
  ): { pinSessionToken: string; user: UserProfile } {
    this.syncAuthenticatedUser(authUser);
    const pinRec = this.data.pins[authUser.uid];
    if (!pinRec || !pinRec.pinHash) {
      throw new VaultError(400, 'No passport PIN is set up for this account yet.');
    }

    const nowMs = this.now();
    if (pinRec.lockedUntil && pinRec.lockedUntil > nowMs) {
      const retryAfterSeconds = Math.ceil((pinRec.lockedUntil - nowMs) / 1000);
      throw new VaultError(
        429,
        `Too many incorrect PIN attempts. Passport locked for ${Math.ceil(retryAfterSeconds / 60)} minute(s).`,
        { lockoutRemainingSeconds: retryAfterSeconds, isLocked: true },
      );
    }

    // Clear expired lockout counter
    if (pinRec.lockedUntil && pinRec.lockedUntil <= nowMs) {
      pinRec.failedAttempts = 0;
      pinRec.lockedUntil = null;
    }

    if (!isValidPin(pin) || !verifyPin(pin, pinRec.pinHash)) {
      pinRec.failedAttempts += 1;
      if (pinRec.failedAttempts >= MAX_PIN_ATTEMPTS) {
        pinRec.lockedUntil = nowMs + PIN_LOCKOUT_MS;
        this.persist();
        const retryAfterSeconds = Math.ceil(PIN_LOCKOUT_MS / 1000);
        throw new VaultError(
          429,
          'Too many incorrect PIN attempts. Your passport is temporarily locked for 15 minutes.',
          { lockoutRemainingSeconds: retryAfterSeconds, isLocked: true, attemptsRemaining: 0 },
        );
      }
      this.persist();
      const remaining = MAX_PIN_ATTEMPTS - pinRec.failedAttempts;
      throw new VaultError(
        401,
        `Incorrect PIN. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before temporary lockout.`,
        { attemptsRemaining: remaining, isLocked: false },
      );
    }

    pinRec.failedAttempts = 0;
    pinRec.lockedUntil = null;
    this.persist();

    const pinSessionToken = signSessionToken(
      { sub: authUser.uid, email: authUser.email.toLowerCase(), scope: 'pin' },
      this.sessionSecret,
      PIN_SESSION_TTL_MS,
      this.now(),
    );

    return { pinSessionToken, user: this.data.users[authUser.uid] };
  }

  requirePinSession(uid: string, pinSessionToken: string | undefined): void {
    if (!pinSessionToken) {
      throw new VaultError(403, 'PIN verification is required before accessing rewards.');
    }
    const payload = verifySessionToken(pinSessionToken, this.sessionSecret, 'pin', this.now());
    if (!payload || payload.sub !== uid) {
      throw new VaultError(403, 'PIN session is invalid or expired. Please verify your 6-digit PIN again.');
    }
  }

  private toPublicCard(card: StoredGiftCard): GiftCardPublic {
    return {
      giftCardId: card.giftCardId,
      brand: card.brand,
      country: card.country,
      currency: card.currency,
      amount: card.amount,
      assignedUserId: card.assignedUserId,
      assignedUserEmail: card.assignedUserEmail,
      imageUrl: card.imageUrl,
      status: card.status,
      assignedAt: card.assignedAt,
      expiryDate: card.expiryDate,
      redeemedAt: card.redeemedAt,
    };
  }

  private isCardOwnedByUser(card: StoredGiftCard, authUser: VerifiedFirebaseUser): boolean {
    const emailMatch = card.assignedUserEmail.toLowerCase() === authUser.email.toLowerCase();
    const uidMatch = Boolean(card.assignedUserId) && card.assignedUserId === authUser.uid;
    return uidMatch || emailMatch;
  }

  getUserRewards(authUser: VerifiedFirebaseUser, pinSessionToken: string | undefined): {
    giftCards: GiftCardPublic[];
    redemptionHistory: RedemptionRecord[];
  } {
    this.syncAuthenticatedUser(authUser);
    this.requirePinSession(authUser.uid, pinSessionToken);

    const giftCards = Object.values(this.data.giftCards)
      .filter((card) => this.isCardOwnedByUser(card, authUser))
      .sort((a, b) => b.assignedAt.localeCompare(a.assignedAt))
      .map((card) => this.toPublicCard(card));

    const redemptionHistory = this.data.redemptionHistory
      .filter(
        (rec) =>
          rec.userId === authUser.uid ||
          rec.userEmail.toLowerCase() === authUser.email.toLowerCase(),
      )
      .sort((a, b) => b.redeemedAt.localeCompare(a.redeemedAt));

    return { giftCards, redemptionHistory };
  }

  revealUserGiftCard(
    authUser: VerifiedFirebaseUser,
    pinSessionToken: string | undefined,
    giftCardId: string,
  ): RevealedGiftCard {
    this.syncAuthenticatedUser(authUser);
    this.requirePinSession(authUser.uid, pinSessionToken);

    const card = this.data.giftCards[giftCardId];
    if (!card) {
      throw new VaultError(404, 'Gift card not found.');
    }
    if (!this.isCardOwnedByUser(card, authUser)) {
      throw new VaultError(403, 'You are not authorized to access this gift card.');
    }

    const code = decryptGiftCardCode(card.encryptedCode, this.encryptionSecret);
    const nowIso = new Date(this.now()).toISOString();

    if (card.status !== 'redeemed') {
      card.status = 'redeemed';
      card.redeemedAt = nowIso;
      if (!card.assignedUserId) {
        card.assignedUserId = authUser.uid;
      }

      const redemption: RedemptionRecord = {
        redemptionId: `rdm_${crypto.randomBytes(8).toString('hex')}`,
        userId: authUser.uid,
        userEmail: authUser.email.toLowerCase(),
        giftCardId: card.giftCardId,
        brand: card.brand,
        amount: card.amount,
        currency: card.currency,
        redeemedAt: nowIso,
        status: 'revealed',
      };
      this.data.redemptionHistory.unshift(redemption);
      this.persist();
    }

    return {
      giftCardId: card.giftCardId,
      brand: card.brand,
      country: card.country,
      currency: card.currency,
      amount: card.amount,
      code,
      redeemedAt: card.redeemedAt || nowIso,
      status: 'redeemed',
    };
  }

  // ==================== ADMIN OPERATIONS ====================

  assignGiftCard(input: AssignGiftCardInput): {
    giftCard: GiftCardAdminRecord;
    encryptedCode: string;
  } {
    const brand = (input.brand || '').trim();
    const country = (input.country || '').trim();
    const currency = (input.currency || '').trim().toUpperCase();
    const code = (input.code || '').trim();
    const userEmail = (input.userEmail || '').trim().toLowerCase();
    const amount = Number(input.amount);

    if (!brand || brand.length > 80) {
      throw new VaultError(400, 'Please enter a valid gift card brand.');
    }
    if (!country || country.length > 64) {
      throw new VaultError(400, 'Please select a country.');
    }
    if (!currency || currency.length > 12) {
      throw new VaultError(400, 'Please select a currency.');
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000) {
      throw new VaultError(400, 'Gift card amount must be a valid positive number.');
    }
    if (!code || code.length < 4 || code.length > 160) {
      throw new VaultError(400, 'Please enter the actual gift card redeem code (minimum 4 characters).');
    }
    if (!EMAIL_REGEX.test(userEmail)) {
      throw new VaultError(400, 'Please enter a valid recipient Google email address.');
    }

    const codeDigest = computeCodeDigest(code, this.encryptionSecret);
    const duplicate = Object.values(this.data.giftCards).find((c) => c.codeDigest === codeDigest);
    if (duplicate) {
      throw new VaultError(
        409,
        'This exact gift card code has already been assigned. Each redeem code can only be assigned to one user.',
      );
    }

    const imageUrl = sanitizeImageUrl(input.imageUrl);
    const expiryDate = input.expiryDate?.trim() || undefined;

    // Match userId either from explicit input or known user with that Google email
    const matchedUser = Object.values(this.data.users).find((u) => u.email.toLowerCase() === userEmail);
    const assignedUserId = (input.userId || '').trim() || matchedUser?.uid || '';

    const giftCardId = `gc_${crypto.randomBytes(8).toString('hex')}`;
    const encryptedCode = encryptGiftCardCode(code, this.encryptionSecret);
    const assignedAt = new Date(this.now()).toISOString();

    const stored: StoredGiftCard = {
      giftCardId,
      brand,
      country,
      currency,
      amount,
      encryptedCode,
      codeDigest,
      assignedUserId,
      assignedUserEmail: userEmail,
      imageUrl,
      status: 'assigned',
      assignedAt,
      expiryDate,
    };

    this.data.giftCards[giftCardId] = stored;
    this.persist();

    return {
      giftCard: {
        ...this.toPublicCard(stored),
        encryptedCodePreview: `AES-256-GCM · ${codeDigest.slice(0, 10).toUpperCase()}`,
      },
      encryptedCode,
    };
  }

  removeUnclaimedGiftCard(giftCardId: string): void {
    const card = this.data.giftCards[giftCardId];
    if (!card) {
      throw new VaultError(404, 'Gift card not found.');
    }
    if (card.status === 'redeemed') {
      throw new VaultError(409, 'Redeemed gift cards cannot be deleted so the audit trail remains intact.');
    }
    delete this.data.giftCards[giftCardId];
    this.persist();
  }

  getAdminOverview(searchEmail?: string): {
    giftCards: GiftCardAdminRecord[];
    users: Array<UserProfile & { assignedCount: number; redeemedCount: number }>;
    redemptionHistory: RedemptionRecord[];
    stats: {
      totalUsers: number;
      totalAssigned: number;
      totalRedeemed: number;
      totalValueUsdApprox: number;
    };
  } {
    const query = (searchEmail || '').trim().toLowerCase();

    const allCards = Object.values(this.data.giftCards).sort((a, b) =>
      b.assignedAt.localeCompare(a.assignedAt),
    );

    const filteredCards: GiftCardAdminRecord[] = allCards
      .filter((c) => !query || c.assignedUserEmail.toLowerCase().includes(query) || c.brand.toLowerCase().includes(query))
      .map((c) => ({
        ...this.toPublicCard(c),
        encryptedCodePreview: `AES-256-GCM · ${c.codeDigest.slice(0, 10).toUpperCase()}`,
      }));

    const users = Object.values(this.data.users)
      .filter((u) => !query || u.email.toLowerCase().includes(query) || u.displayName.toLowerCase().includes(query))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((u) => {
        const userCards = allCards.filter(
          (c) => c.assignedUserId === u.uid || c.assignedUserEmail.toLowerCase() === u.email.toLowerCase(),
        );
        return {
          ...u,
          assignedCount: userCards.filter((c) => c.status === 'assigned').length,
          redeemedCount: userCards.filter((c) => c.status === 'redeemed').length,
        };
      });

    const redemptionHistory = this.data.redemptionHistory
      .filter((r) => !query || r.userEmail.toLowerCase().includes(query) || r.brand.toLowerCase().includes(query))
      .sort((a, b) => b.redeemedAt.localeCompare(a.redeemedAt));

    return {
      giftCards: filteredCards,
      users,
      redemptionHistory,
      stats: {
        totalUsers: Object.keys(this.data.users).length,
        totalAssigned: allCards.filter((c) => c.status === 'assigned').length,
        totalRedeemed: allCards.filter((c) => c.status === 'redeemed').length,
        totalValueUsdApprox: allCards.reduce((sum, c) => sum + c.amount, 0),
      },
    };
  }
}
