import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Gift,
  History,
  KeyRound,
  LogOut,
  PlusCircle,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  AdminBootstrapStatus,
  GiftCardAdminRecord,
  RedemptionRecord,
  UserProfile,
} from '../../shared/types';
import { ApiError, apiClient } from '../lib/apiClient';
import { mirrorEncryptedGiftCardToFirestore } from '../lib/firebase';
import { formatCurrencyAmount, formatPassportDate } from '../lib/passportNavigation';
import { GigBountyEmblem, GoogleMark } from './GigBountyMark';

const BRAND_PRESETS = [
  'Amazon',
  'Apple',
  'Google Play',
  'Steam',
  'Visa Prepaid',
  'Mastercard',
  'Starbucks',
  'Uber',
  'Target',
  'PlayStation',
  'Custom',
];

const COUNTRIES = [
  'USA',
  'Canada',
  'United Kingdom',
  'India',
  'Germany',
  'Australia',
  'Japan',
  'UAE',
  'Singapore',
  'Global',
];

const CURRENCIES = ['USD', 'CAD', 'GBP', 'INR', 'EUR', 'AUD', 'JPY', 'AED', 'SGD'];

type AdminTab = 'assign' | 'cards' | 'users' | 'history';

interface AdminDashboardProps {
  firebaseIdToken: string | null;
  googleUser: UserProfile | null;
  onGoogleSignIn: () => Promise<void>;
  onReturnToPassport: () => void;
}

export function AdminDashboard({
  firebaseIdToken,
  googleUser,
  onGoogleSignIn,
  onReturnToPassport,
}: AdminDashboardProps) {
  const [bootstrap, setBootstrap] = useState<AdminBootstrapStatus | null>(null);
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [isAuthorized, setIsAuthorized] = useState(false);

  // Auth form state
  const [passcodeInput, setPasscodeInput] = useState('');
  const [claimEmailInput, setClaimEmailInput] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('assign');
  const [cardFilter, setCardFilter] = useState<'all' | 'assigned' | 'redeemed'>('all');
  const [searchEmail, setSearchEmail] = useState('');
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [giftCards, setGiftCards] = useState<GiftCardAdminRecord[]>([]);
  const [users, setUsers] = useState<Array<UserProfile & { assignedCount: number; redeemedCount: number }>>([]);
  const [redemptionHistory, setRedemptionHistory] = useState<RedemptionRecord[]>([]);
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalAssigned: 0,
    totalRedeemed: 0,
    totalValueUsdApprox: 0,
  });

  // Assign Gift Card form state
  const [brandPreset, setBrandPreset] = useState('Amazon');
  const [customBrand, setCustomBrand] = useState('');
  const [country, setCountry] = useState('USA');
  const [currency, setCurrency] = useState('USD');
  const [amount, setAmount] = useState('10');
  const [redeemCode, setRedeemCode] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userId, setUserId] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFileName, setImageFileName] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [assignSuccess, setAssignSuccess] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .getAdminStatus()
      .then(setBootstrap)
      .catch(() => {
        setBootstrap(null);
      });
  }, []);

  const loadOverview = useCallback(
    async (query = searchEmail, overrideToken?: string | null) => {
      const tokenToUse = overrideToken !== undefined ? overrideToken : adminSessionToken;
      if (!tokenToUse && !firebaseIdToken) return;
      setLoadingOverview(true);
      setOverviewError(null);
      try {
        const data = await apiClient.getAdminOverview(
          { firebaseIdToken, adminSessionToken: tokenToUse },
          query,
        );
        setGiftCards(data.giftCards);
        setUsers(data.users);
        setRedemptionHistory(data.redemptionHistory);
        setStats(data.stats);
        setAdminEmail(data.adminEmail);
        setIsAuthorized(true);
        setAuthError(null);
      } catch (error) {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          setIsAuthorized(false);
          if (firebaseIdToken && googleUser && !tokenToUse) {
            setAuthError(error.message);
          }
        } else {
          setOverviewError(error instanceof Error ? error.message : 'Unable to load admin data.');
        }
      } finally {
        setLoadingOverview(false);
      }
    },
    [adminSessionToken, firebaseIdToken, googleUser, searchEmail],
  );

  // Automatically verify Google admin role when Google user is signed in
  useEffect(() => {
    if (firebaseIdToken || adminSessionToken) {
      loadOverview('');
    }
  }, [firebaseIdToken, adminSessionToken, loadOverview]);

  const handleClaimFirstRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcodeInput.trim().length < 8) {
      setAuthError('Administrator passcode must be at least 8 characters.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await apiClient.claimFirstRunAdmin(passcodeInput.trim(), claimEmailInput.trim() || undefined);
      setAdminSessionToken(res.adminToken);
      setAdminEmail(res.email);
      setPasscodeInput('');
      setBootstrap((prev) =>
        prev ? { ...prev, adminPasscodeClaimed: true, canClaimFirstRunAdmin: false } : prev,
      );
      await loadOverview('', res.adminToken);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Failed to initialize admin passcode.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handlePasscodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passcodeInput.trim()) {
      setAuthError('Please enter your administrator passcode.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await apiClient.loginAdminPasscode(passcodeInput.trim());
      setAdminSessionToken(res.adminToken);
      setAdminEmail(res.email);
      setPasscodeInput('');
      await loadOverview('', res.adminToken);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Invalid administrator passcode.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setAssignError('Please upload a PNG, JPEG, or WebP gift card image.');
      return;
    }
    if (file.size > 500 * 1024) {
      setAssignError('Gift card image must be 500 KB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        setImageFileName(file.name);
        setAssignError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssignError(null);
    setAssignSuccess(null);

    const resolvedBrand = brandPreset === 'Custom' ? customBrand.trim() : brandPreset;
    const numericAmount = Number(amount);

    if (!resolvedBrand) {
      setAssignError('Please enter a gift card brand name.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setAssignError('Please enter a valid positive gift card amount.');
      return;
    }
    if (redeemCode.trim().length < 4) {
      setAssignError('Please enter the actual gift card redeem code.');
      return;
    }
    if (!userEmail.trim() || !userEmail.includes('@')) {
      setAssignError('Please enter a valid recipient Google email address.');
      return;
    }

    setAssigning(true);
    try {
      const result = await apiClient.assignGiftCard(
        { firebaseIdToken, adminSessionToken },
        {
          brand: resolvedBrand,
          country,
          currency,
          amount: numericAmount,
          code: redeemCode.trim(),
          userEmail: userEmail.trim().toLowerCase(),
          userId: userId.trim() || undefined,
          imageUrl: imageUrl.trim() || undefined,
          expiryDate: expiryDate.trim() || undefined,
        },
      );

      // Non-blocking encrypted Firestore sync if admin is signed in via Firebase
      void mirrorEncryptedGiftCardToFirestore(result.giftCard, result.encryptedCode);

      setAssignSuccess(
        `Assigned ${resolvedBrand} ${formatCurrencyAmount(numericAmount, currency)} (${country}) to ${result.giftCard.assignedUserEmail}.`,
      );
      setRedeemCode('');
      setUserEmail('');
      setUserId('');
      setExpiryDate('');
      setImageUrl('');
      setImageFileName('');
      await loadOverview(searchEmail);
    } catch (error) {
      setAssignError(error instanceof Error ? error.message : 'Unable to assign gift card.');
    } finally {
      setAssigning(false);
    }
  };

  const handleRemoveUnclaimed = async (giftCardId: string) => {
    setRemovingId(giftCardId);
    setOverviewError(null);
    try {
      await apiClient.removeUnclaimedGiftCard(
        { firebaseIdToken, adminSessionToken },
        giftCardId,
      );
      await loadOverview(searchEmail);
    } catch (error) {
      setOverviewError(error instanceof Error ? error.message : 'Failed to remove unclaimed code.');
    } finally {
      setRemovingId(null);
    }
  };

  const handleAdminSignOut = () => {
    setAdminSessionToken(null);
    setIsAuthorized(false);
    setAdminEmail(null);
  };

  const filteredCards = giftCards.filter((card) =>
    cardFilter === 'all' ? true : card.status === cardFilter,
  );

  // ==================== ADMIN AUTH GATE ====================
  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-[#f5f2eb] text-[#141b2d] flex flex-col">
        <header className="border-b border-[#1b2d5a]/12 bg-white/80">
          <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <GigBountyEmblem className="w-8 h-8" />
              <span className="font-display text-lg font-extrabold tracking-tight text-[#12192c] whitespace-nowrap">
                GigBounty Admin
              </span>
            </div>
            <button
              type="button"
              onClick={onReturnToPassport}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#1b2d5a]/20 text-xs font-semibold text-[#183c94] hover:bg-[#183c94]/6 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to 3D Passport</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#1b2d5a]/16 rounded-2xl p-7 shadow-sm">
            <div className="flex items-center gap-2 text-[#183c94] font-mono text-[11px] font-semibold tracking-[0.18em] uppercase">
              <Shield className="w-4 h-4" />
              <span>ROLE-PROTECTED PORTAL</span>
            </div>

            <h1 className="mt-2 font-display text-2xl font-extrabold text-[#12192c]">
              Administrator Sign-In
            </h1>
            <p className="mt-1.5 text-sm text-[#4a556f] leading-relaxed">
              Manage real gift card inventory, assign encrypted redeem codes to GigBounty users,
              and audit redemption records.
            </p>

            {/* Primary: Google RBAC Sign-In */}
            <div className="mt-6">
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-[#14203b] hover:bg-[#183c94] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <span className="w-6 h-6 rounded bg-white flex items-center justify-center">
                  <GoogleMark className="w-3.5 h-3.5" />
                </span>
                <span>Sign in with Authorized Admin Google Account</span>
              </button>
              {googleUser && (
                <p className="mt-2 text-xs font-mono text-[#5c667d]">
                  Signed in as {googleUser.email} ({googleUser.role})
                </p>
              )}
            </div>

            <div className="my-6 flex items-center gap-3 text-[11px] font-mono text-[#6c768e] uppercase">
              <div className="flex-1 h-px bg-[#1b2d5a]/12" />
              <span>OR SERVER PASSCODE</span>
              <div className="flex-1 h-px bg-[#1b2d5a]/12" />
            </div>

            {/* Secondary: Server-side Admin Passcode (or first-run setup claim) */}
            {bootstrap?.canClaimFirstRunAdmin ? (
              <form onSubmit={handleClaimFirstRun} className="space-y-3.5">
                <div className="rounded-lg bg-[#f6f8fc] border border-[#183c94]/18 px-3.5 py-2.5 text-xs text-[#2b3c63] leading-relaxed">
                  First-run administrator setup: choose a strong passcode (8+ characters) to lock
                  this admin portal. It is salted and hashed on the server.
                </div>

                <div>
                  <label
                    htmlFor="admin-claim-email"
                    className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1"
                  >
                    Administrator Email
                  </label>
                  <input
                    id="admin-claim-email"
                    type="email"
                    value={claimEmailInput}
                    onChange={(e) => setClaimEmailInput(e.target.value)}
                    placeholder="admin@gigbounty.com"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/22 text-sm text-[#12192c] focus:outline-none focus:border-[#183c94]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-claim-passcode"
                    className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1"
                  >
                    Create Admin Passcode
                  </label>
                  <input
                    id="admin-claim-passcode"
                    type="password"
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/22 text-sm text-[#12192c] focus:outline-none focus:border-[#183c94]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#183c94] hover:bg-[#13317a] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-55"
                >
                  {authSubmitting ? 'Securing Admin Portal...' : 'Claim & Open Admin Dashboard'}
                </button>
              </form>
            ) : (
              <form onSubmit={handlePasscodeLogin} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="admin-login-passcode"
                    className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1"
                  >
                    Administrator Passcode
                  </label>
                  <input
                    id="admin-login-passcode"
                    type="password"
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="Enter server admin passcode"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/22 text-sm text-[#12192c] focus:outline-none focus:border-[#183c94]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#183c94] hover:bg-[#13317a] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-55"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{authSubmitting ? 'Verifying...' : 'Unlock Admin Dashboard'}</span>
                </button>
              </form>
            )}

            {authError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-[#9b2c2c]/30 bg-[#fdf2f2] px-3.5 py-2.5 text-xs text-[#7f1d1d]"
              >
                {authError}
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ==================== AUTHORIZED ADMIN DASHBOARD ====================
  return (
    <div className="min-h-screen bg-[#f5f2eb] text-[#141b2d] flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1b2d5a]/12 bg-white/95">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 shrink-0">
            <GigBountyEmblem className="w-8 h-8" />
            <span className="font-display text-lg font-extrabold tracking-tight text-[#12192c] whitespace-nowrap">
              GigBounty Admin
            </span>
          </div>

          <nav aria-label="Admin sections" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'assign', label: 'Assign Reward' },
                { id: 'cards', label: 'Gift Cards' },
                { id: 'users', label: 'Users' },
                { id: 'history', label: 'Redemptions' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-[#183c94] text-[#183c94] font-semibold'
                    : 'border-transparent text-[#525d76] hover:text-[#12192c]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onReturnToPassport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14203b] hover:bg-[#183c94] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>3D Passport</span>
            </button>
            {adminSessionToken && (
              <button
                type="button"
                onClick={handleAdminSignOut}
                aria-label="Lock Admin Session"
                className="p-2 rounded-lg border border-[#1b2d5a]/20 text-[#4a556f] hover:text-[#9b2c2c] hover:border-[#9b2c2c]/30 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile section selector */}
        <div className="flex md:hidden border-t border-[#1b2d5a]/10 px-4 py-2 gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'assign', label: 'Assign' },
              { id: 'cards', label: 'Gift Cards' },
              { id: 'users', label: 'Users' },
              { id: 'history', label: 'History' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#183c94] text-white'
                  : 'bg-[#ebe6dc] text-[#3a455f]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7 space-y-6">
        {/* Top Metrics Strip & Global Email Search */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] tracking-[0.16em] text-[#5c667d] uppercase">
              REWARD VAULT CONSOLE · {adminEmail}
            </div>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#12192c]">
              Gift Card Issuance & Registry
            </h1>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadOverview(searchEmail);
            }}
            className="flex items-center gap-2 w-full lg:w-auto"
          >
            <div className="relative flex-1 lg:w-72">
              <Search className="w-4 h-4 text-[#6d778e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchEmail}
                onChange={(e) => setSearchEmail(e.target.value)}
                placeholder="Search by user email or brand..."
                aria-label="Search users or gift cards by email"
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#1b2d5a]/20 bg-white text-sm text-[#12192c] focus:outline-none focus:border-[#183c94]"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg border border-[#1b2d5a]/22 bg-white hover:bg-[#f0ede6] text-xs font-semibold text-[#141b2d] cursor-pointer whitespace-nowrap"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => loadOverview(searchEmail)}
              aria-label="Refresh registry"
              className="p-2 rounded-lg border border-[#1b2d5a]/22 bg-white hover:bg-[#f0ede6] text-[#3a455f] cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingOverview ? 'animate-spin' : ''}`} />
            </button>
          </form>
        </div>

        {/* 4-Column KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#1b2d5a]/14 rounded-xl p-4">
            <div className="font-mono text-[10px] tracking-[0.16em] text-[#5c667d] uppercase">
              REGISTERED PASSPORTS
            </div>
            <div className="mt-1.5 font-display text-3xl font-extrabold text-[#12192c] tabular-nums">
              {stats.totalUsers}
            </div>
          </div>
          <div className="bg-white border border-[#1b2d5a]/14 rounded-xl p-4">
            <div className="font-mono text-[10px] tracking-[0.16em] text-[#5c667d] uppercase">
              UNCLAIMED / ASSIGNED
            </div>
            <div className="mt-1.5 font-display text-3xl font-extrabold text-[#183c94] tabular-nums">
              {stats.totalAssigned}
            </div>
          </div>
          <div className="bg-white border border-[#1b2d5a]/14 rounded-xl p-4">
            <div className="font-mono text-[10px] tracking-[0.16em] text-[#5c667d] uppercase">
              REVEALED / REDEEMED
            </div>
            <div className="mt-1.5 font-display text-3xl font-extrabold text-[#166534] tabular-nums">
              {stats.totalRedeemed}
            </div>
          </div>
          <div className="bg-white border border-[#1b2d5a]/14 rounded-xl p-4">
            <div className="font-mono text-[10px] tracking-[0.16em] text-[#5c667d] uppercase">
              TOTAL ISSUED FACE VALUE
            </div>
            <div className="mt-1.5 font-display text-3xl font-extrabold text-[#12192c] tabular-nums">
              ${stats.totalValueUsdApprox.toLocaleString('en-US')}
            </div>
          </div>
        </div>

        {overviewError && (
          <div
            role="alert"
            className="rounded-lg border border-[#9b2c2c]/30 bg-[#fdf2f2] px-4 py-3 text-sm text-[#7f1d1d]"
          >
            {overviewError}
          </div>
        )}

        {/* ==================== TAB 1: ASSIGN REWARD FORM ==================== */}
        {activeTab === 'assign' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleAssignSubmit}
              className="lg:col-span-8 bg-white border border-[#1b2d5a]/14 rounded-2xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-[#1b2d5a]/10 pb-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#12192c]">
                    Assign Real Gift Card Code
                  </h2>
                  <p className="text-xs text-[#5c667d] mt-0.5">
                    Codes are encrypted with AES-256-GCM before storage and checked for global
                    uniqueness.
                  </p>
                </div>
                <PlusCircle className="w-5 h-5 text-[#183c94] shrink-0" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="admin-brand"
                    className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1.5"
                  >
                    Gift Card Brand
                  </label>
                  <select
                    id="admin-brand"
                    value={brandPreset}
                    onChange={(e) => setBrandPreset(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/20 bg-white text-sm text-[#12192c] focus:outline-none focus:border-[#183c94]"
                  >
                    {BRAND_PRESETS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                {brandPreset === 'Custom' ? (
                  <div>
                    <label
                      htmlFor="admin-custom-brand"
                      className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1.5"
                    >
                      Custom Brand Name
                    </label>
                    <input
                      id="admin-custom-brand"
                      type="text"
                      value={customBrand}
                      onChange={(e) => setCustomBrand(e.target.value)}
                      placeholder="e.g., Nintendo eShop"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/20 text-sm text-[#12192c] focus:outline-none focus:border-[#183c94]"
                    />
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="admin-country"
                      className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1.5"
                    >
                      Country / Region
                    </label>
                    <select
                      id="admin-country"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/20 bg-white text-sm text-[#12192c] focus:outline-none focus:border-[#183c94]"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {brandPreset === 'Custom' && (
                  <div>
                    <label
                      htmlFor="admin-country-custom"
                      className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1.5"
                    >
                      Country / Region
                    </label>
                    <select
                      id="admin-country-custom"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/20 bg-white text-sm text-[#12192c] focus:outline-none focus:border-[#183c94]"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="admin-currency"
                    className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1.5"
                  >
                    Currency
                  </label>
                  <select
                    id="admin-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/20 bg-white text-sm text-[#12192c] focus:outline-none focus:border-[#183c94]"
                  >
                    {CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="admin-amount"
                    className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1.5"
                  >
                    Gift Card Amount
                  </label>
                  <input
                    id="admin-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/20 text-sm font-mono tabular-nums text-[#12192c] focus:outline-none focus:border-[#183c94]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-redeem-code"
                  className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1.5"
                >
                  Actual Redeem Code (Manual Admin Entry)
                </label>
                <input
                  id="admin-redeem-code"
                  type="text"
                  required
                  value={redeemCode}
                  onChange={(e) => setRedeemCode(e.target.value)}
                  placeholder="Enter exact gift card code (e.g., AQ92-88XK-771P-2026)"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/24 bg-[#fbfaf7] font-mono text-sm font-semibold tracking-[0.08em] text-[#12192c] focus:outline-none focus:border-[#183c94]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="admin-user-email"
                    className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1.5"
                  >
                    Recipient Google Email
                  </label>
                  <input
                    id="admin-user-email"
                    type="email"
                    required
                    value={userEmail}
                    onChange={(e) => setUserEmail(e.target.value)}
                    placeholder="user@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/20 text-sm text-[#12192c] focus:outline-none focus:border-[#183c94]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-user-id"
                    className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1.5"
                  >
                    User ID (Optional — Auto-Linked on Login)
                  </label>
                  <input
                    id="admin-user-id"
                    type="text"
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    placeholder="Firebase UID (optional)"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/20 font-mono text-sm text-[#12192c] focus:outline-none focus:border-[#183c94]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="admin-expiry"
                    className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1.5"
                  >
                    Expiry Date (Optional)
                  </label>
                  <input
                    id="admin-expiry"
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#1b2d5a]/20 text-sm font-mono text-[#12192c] focus:outline-none focus:border-[#183c94]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-card-image"
                    className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#4a556f] uppercase mb-1.5"
                  >
                    Gift Card Image Upload (PNG/JPEG/WebP, max 500 KB)
                  </label>
                  <label className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border border-dashed border-[#1b2d5a]/30 bg-[#faf8f3] hover:bg-[#f2eee5] text-xs font-medium text-[#3a455f] cursor-pointer">
                    <span className="truncate">
                      {imageFileName || 'Choose gift card artwork...'}
                    </span>
                    <Upload className="w-4 h-4 shrink-0 text-[#183c94]" />
                    <input
                      id="admin-card-image"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageFileChange}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {assignError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#9b2c2c]/30 bg-[#fdf2f2] px-4 py-3 text-xs text-[#7f1d1d]"
                >
                  {assignError}
                </div>
              )}

              {assignSuccess && (
                <div
                  role="status"
                  className="rounded-lg border border-[#166534]/30 bg-[#f0fdf4] px-4 py-3 text-xs text-[#166534] flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{assignSuccess}</span>
                </div>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={assigning}
                  className="w-full sm:w-auto px-7 py-3 rounded-lg bg-[#183c94] hover:bg-[#13317a] text-white font-semibold text-sm tracking-wide transition-colors cursor-pointer disabled:opacity-55"
                >
                  {assigning ? 'Encrypting & Assigning...' : 'ASSIGN REWARD'}
                </button>
              </div>
            </form>

            {/* Right Column: Live Assignment Preview */}
            <aside className="lg:col-span-4 bg-white border border-[#1b2d5a]/14 rounded-2xl p-6 space-y-4">
              <div className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#5c667d] uppercase">
                PASSPORT PREVIEW
              </div>
              <div className="rounded-xl overflow-hidden border border-[#1b2d5a]/18 bg-gradient-to-br from-[#1b3d96] to-[#112459] text-white">
                {imageUrl ? (
                  <div className="relative h-36">
                    <img
                      src={imageUrl}
                      alt="Gift card preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
                      <div>
                        <div className="font-mono text-[10px] text-[#e6d7b2]">
                          {country} · {currency}
                        </div>
                        <div className="font-display text-lg font-bold">
                          {brandPreset === 'Custom' ? customBrand || 'Custom Brand' : brandPreset}
                        </div>
                      </div>
                      <div className="font-display text-2xl font-extrabold tabular-nums">
                        {formatCurrencyAmount(Number(amount) || 0, currency)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-white/12 flex items-center justify-center shrink-0">
                        <Gift className="w-5 h-5 text-[#f2e4c2]" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] text-[#d8c8a2]">
                          {country} · {currency}
                        </div>
                        <div className="font-display text-lg font-bold truncate">
                          {brandPreset === 'Custom' ? customBrand || 'Custom Brand' : brandPreset}
                        </div>
                      </div>
                    </div>
                    <div className="font-display text-2xl font-extrabold text-[#f5e7c2] tabular-nums shrink-0">
                      {formatCurrencyAmount(Number(amount) || 0, currency)}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t border-[#1b2d5a]/12 pt-4 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#5c667d]">Recipient</span>
                  <span className="font-mono font-medium text-[#12192c] truncate">
                    {userEmail || 'Not set'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5c667d]">Code Vaulting</span>
                  <span className="font-mono font-semibold text-[#166534]">AES-256-GCM</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5c667d]">Visibility</span>
                  <span className="text-[#12192c]">Recipient only after PIN</span>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* ==================== TAB 2: GIFT CARDS REGISTRY ==================== */}
        {activeTab === 'cards' && (
          <section className="bg-white border border-[#1b2d5a]/14 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-[#1b2d5a]/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Gift className="w-4 h-4 text-[#183c94]" />
                <h2 className="font-display text-lg font-bold text-[#12192c]">
                  Assigned & Redeemed Gift Cards
                </h2>
              </div>

              <div className="inline-flex items-center p-1 rounded-lg bg-[#f3efe7]">
                {(['all', 'assigned', 'redeemed'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setCardFilter(status)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                      cardFilter === status
                        ? 'bg-white text-[#12192c] shadow-xs'
                        : 'text-[#5c667d] hover:text-[#12192c]'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {filteredCards.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#5c667d]">
                No gift cards found for this filter. Use <strong className="text-[#12192c]">Assign Reward</strong> to add a real code.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#1b2d5a]/10 bg-[#faf8f3] font-mono text-[10px] tracking-[0.12em] text-[#5c667d] uppercase">
                      <th className="py-3 px-4">Brand</th>
                      <th className="py-3 px-4">Recipient Email</th>
                      <th className="py-3 px-4">Value</th>
                      <th className="py-3 px-4">Country</th>
                      <th className="py-3 px-4">Vault Digest</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Assigned</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1b2d5a]/8">
                    {filteredCards.map((card) => (
                      <tr key={card.giftCardId} className="hover:bg-[#faf8f4]">
                        <td className="py-3.5 px-4 font-display font-bold text-sm text-[#12192c]">
                          {card.brand}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[#2e3852]">
                          {card.assignedUserEmail}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-[#12192c] tabular-nums">
                          {formatCurrencyAmount(card.amount, card.currency)}
                        </td>
                        <td className="py-3.5 px-4 text-[#4a556f]">{card.country}</td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-[#6d778e]">
                          {card.encryptedCodePreview}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-semibold uppercase">
                          <span
                            className={
                              card.status === 'redeemed' ? 'text-[#166534]' : 'text-[#183c94]'
                            }
                          >
                            {card.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[#5c667d] tabular-nums">
                          {formatPassportDate(card.assignedAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {card.status === 'assigned' ? (
                            <button
                              type="button"
                              onClick={() => handleRemoveUnclaimed(card.giftCardId)}
                              disabled={removingId === card.giftCardId}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#9b2c2c]/25 text-[#9b2c2c] hover:bg-[#fdf2f2] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          ) : (
                            <span className="font-mono text-[11px] text-[#6d778e]">Locked</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ==================== TAB 3: USERS DIRECTORY ==================== */}
        {activeTab === 'users' && (
          <section className="bg-white border border-[#1b2d5a]/14 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-[#1b2d5a]/10 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#183c94]" />
              <h2 className="font-display text-lg font-bold text-[#12192c]">
                Passport Holders Directory
              </h2>
            </div>

            {users.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#5c667d]">
                No users have signed into the GigBounty Passport yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#1b2d5a]/10 bg-[#faf8f3] font-mono text-[10px] tracking-[0.12em] text-[#5c667d] uppercase">
                      <th className="py-3 px-4">Holder</th>
                      <th className="py-3 px-4">Google Email</th>
                      <th className="py-3 px-4">User ID</th>
                      <th className="py-3 px-4">PIN Status</th>
                      <th className="py-3 px-4">Assigned / Redeemed</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4 text-right">Quick Assign</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1b2d5a]/8">
                    {users.map((u) => (
                      <tr key={u.uid} className="hover:bg-[#faf8f4]">
                        <td className="py-3.5 px-4 font-semibold text-[#12192c]">
                          {u.displayName}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[#2e3852]">{u.email}</td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-[#6d778e]">
                          {u.uid}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-semibold">
                          <span
                            className={u.pinSetupCompleted ? 'text-[#166534]' : 'text-[#9a5b13]'}
                          >
                            {u.pinSetupCompleted ? 'SET UP' : 'PENDING'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-[#12192c]">
                          {u.assignedCount} / {u.redeemedCount}
                        </td>
                        <td className="py-3.5 px-4 font-mono uppercase text-[#4a556f]">
                          {u.role}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setUserEmail(u.email);
                              setUserId(u.uid);
                              setActiveTab('assign');
                            }}
                            className="px-2.5 py-1.5 rounded border border-[#183c94]/25 text-[#183c94] hover:bg-[#183c94]/6 font-semibold cursor-pointer"
                          >
                            Assign Card
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ==================== TAB 4: REDEMPTION HISTORY ==================== */}
        {activeTab === 'history' && (
          <section className="bg-white border border-[#1b2d5a]/14 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-[#1b2d5a]/10 flex items-center gap-2">
              <History className="w-4 h-4 text-[#183c94]" />
              <h2 className="font-display text-lg font-bold text-[#12192c]">
                Redemption Audit Log
              </h2>
            </div>

            {redemptionHistory.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#5c667d]">
                No gift card codes have been revealed by users yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#1b2d5a]/10 bg-[#faf8f3] font-mono text-[10px] tracking-[0.12em] text-[#5c667d] uppercase">
                      <th className="py-3 px-4">Redemption ID</th>
                      <th className="py-3 px-4">User Email</th>
                      <th className="py-3 px-4">Brand</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Revealed At</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1b2d5a]/8">
                    {redemptionHistory.map((rec) => (
                      <tr key={rec.redemptionId} className="hover:bg-[#faf8f4]">
                        <td className="py-3.5 px-4 font-mono text-[11px] text-[#6d778e]">
                          {rec.redemptionId}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[#12192c]">{rec.userEmail}</td>
                        <td className="py-3.5 px-4 font-display font-bold text-[#12192c]">
                          {rec.brand}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-[#166534] tabular-nums">
                          {formatCurrencyAmount(rec.amount, rec.currency)}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[#5c667d] tabular-nums">
                          {formatPassportDate(rec.redeemedAt)}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-semibold text-[#166534] uppercase">
                          {rec.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
