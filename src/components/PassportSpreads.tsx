import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Gift,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type {
  GiftCardPublic,
  PinStatusResponse,
  RedemptionRecord,
  RevealedGiftCard,
  UserProfile,
} from '../../shared/types';
import { formatCurrencyAmount, formatPassportDate } from '../lib/passportNavigation';
import {
  GigBountyHalftoneG,
  GigBountyLogoImage,
  GoldFoilSeal,
  GoogleMark,
  HelloNameSticker,
  PassportInkStamp,
  PassportRectStamp,
} from './GigBountyMark';

// ==================== SHARED WRAPPED SPREAD BADGE ====================

function SpreadNumberBadge({
  num,
  label,
  inverted = false,
}: {
  num: string;
  label: string;
  inverted?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <span
        className={`inline-flex items-center justify-center rounded-full px-2.5 py-[3px] font-mono text-[10px] font-bold tracking-[0.06em] ${
          inverted ? 'bg-[#f5f2ea] text-[#3348cc]' : 'bg-[#171717] text-[#f5f2ea]'
        }`}
      >
        № {num}
      </span>
      <span
        className={`font-mono text-[10px] font-semibold tracking-[0.18em] uppercase ${
          inverted ? 'text-[#eef2ff]/90' : 'text-[#222222]/78'
        }`}
      >
        {label}
      </span>
    </div>
  );
}

// ==================== SPREAD 1: № 01 YOUR PASSPORT (GOOGLE SIGN-IN) ====================

export function Spread1LeftPage({ user }: { user: UserProfile | null }) {
  const heroTitle = (user?.displayName || 'GIGBOUNTY').toUpperCase();
  const mrzName = heroTitle.replace(/[^A-Z0-9]/g, '<').slice(0, 18).padEnd(18, '<');

  return (
    <div className="h-full flex flex-col justify-between">
      <div>
        <SpreadNumberBadge num="01" label="YOUR PASSPORT" />

        {/* Iconic Image 2 Hero Row: Halftone Blue Geometric G Stamp + Edition Specs */}
        <div className="mt-6 flex items-start gap-5">
          <GigBountyHalftoneG className="w-[152px] h-[152px] sm:w-[172px] sm:h-[172px] shrink-0" />

          <div className="flex-1 min-w-0 pt-1">
            <div className="font-mono text-[9.5px] font-semibold tracking-[0.14em] text-[#2c2c2c]/70 uppercase">
              PASSPORT EDITION
            </div>
            <div className="mt-0.5 font-sans text-[28px] font-bold leading-none text-[#445ee8] tabular-nums">
              2026
            </div>

            <div className="my-3.5 h-px w-full bg-[#1a1a1a]/15" />

            <div className="font-mono text-[9.5px] font-semibold tracking-[0.14em] text-[#2c2c2c]/70 uppercase">
              PROTECTION LAYER
            </div>
            <div className="mt-1 font-sans text-base font-bold leading-tight text-[#171717]">
              Google + PIN
            </div>

            <div className="mt-3 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-[#2c2c2c]/70 uppercase">
              STATUS
            </div>
            <div className="mt-0.5 font-mono text-[11px] font-bold text-[#445ee8]">
              {user ? 'VERIFIED' : 'AWAITING LOGIN'}
            </div>
          </div>
        </div>

        {/* Bold Condensed Holder / Brand Title with Coral Offset Shadow (exact Image 2 typography) */}
        <div className="mt-6">
          <div
            className="font-display text-[48px] sm:text-[56px] font-extrabold leading-[0.94] tracking-[0.02em] text-[#445ee8] uppercase truncate"
            style={{ textShadow: '2.5px 2px 0px #f06d6c' }}
            title={heroTitle}
          >
            {heroTitle}
          </div>
          <p className="mt-2 font-editorial text-[13.5px] text-[#3a3833] leading-snug max-w-[330px]">
            Official GigBounty Reward Passport. Sign in and verify your 6-digit PIN to unseal
            assigned gift card rewards.
          </p>
        </div>
      </div>

      {/* Authentic Machine-Readable Zone (MRZ) Strip at bottom of Page 01 */}
      <div className="mt-5 rounded-[4px] bg-[#e6e1d6]/85 px-3.5 py-2.5 font-mono text-[10px] sm:text-[10.5px] leading-[1.65] tracking-[0.11em] text-[#2e2c28]/80 overflow-hidden select-none">
        <div className="truncate">{`P<GB<<${mrzName}<<REWARD<2026<<<<<<<<<`}</div>
        <div className="truncate">{`GB2026<<PINVAULT<<VERIFIED<<<<<<<<<<<<<<26`}</div>
      </div>
    </div>
  );
}

export function Spread1RightPage({
  user,
  authLoading,
  authError,
  onGoogleSignIn,
  onContinueToPin,
  onSignOut,
}: {
  user: UserProfile | null;
  authLoading: boolean;
  authError: string | null;
  onGoogleSignIn: () => void;
  onContinueToPin: () => void;
  onSignOut: () => void;
}) {
  const passportSteps = [
    { code: 'STEP 1', label: 'GOOGLE', active: !user, done: Boolean(user) },
    { code: 'STEP 2', label: '6-PIN', active: Boolean(user), done: Boolean(user?.pinSetupCompleted) },
    { code: 'STEP 3', label: 'REDEEM', active: false, done: false },
    { code: '2026', label: 'VAULT', active: false, done: false },
  ];

  return (
    <div className="h-full flex flex-col justify-between relative">
      <div className="pt-2">
        {/* Bold Condensed Wrapped Heading (exact Image 2 "YOUR YEAR, STAMPED" scale) */}
        <div className="flex items-center gap-2.5 mb-2.5">
          <GigBountyLogoImage className="w-7 h-7" rounded="rounded-md" />
          <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#445ee8] uppercase">
            GIGBOUNTY REWARD PASSPORT
          </span>
        </div>

        <h1 className="font-display text-[44px] sm:text-[50px] font-extrabold tracking-[0.01em] text-[#171717] leading-[0.94] uppercase">
          WELCOME TO GIGBOUNTY
        </h1>
        <p className="mt-2.5 font-editorial text-[17px] leading-snug text-[#2f2d29]">
          Your rewards journey starts here.
        </p>

        {/* Functional Google Sign-In / Authenticated Card */}
        <div className="mt-5">
          {!user ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={authLoading}
                className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-lg bg-[#171717] hover:bg-[#3850d6] active:scale-[0.99] text-[#f9f6ef] font-semibold text-sm tracking-wide transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-[0_8px_18px_rgba(20,24,38,0.2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#445ee8]"
              >
                <span className="w-7 h-7 rounded-md bg-white flex items-center justify-center shrink-0">
                  <GoogleMark className="w-4 h-4" />
                </span>
                <span className="whitespace-nowrap">
                  {authLoading ? 'Connecting to Google...' : 'Continue with Google'}
                </span>
              </button>

              <p className="font-editorial text-[13px] leading-relaxed text-[#4f4b44]">
                Authenticate with your Google account to verify your identity and set up or enter
                your six-digit security PIN.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="rounded-lg border border-[#171717]/15 bg-white/80 px-4 py-3 shadow-xs">
                <div className="font-mono text-[9.5px] tracking-[0.16em] text-[#445ee8] uppercase font-bold">
                  AUTHENTICATED HOLDER
                </div>
                <div className="mt-1 font-display text-2xl font-bold text-[#171717] leading-tight truncate">
                  {user.displayName}
                </div>
                <div className="font-mono text-[11px] text-[#55504a] truncate">{user.email}</div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onContinueToPin}
                  className="flex-1 px-4 py-3 rounded-lg bg-[#445ee8] hover:bg-[#3348cc] text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                >
                  {user.pinSetupCompleted ? 'Proceed to Enter PIN' : 'Proceed to Create PIN'}
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-3.5 py-3 rounded-lg border border-[#171717]/20 text-[#2a2824] hover:bg-black/5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Switch Account
                </button>
              </div>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] px-3.5 py-2.5 text-xs leading-relaxed text-[#7f1d1d]"
            >
              {authError}
            </div>
          )}
        </div>

        {/* Circular Passport Stamp Row (exact Image 2 month-stamp motif) */}
        <div className="mt-5 grid grid-cols-4 gap-2 pt-2">
          {passportSteps.map((step) => (
            <div key={step.label} className="flex items-center justify-center">
              <div
                className={`w-[58px] h-[58px] rounded-full flex flex-col items-center justify-center text-center leading-none select-none ${
                  step.active
                    ? 'bg-[#445ee8] text-white ring-2 ring-[#f06d6c] ring-offset-2 ring-offset-[#f5f2ea] shadow-xs'
                    : step.done
                      ? 'border-[1.5px] border-[#445ee8] text-[#445ee8]'
                      : 'border border-dashed border-[#171717]/22 text-[#171717]/38'
                }`}
              >
                <span className="font-display text-[13px] font-extrabold tracking-wide">
                  {step.label}
                </span>
                <span className="mt-0.5 font-mono text-[7px] tracking-wider uppercase opacity-80">
                  {step.code}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Right Iconic "HELLO my name is" Sticker (exact Image 2 placement) */}
      <div className="mt-4 flex items-end justify-between">
        <span className="font-mono text-[9.5px] tracking-[0.16em] text-[#55504a]/70 uppercase">
          ENTRY · P.02
        </span>
        <HelloNameSticker
          name={user?.displayName || 'MEMBER'}
          subtitle="GIGBOUNTY · CLASS OF 2026"
          className="-mb-3 -mr-2"
        />
      </div>
    </div>
  );
}

// ==================== SPREAD 2: № 02 SECURITY PIN (SUNFLOWER GOLD + CREAM) ====================

export function Spread2LeftPage({
  user,
  pinStatus,
  isPinVerified,
}: {
  user: UserProfile | null;
  pinStatus: PinStatusResponse | null;
  isPinVerified: boolean;
}) {
  const passportCode = user ? `GB-${user.uid.slice(0, 8).toUpperCase()}` : 'GB-PENDING';

  return (
    <div className="h-full flex flex-col justify-between text-[#1a1814]">
      <div>
        <SpreadNumberBadge num="02" label="SECURITY PIN" />

        {/* Massive Bold Condensed Display Hero (exact Image 5 "2.6M" treatment on golden paper!) */}
        <div className="mt-6 font-display text-[86px] sm:text-[98px] font-extrabold leading-[0.86] tracking-[-0.02em] text-[#1a1814] uppercase">
          6-DIGIT
        </div>

        <p className="mt-3.5 font-editorial text-[18px] leading-[1.32] text-[#1f1d18] max-w-[330px]">
          numerical PIN hashed on the server to seal every gift card reward inside your passport.
        </p>

        {/* Graphic Passport Shelf Row (homage to Image 5's Moby-Dick books divider) */}
        <div className="mt-6">
          <div className="flex items-end gap-[4px] h-11 pb-0.5" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className="w-[7px] h-10 bg-[#1a1814] rounded-[1px] flex flex-col justify-between py-1.5 px-[1.5px]"
              >
                <span className="block h-[1.5px] bg-[#f1cb4c]" />
                <span className="block h-[1.5px] bg-[#f1cb4c]" />
              </div>
            ))}
            <div
              className="w-[7px] h-10 bg-[#1a1814] rounded-[1px] ml-1.5 origin-bottom flex flex-col justify-between py-1.5 px-[1.5px]"
              style={{ transform: 'rotate(14deg)' }}
            >
              <span className="block h-[1.5px] bg-[#f1cb4c]" />
              <span className="block h-[1.5px] bg-[#f1cb4c]" />
            </div>
          </div>
          <div className="h-[1.5px] w-full bg-[#1a1814]/80" />
        </div>

        {/* Lower Big Secondary Metric Row (exact Image 5 "984K" layout) */}
        <div className="mt-6 flex items-baseline gap-4">
          <div className="font-display text-[44px] font-extrabold leading-none text-[#1a1814] shrink-0">
            5 TRIES
          </div>
          <p className="font-editorial text-[13.5px] leading-snug text-[#25221c]">
            maximum before temporary vault lockout safeguards your account.
          </p>
        </div>
      </div>

      {/* Clean Holder Ledger Footer on Gold Stock */}
      <div className="mt-6 pt-3 border-t border-[#1a1814]/20 flex items-center justify-between text-[10.5px] font-mono text-[#1f1d18]/85">
        <span className="truncate max-w-[190px]">{passportCode}</span>
        <span className="font-bold uppercase">
          {isPinVerified
            ? 'UNLOCKED'
            : pinStatus?.pinSetupCompleted
              ? 'PIN SET · LOCKED'
              : 'NEW PIN SETUP'}
        </span>
      </div>
    </div>
  );
}

export function Spread2RightPage({
  user,
  pinStatus,
  isPinVerified,
  submitting,
  error,
  onSetupPin,
  onVerifyPin,
  onOpenRewards,
}: {
  user: UserProfile | null;
  pinStatus: PinStatusResponse | null;
  isPinVerified: boolean;
  submitting: boolean;
  error: string | null;
  onSetupPin: (pin: string, confirmPin: string) => Promise<void>;
  onVerifyPin: (pin: string) => Promise<void>;
  onOpenRewards: () => void;
}) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(pinStatus?.lockoutRemainingSeconds || 0);

  useEffect(() => {
    setCountdown(pinStatus?.lockoutRemainingSeconds || 0);
  }, [pinStatus?.lockoutRemainingSeconds]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const isReturningUser = Boolean(pinStatus?.pinSetupCompleted || user?.pinSetupCompleted);
  const isLocked = countdown > 0;

  const sanitizeDigits = (raw: string) => raw.replace(/\D/g, '').slice(0, 6);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (pin.length !== 6) {
      setLocalError('Please enter all 6 numerical digits.');
      return;
    }

    if (!isReturningUser) {
      if (confirmPin.length !== 6) {
        setLocalError('Please confirm your 6-digit PIN in the second field.');
        return;
      }
      if (pin !== confirmPin) {
        setLocalError('Both PIN entries must match exactly.');
        return;
      }
      await onSetupPin(pin, confirmPin);
      setPin('');
      setConfirmPin('');
    } else {
      await onVerifyPin(pin);
      setPin('');
    }
  };

  const displayError = localError || error;

  if (isPinVerified) {
    return (
      <div className="h-full flex flex-col justify-between">
        <div className="my-auto py-4 space-y-4">
          <div className="inline-flex items-center gap-2 text-[#166534] font-mono text-[10.5px] font-bold tracking-[0.16em] uppercase">
            <ShieldCheck className="w-4 h-4" />
            <span>SESSION VERIFIED</span>
          </div>
          <h2 className="font-editorial text-[34px] font-medium leading-[1.08] text-[#171717]">
            Passport vault unlocked.
          </h2>
          <p className="font-editorial text-[15px] leading-relaxed text-[#45413b]">
            Your six-digit numerical PIN is verified for this session. Turn to your redeem page to
            inspect administrator-assigned gift cards.
          </p>
          <button
            type="button"
            onClick={onOpenRewards}
            className="w-full py-3.5 px-5 rounded-lg bg-[#171717] hover:bg-[#445ee8] text-white font-semibold text-sm tracking-wide transition-colors cursor-pointer"
          >
            Open My Redeem Code Page
          </button>
        </div>

        <div className="flex items-end justify-between">
          <span className="font-mono text-[9.5px] tracking-[0.16em] text-[#55504a]/70 uppercase">
            VAULT · P.04
          </span>
          <PassportInkStamp
            topText="GIGBOUNTY"
            centerText="VERIFIED"
            bottomText="PIN CLEARED"
            color="#166534"
            rotation="-5deg"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col justify-between">
      <div className="pt-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#445ee8] uppercase">
            {isReturningUser ? 'ENTER YOUR PASSPORT PIN' : 'CREATE YOUR PASSPORT PIN'}
          </span>
          <button
            type="button"
            onClick={() => setShowPin((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#3f3c37] hover:text-[#445ee8] cursor-pointer py-1 px-2 rounded"
            aria-label={showPin ? 'Hide PIN digits' : 'Show PIN digits'}
          >
            {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPin ? 'Hide' : 'Show'}</span>
          </button>
        </div>

        {/* Editorial Serif Headline matching Image 5 "New skills you picked up." */}
        <h2 className="mt-1.5 font-editorial text-[32px] sm:text-[34px] font-medium leading-[1.08] text-[#171717]">
          {isReturningUser ? 'Unlock your passport.' : 'Set your security PIN.'}
        </h2>
        <p className="mt-1.5 font-mono text-[10px] tracking-[0.14em] text-[#55504a] uppercase">
          {isReturningUser
            ? 'ENTER YOUR SIX-DIGIT NUMERICAL PIN TO ACCESS REWARDS'
            : 'CREATE A SECURE SIX-DIGIT NUMERICAL PIN TO PROTECT YOUR GIFT CARDS'}
        </p>

        <div className="my-4 h-px w-full bg-[#171717]/20" />

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="passport-pin-input"
              className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#3a3732] uppercase mb-1.5"
            >
              {isReturningUser ? '6-Digit Security PIN' : 'Enter 6-Digit Numerical PIN'}
            </label>
            <input
              id="passport-pin-input"
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete={isReturningUser ? 'current-password' : 'new-password'}
              maxLength={6}
              value={pin}
              disabled={submitting || isLocked}
              onChange={(e) => {
                setLocalError(null);
                setPin(sanitizeDigits(e.target.value));
              }}
              placeholder="••••••"
              className="w-full px-4 py-3 rounded-lg border border-[#171717]/25 bg-white/90 text-[#171717] font-mono text-2xl font-bold tracking-[0.45em] text-center tabular-nums placeholder:tracking-[0.35em] placeholder:text-[#a8a298] focus:outline-none focus:border-[#445ee8] focus:ring-2 focus:ring-[#445ee8]/20 disabled:opacity-55"
            />
            <div className="mt-1 flex items-center justify-between text-[10.5px] font-mono text-[#5c574f] tabular-nums">
              <span>Numbers only (0–9)</span>
              <span>{pin.length}/6 digits</span>
            </div>
          </div>

          {!isReturningUser && (
            <div>
              <label
                htmlFor="passport-pin-confirm"
                className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#3a3732] uppercase mb-1.5"
              >
                Confirm 6-Digit Numerical PIN
              </label>
              <input
                id="passport-pin-confirm"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="new-password"
                maxLength={6}
                value={confirmPin}
                disabled={submitting}
                onChange={(e) => {
                  setLocalError(null);
                  setConfirmPin(sanitizeDigits(e.target.value));
                }}
                placeholder="••••••"
                className="w-full px-4 py-3 rounded-lg border border-[#171717]/25 bg-white/90 text-[#171717] font-mono text-2xl font-bold tracking-[0.45em] text-center tabular-nums placeholder:tracking-[0.35em] placeholder:text-[#a8a298] focus:outline-none focus:border-[#445ee8] focus:ring-2 focus:ring-[#445ee8]/20 disabled:opacity-55"
              />
              {confirmPin.length === 6 && (
                <div
                  className={`mt-1 font-mono text-[10.5px] font-semibold ${
                    pin === confirmPin ? 'text-[#166534]' : 'text-[#b91c1c]'
                  }`}
                >
                  {pin === confirmPin ? 'PIN entries match' : 'PIN entries do not match'}
                </div>
              )}
            </div>
          )}

          {isLocked && (
            <div
              role="alert"
              className="rounded-lg border border-[#b91c1c]/35 bg-[#fef2f2] px-3.5 py-2 text-xs text-[#7f1d1d] font-mono tabular-nums"
            >
              Temporarily locked. Try again in {Math.floor(countdown / 60)}m{' '}
              {String(countdown % 60).padStart(2, '0')}s.
            </div>
          )}

          {displayError && !isLocked && (
            <div
              role="alert"
              className="rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] px-3.5 py-2 text-xs leading-relaxed text-[#7f1d1d]"
            >
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || isLocked}
            className="w-full py-3.5 px-5 rounded-lg bg-[#171717] hover:bg-[#445ee8] text-[#f9f6ef] font-semibold text-sm tracking-wide transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed shadow-xs"
          >
            {submitting
              ? isReturningUser
                ? 'Verifying PIN...'
                : 'Securing PIN...'
              : isReturningUser
                ? 'UNLOCK REWARDS'
                : 'CONFIRM PIN'}
          </button>
        </form>
      </div>

      <div className="mt-4 flex items-center justify-between text-[9.5px] font-mono tracking-[0.16em] text-[#55504a]/70 uppercase">
        <span>ZERO-EXPOSURE HASH</span>
        <span>P.04</span>
      </div>
    </div>
  );
}

// ==================== SPREAD 3: № 03 MY REDEEM CODE (COBALT BLUE + CREAM TICKET) ====================

export function Spread3LeftPage({
  user,
  giftCards,
  selectedCardId,
  loading,
  onSelectCard,
  onRefresh,
}: {
  user: UserProfile | null;
  giftCards: GiftCardPublic[];
  selectedCardId: string | null;
  loading: boolean;
  onSelectCard: (id: string) => void;
  onRefresh: () => void;
}) {
  const passportCode = user ? `GB-${user.uid.slice(0, 8).toUpperCase()}` : '—';

  return (
    <div className="h-full flex flex-col justify-between text-[#f5f7ff]">
      <div>
        <div className="flex items-center justify-between gap-2">
          <SpreadNumberBadge num="03" label="MY REDEEM CODE" inverted />
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh assigned rewards"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[10.5px] font-mono font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>

        {/* Exact Image 6 Editorial Serif Headline in White + Sunlit Gold */}
        <div className="mt-5">
          <div className="font-editorial text-[16px] text-[#e7ecff]/90">Your personal</div>
          <div className="font-editorial text-[50px] sm:text-[56px] font-normal leading-[0.94] tracking-tight text-white">
            Reward
          </div>
          <div className="font-editorial text-[50px] sm:text-[56px] font-normal leading-[0.94] tracking-tight text-[#f6d55c]">
            vault.
          </div>
        </div>

        {giftCards.length === 0 ? (
          /* Radial Vault Dial Graphic inspired by Image 6's golden clock burst (ZERO fake cards!) */
          <div className="mt-7 flex flex-col items-center justify-center">
            <div className="relative w-40 h-40 flex items-center justify-center">
              <svg viewBox="0 0 160 160" className="w-full h-full" aria-hidden="true">
                {Array.from({ length: 24 }, (_, i) => {
                  const angle = (i * 360) / 24;
                  const activeBar = i >= 16 && i <= 21;
                  return (
                    <rect
                      key={i}
                      x="76"
                      y={activeBar ? '10' : '22'}
                      width="8"
                      height={activeBar ? '28' : '16'}
                      rx="1.5"
                      fill={activeBar ? '#f6d55c' : 'rgba(255,255,255,0.22)'}
                      transform={`rotate(${angle} 80 80)`}
                    />
                  );
                })}
                <circle
                  cx="80"
                  cy="80"
                  r="40"
                  fill="none"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-[8.5px] tracking-[0.14em] text-white/75 uppercase">
                  ASSIGNED
                </span>
                <span className="font-display text-3xl font-extrabold text-[#f6d55c] leading-none mt-0.5">
                  0 CARDS
                </span>
              </div>
            </div>
            <p className="mt-2 text-center font-editorial text-[13px] text-[#e7ecff]/85 max-w-[235px]">
              Assigned gift cards linked to <span className="font-mono text-[11px]">{user?.email}</span>{' '}
              will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-2 overflow-y-auto pr-1 max-h-[250px]">
            {giftCards.map((card) => {
              const selected = card.giftCardId === selectedCardId;
              return (
                <button
                  key={card.giftCardId}
                  type="button"
                  onClick={() => onSelectCard(card.giftCardId)}
                  className={`w-full text-left px-3.5 py-3 rounded-lg border transition-all cursor-pointer ${
                    selected
                      ? 'border-[#f6d55c] bg-[#f5f2ea] text-[#171717] shadow-sm'
                      : 'border-white/22 bg-white/12 hover:bg-white/20 text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-lg font-extrabold tracking-wide uppercase truncate">
                      {card.brand}
                    </span>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                        selected ? 'text-[#3a50d9]' : 'text-[#f6d55c]'
                      }`}
                    >
                      {formatCurrencyAmount(card.amount, card.currency)}
                    </span>
                  </div>
                  <div
                    className={`mt-0.5 flex items-center justify-between gap-2 text-[10.5px] font-mono ${
                      selected ? 'text-[#55504a]' : 'text-white/75'
                    }`}
                  >
                    <span>
                      {card.country} · {formatPassportDate(card.assignedAt)}
                    </span>
                    <span className="font-bold uppercase">
                      {card.status === 'redeemed' ? 'REVEALED' : 'READY'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-white/20 flex items-center justify-between font-mono text-[10px] tracking-[0.14em] text-white/75 uppercase">
        <span>HOLDER · {passportCode}</span>
        <span>P.05</span>
      </div>
    </div>
  );
}

export function Spread3RightPage({
  giftCard,
  revealedCard,
  revealing,
  revealError,
  onRevealCode,
}: {
  giftCard: GiftCardPublic | null;
  revealedCard: RevealedGiftCard | null;
  revealing: boolean;
  revealError: string | null;
  onRevealCode: (giftCardId: string) => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setCopied(false);
    setImgError(false);
  }, [giftCard?.giftCardId]);

  const handleCopy = async () => {
    if (!revealedCard?.code) return;
    try {
      await navigator.clipboard.writeText(revealedCard.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  /* CRITICAL REQUIREMENT: STRICT EMPTY STATE (NO FAKE/DEMO CODES EVER!) */
  if (!giftCard) {
    return (
      <div className="h-full flex flex-col justify-between">
        <div className="pt-2">
          <div className="font-editorial text-[24px] text-[#171717]">My Redeem Code</div>
          <div className="mt-3 font-display text-[88px] font-extrabold leading-[0.84] text-[#445ee8]">
            0
          </div>
          <div className="mt-2 font-editorial text-[20px] text-[#171717]">
            gift cards assigned yet.
          </div>

          <div className="my-5 h-px w-full bg-[#171717]/18" />

          <p className="font-editorial text-[15px] leading-relaxed text-[#45413b] max-w-[300px]">
            No gift cards have been assigned yet. Your reward will appear here once it has been
            added to your account.
          </p>
        </div>

        <div className="flex items-end justify-between pt-4">
          <span className="font-mono text-[9.5px] tracking-[0.16em] text-[#55504a]/70 uppercase">
            MY REDEEM CODE · P.06
          </span>
          <PassportInkStamp
            topText="GIGBOUNTY"
            centerText="STANDBY"
            bottomText="VAULT VERIFIED"
            color="#445ee8"
            rotation="-6deg"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col justify-between">
      <div className="pt-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[32px] font-extrabold tracking-wide text-[#171717] uppercase leading-none">
            MY REDEEM CODE
          </h2>
          <span className="rounded-full bg-[#171717] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#f5f2ea] uppercase">
            {giftCard.country}
          </span>
        </div>

        {/* Physical Marathon Bib / Reward Ticket Card (inspired by Images 4 & 7) */}
        <div className="mt-4 rounded-xl overflow-hidden border border-[#171717]/15 bg-white shadow-[0_8px_20px_rgba(16,22,40,0.1)]">
          {giftCard.imageUrl && !imgError ? (
            <div className="relative h-28 w-full bg-[#171717]">
              <img
                src={giftCard.imageUrl}
                alt={`${giftCard.brand} gift card`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-end justify-between gap-2">
                <div>
                  <div className="font-mono text-[9.5px] tracking-[0.16em] text-[#f6d55c] uppercase">
                    {giftCard.country} · {giftCard.currency}
                  </div>
                  <div className="font-display text-2xl font-extrabold text-white leading-none uppercase">
                    {giftCard.brand}
                  </div>
                </div>
                <div className="font-display text-3xl font-extrabold text-[#f6d55c] leading-none tabular-nums">
                  {formatCurrencyAmount(giftCard.amount, giftCard.currency)}
                </div>
              </div>
            </div>
          ) : (
            <div>
              <div className="bg-[#72c9a9] px-3.5 py-1.5 flex items-center justify-between font-mono text-[10px] font-bold tracking-[0.14em] text-[#11261e] uppercase">
                <span>GIGBOUNTY REWARD · 2026</span>
                <span>{giftCard.currency}</span>
              </div>
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#445ee8]/12 flex items-center justify-center shrink-0">
                    <Gift className="w-4 h-4 text-[#445ee8]" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-2xl font-extrabold text-[#171717] leading-none uppercase truncate">
                      {giftCard.brand}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#55504a]">
                      ISSUED {formatPassportDate(giftCard.assignedAt)}
                    </div>
                  </div>
                </div>
                <div className="font-display text-3xl font-extrabold text-[#171717] leading-none tabular-nums shrink-0">
                  {formatCurrencyAmount(giftCard.amount, giftCard.currency)}
                </div>
              </div>
            </div>
          )}

          {/* Perforated ticket divider + Reveal / Copy Zone */}
          <div className="border-t border-dashed border-[#171717]/20 bg-[#faf8f2] px-4 py-3.5">
            {revealedCard ? (
              <div className="space-y-2.5">
                <div className="text-center">
                  <div className="font-mono text-[9.5px] font-bold tracking-[0.18em] text-[#55504a] uppercase">
                    OFFICIAL REDEEM CODE
                  </div>
                  <div
                    data-testid="revealed-redeem-code"
                    className="mt-1 font-mono text-lg sm:text-xl font-bold tracking-[0.14em] text-[#171717] break-all select-all"
                  >
                    {revealedCard.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white font-semibold text-xs tracking-wider uppercase transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'COPIED TO CLIPBOARD' : 'COPY CODE'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="text-center py-1">
                  <div className="font-mono text-sm tracking-[0.28em] text-[#6d685f]">
                    •••• — •••• — ••••
                  </div>
                  <div className="mt-0.5 font-mono text-[9.5px] text-[#6d685f]">
                    AES-256 ENCRYPTED · PIN VERIFIED
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRevealCode(giftCard.giftCardId)}
                  disabled={revealing}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#171717] hover:bg-[#445ee8] text-white font-semibold text-xs tracking-wider uppercase transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Unlock className="w-4 h-4" />
                  <span>{revealing ? 'Decrypting Code...' : 'REVEAL CODE'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Metadata row */}
        <div className="mt-3.5 grid grid-cols-2 gap-3 text-xs border-t border-[#171717]/15 pt-2.5">
          <div>
            <div className="font-mono text-[9.5px] tracking-[0.14em] text-[#5c574f] uppercase">
              STATUS
            </div>
            <div className="font-mono font-bold text-[#445ee8] uppercase">
              {giftCard.status === 'redeemed' ? 'REVEALED' : 'ASSIGNED'}
            </div>
          </div>
          {giftCard.expiryDate && (
            <div>
              <div className="font-mono text-[9.5px] tracking-[0.14em] text-[#5c574f] uppercase">
                EXPIRES
              </div>
              <div className="font-mono font-bold text-[#171717] tabular-nums">
                {formatPassportDate(giftCard.expiryDate)}
              </div>
            </div>
          )}
        </div>

        {revealError && (
          <div
            role="alert"
            className="mt-2.5 rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] px-3 py-2 text-xs text-[#7f1d1d]"
          >
            {revealError}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between text-[9.5px] font-mono tracking-[0.16em] text-[#55504a]/70 uppercase">
        <span>VERIFIED REDEMPTION</span>
        <span>P.06</span>
      </div>
    </div>
  );
}

// ==================== SPREAD 4: № 04 EXIT 2026 (ARCHIVE & CONTROLS) ====================

export function Spread4LeftPage({
  redemptionHistory,
  giftCardsCount = 0,
}: {
  redemptionHistory: RedemptionRecord[];
  giftCardsCount?: number;
}) {
  const readyCount = Math.max(0, giftCardsCount - redemptionHistory.length);

  return (
    <div className="h-full flex flex-col justify-between">
      <div>
        <SpreadNumberBadge num="04" label="EXIT 2026" />

        {/* Exact Image 8 Editorial Serif Heading */}
        <h2 className="mt-5 font-editorial text-[26px] leading-[1.15] text-[#171717]">
          Your rewards,
          <br />
          by the numbers.
        </h2>

        {/* Exact Image 8 Thin Ruled Stat Rows with Colored Pill Badges! */}
        <div className="mt-5 border-t border-[#171717]/18">
          <div className="py-2.5 border-b border-[#171717]/18 flex items-center justify-between gap-3">
            <span className="font-sans text-[44px] font-light leading-none tracking-tight text-[#171717] tabular-nums">
              {giftCardsCount}
            </span>
            <span className="rounded-full bg-[#c94a59] px-3.5 py-1 font-editorial text-xs font-medium text-[#fff4f4]">
              cards assigned
            </span>
          </div>

          <div className="py-2.5 border-b border-[#171717]/18 flex items-center justify-between gap-3">
            <span className="font-sans text-[44px] font-light leading-none tracking-tight text-[#171717] tabular-nums">
              {redemptionHistory.length}
            </span>
            <span className="rounded-full bg-[#dfb84a] px-3.5 py-1 font-editorial text-xs font-medium text-[#211a08]">
              codes revealed
            </span>
          </div>

          <div className="py-2.5 border-b border-[#171717]/18 flex items-center justify-between gap-3">
            <span className="font-sans text-[44px] font-light leading-none tracking-tight text-[#171717] tabular-nums">
              {readyCount}
            </span>
            <span className="rounded-full bg-[#6bc7a4] px-3.5 py-1 font-editorial text-xs font-medium text-[#10261d]">
              ready to reveal
            </span>
          </div>
        </div>

        {/* Real Redemption History Ledger */}
        {redemptionHistory.length === 0 ? (
          <p className="mt-4 font-editorial text-[13px] text-[#55504a] leading-relaxed">
            No redemptions recorded yet. When you reveal an assigned gift card code, its date and
            value are permanently stamped here.
          </p>
        ) : (
          <div className="mt-4 space-y-2 overflow-y-auto pr-1 max-h-[125px]">
            {redemptionHistory.map((item) => (
              <div
                key={item.redemptionId}
                className="flex items-center justify-between gap-2 text-xs border-b border-[#171717]/10 pb-1.5"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-[#171717] truncate block">{item.brand}</span>
                  <span className="font-mono text-[9.5px] text-[#5c574f]">
                    {formatPassportDate(item.redeemedAt)}
                  </span>
                </div>
                <span className="font-mono font-bold text-[#166534] tabular-nums shrink-0">
                  {formatCurrencyAmount(item.amount, item.currency)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between text-[9.5px] font-mono tracking-[0.16em] text-[#55504a]/70 uppercase">
        <span>ARCHIVE LEDGER</span>
        <span>P.07</span>
      </div>
    </div>
  );
}

export function Spread4RightPage({
  user,
  onLockPin,
  onCloseBook,
  onSignOut,
}: {
  user: UserProfile | null;
  onLockPin: () => void;
  onCloseBook: () => void;
  onSignOut: () => void;
}) {
  return (
    <div className="h-full flex flex-col justify-between">
      <div className="pt-1">
        {/* Exact Image 8 Coral-Red Condensed Display Headline ("SHIP IN 2027?" homage) */}
        <h2 className="font-display text-[60px] sm:text-[68px] font-extrabold leading-[0.88] tracking-[-0.01em] text-[#d64e5a] uppercase">
          REWARDED
          <br />
          IN 2026
        </h2>

        <div className="my-5 h-px w-full bg-[#171717]/18" />

        <p className="font-editorial text-[13.5px] leading-relaxed text-[#45413b]">
          Signed in as <span className="font-mono text-[11.5px] text-[#171717]">{user?.email || '—'}</span>.
          Lock your PIN session or close your passport book when stepping away.
        </p>

        {/* Functional Passport Security Controls */}
        <div className="mt-4 space-y-2">
          <button
            type="button"
            onClick={onLockPin}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-[#171717]/22 bg-white/80 hover:bg-white text-[#171717] font-semibold text-xs tracking-wide transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock PIN Session</span>
          </button>

          <button
            type="button"
            onClick={onCloseBook}
            className="w-full py-2.5 px-4 rounded-lg bg-[#171717] hover:bg-[#445ee8] text-[#f9f6ef] font-semibold text-xs tracking-wide transition-colors cursor-pointer"
          >
            Close Passport Book
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-lg border border-[#c94a59]/30 text-[#b43646] hover:bg-[#fdf2f2] font-medium text-xs transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out of Google Account</span>
          </button>
        </div>
      </div>

      {/* Exact Image 8 Bottom Stamp Duo: Rectangular EXIT 2026 Rubber Stamp + Gold Scalloped Seal */}
      <div className="mt-5 flex items-center justify-around gap-3 pt-2">
        <PassportRectStamp
          topText="GIGBOUNTY"
          mainText="EXIT 2026"
          bottomText="CLEARED"
          color="#171717"
          rotation="-5deg"
        />
        <GoldFoilSeal topText="VERIFIED" yearText="2026" />
      </div>
    </div>
  );
}
