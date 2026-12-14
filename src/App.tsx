import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen } from 'lucide-react';
import type {
  GiftCardPublic,
  PinStatusResponse,
  RedemptionRecord,
  RevealedGiftCard,
  UserProfile,
} from '../shared/types';
import { AdminDashboard } from './components/AdminDashboard';
import { CuttingMatBackdrop, SunlitLeafShadowOverlay } from './components/CuttingMatBackdrop';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GigBountyLogoImage, PeekingBookEphemera } from './components/GigBountyMark';
import { OpenPassportBook } from './components/OpenPassportBook';
import { PassportBook3D } from './components/PassportBook3D';
import {
  Spread1LeftPage,
  Spread1RightPage,
  Spread2LeftPage,
  Spread2RightPage,
  Spread3LeftPage,
  Spread3RightPage,
  Spread4LeftPage,
  Spread4RightPage,
} from './components/PassportSpreads';
import { ApiError, apiClient } from './lib/apiClient';
import {
  auth,
  googleProvider,
  mirrorRedemptionToFirestore,
  mirrorUserProfileToFirestore,
  testFirestoreConnection,
} from './lib/firebase';
import {
  canAccessSpread,
  getNextAccessibleSpread,
  resolvePostAuthSpread,
  type PassportSpread,
} from './lib/passportNavigation';
import { playCoverTurnSound } from './lib/pageTurnSound';

function isAdminRoutePath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

function GigBountyPassportApp() {
  const [viewMode, setViewMode] = useState<'passport' | 'admin'>(() =>
    isAdminRoutePath(window.location.pathname) ? 'admin' : 'passport',
  );

  // Passport book physical state
  const [spread, setSpread] = useState<PassportSpread>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 1 : 0;
  });
  const [isOpeningCover, setIsOpeningCover] = useState(false);
  const [isReopeningBackCover, setIsReopeningBackCover] = useState(false);
  const [coverDragProgress, setCoverDragProgress] = useState(0);
  const [flipDirection, setFlipDirection] = useState<'next' | 'prev'>('next');
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);

  // Firebase Auth & Server PIN Session state (PIN token kept strictly in JS memory)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [pinStatus, setPinStatus] = useState<PinStatusResponse | null>(null);
  const [pinSessionToken, setPinSessionToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // PIN form submission state
  const [pinSubmitting, setPinSubmitting] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  // Rewards & Redemptions state (strictly empty until server returns real admin-assigned cards)
  const [giftCards, setGiftCards] = useState<GiftCardPublic[]>([]);
  const [redemptionHistory, setRedemptionHistory] = useState<RedemptionRecord[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [rewardsLoading, setRewardsLoading] = useState(false);
  const [revealedMap, setRevealedMap] = useState<Record<string, RevealedGiftCard>>({});
  const [revealing, setRevealing] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);

  // Sync browser back/forward navigation between / and /admin
  useEffect(() => {
    const onPopState = () => {
      setViewMode(isAdminRoutePath(window.location.pathname) ? 'admin' : 'passport');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Validate Firestore connectivity once at boot
  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  const switchViewMode = useCallback((mode: 'passport' | 'admin') => {
    const targetPath = mode === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setViewMode(mode);
  }, []);

  const syncUserWithBackend = useCallback(async (fbUser: User) => {
    const idToken = await fbUser.getIdToken();
    setFirebaseIdToken(idToken);
    const status = await apiClient.syncSession(idToken);
    setUserProfile(status.user);
    setPinStatus(status);
    void mirrorUserProfileToFirestore(status.user);
    return { idToken, status };
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setFirebaseIdToken(null);
        setUserProfile(null);
        setPinStatus(null);
        setPinSessionToken(null);
        setGiftCards([]);
        setRedemptionHistory([]);
        setRevealedMap({});
        setSelectedCardId(null);
        return;
      }

      try {
        await syncUserWithBackend(fbUser);
      } catch (error) {
        setAuthError(
          error instanceof Error ? error.message : 'Unable to verify Google account with server.',
        );
      }
    });
    return unsubscribe;
  }, [syncUserWithBackend]);

  const fetchMyRewards = useCallback(
    async (idTokenOverride?: string, pinTokenOverride?: string) => {
      const idTok = idTokenOverride || (firebaseUser ? await firebaseUser.getIdToken() : firebaseIdToken);
      const pinTok = pinTokenOverride || pinSessionToken;
      if (!idTok || !pinTok) return;

      setRewardsLoading(true);
      setRevealError(null);
      try {
        const data = await apiClient.getMyRewards(idTok, pinTok);
        setGiftCards(data.giftCards);
        setRedemptionHistory(data.redemptionHistory);
        setSelectedCardId((prev) => {
          if (prev && data.giftCards.some((c) => c.giftCardId === prev)) return prev;
          return data.giftCards[0]?.giftCardId || null;
        });
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
          // PIN session expired — return safely to PIN verification page
          setPinSessionToken(null);
          setSpread(2);
          setPinError(error.message);
        } else {
          setRevealError(error instanceof Error ? error.message : 'Unable to load rewards.');
        }
      } finally {
        setRewardsLoading(false);
      }
    },
    [firebaseIdToken, firebaseUser, pinSessionToken],
  );

  // Open Passport Cover -> animate 3D cover opening -> reveal Spread 1 (or current gated spread)
  const handleOpenPassport = useCallback(() => {
    if (spread !== 0 || isOpeningCover) return;
    setBlockedNotice(null);
    playCoverTurnSound('open');
    setIsOpeningCover(true);
  }, [spread, isOpeningCover]);

  const handleOpenAnimationComplete = useCallback(() => {
    setIsOpeningCover(false);
    setCoverDragProgress(0);
    setFlipDirection('next');
    const nextSpread = resolvePostAuthSpread({
      isAuthenticated: Boolean(userProfile),
      isPinVerified: Boolean(pinSessionToken),
    });
    setSpread(nextSpread);
  }, [userProfile, pinSessionToken]);

  const handleReopenFromBack = useCallback(() => {
    if (spread !== 5 || isReopeningBackCover) return;
    setBlockedNotice(null);
    playCoverTurnSound('open');
    setIsReopeningBackCover(true);
  }, [spread, isReopeningBackCover]);

  const handleBackReopenComplete = useCallback(() => {
    setIsReopeningBackCover(false);
    setCoverDragProgress(0);
    setFlipDirection('prev');
    setSpread(4);
  }, []);

  const handleCloseBook = useCallback(() => {
    if (spread !== 0) {
      playCoverTurnSound('close');
    }
    setIsOpeningCover(false);
    setIsReopeningBackCover(false);
    setCoverDragProgress(0);
    setFlipDirection('prev');
    setBlockedNotice(null);
    setSpread(0);
  }, [spread]);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const { status } = await syncUserWithBackend(cred.user);
      setPinError(null);
      setPinSessionToken(null); // Always require PIN verification after sign-in
      if (viewMode === 'passport') {
        setFlipDirection('next');
        setSpread(2);
        if (status.isLocked) {
          setPinError('Your passport is temporarily locked due to repeated incorrect PIN attempts.');
        }
      }
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Google sign-in popup was closed before completing authentication.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Your browser blocked the Google sign-in popup. Allow popups for this site and click Continue with Google again.');
      } else if (code === 'auth/configuration-not-found' || code === 'auth/operation-not-allowed') {
        setAuthError(
          `Firebase Authentication is not enabled yet for project "gigbounty---answer". Open Firebase Console → Authentication → click "Get started" → Sign-in method → enable "Google" → Save, and add "${window.location.hostname}" under Authentication → Settings → Authorized domains.`,
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Add "${window.location.hostname}" to Firebase Console → Authentication → Settings → Authorized domains to enable Google Sign-In on this preview URL.`,
        );
      } else {
        setAuthError(
          error instanceof Error ? error.message : 'Google Sign-In failed. Please try again.',
        );
      }
    } finally {
      setAuthLoading(false);
    }
  }, [syncUserWithBackend, viewMode]);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setPinSessionToken(null);
    setPinError(null);
    setAuthError(null);
    setGiftCards([]);
    setRedemptionHistory([]);
    setRevealedMap({});
    setFlipDirection('prev');
    setSpread(1);
  }, []);

  const handleSetupPin = useCallback(
    async (pin: string, confirmPin: string) => {
      if (!firebaseUser) return;
      setPinSubmitting(true);
      setPinError(null);
      try {
        const idToken = await firebaseUser.getIdToken();
        setFirebaseIdToken(idToken);
        const result = await apiClient.setupPin(idToken, pin, confirmPin);
        setPinSessionToken(result.pinSessionToken);
        setUserProfile(result.user);
        setPinStatus((prev) =>
          prev ? { ...prev, user: result.user, pinSetupCompleted: true, isLocked: false } : prev,
        );
        void mirrorUserProfileToFirestore(result.user);
        await fetchMyRewards(idToken, result.pinSessionToken);
        setFlipDirection('next');
        setSpread(3);
      } catch (error) {
        setPinError(error instanceof Error ? error.message : 'Could not save your passport PIN.');
      } finally {
        setPinSubmitting(false);
      }
    },
    [fetchMyRewards, firebaseUser],
  );

  const handleVerifyPin = useCallback(
    async (pin: string) => {
      if (!firebaseUser) return;
      setPinSubmitting(true);
      setPinError(null);
      try {
        const idToken = await firebaseUser.getIdToken();
        setFirebaseIdToken(idToken);
        const result = await apiClient.verifyPin(idToken, pin);
        setPinSessionToken(result.pinSessionToken);
        setUserProfile(result.user);
        setPinStatus((prev) =>
          prev
            ? {
                ...prev,
                user: result.user,
                isLocked: false,
                lockoutRemainingSeconds: 0,
                attemptsRemaining: 5,
              }
            : prev,
        );
        await fetchMyRewards(idToken, result.pinSessionToken);
        setFlipDirection('next');
        setSpread(3);
      } catch (error) {
        if (error instanceof ApiError) {
          setPinError(error.message);
          const lockoutRemainingSeconds = Number(error.data.lockoutRemainingSeconds || 0);
          const attemptsRemaining =
            typeof error.data.attemptsRemaining === 'number'
              ? error.data.attemptsRemaining
              : undefined;
          setPinStatus((prev) =>
            prev
              ? {
                  ...prev,
                  isLocked: Boolean(error.data.isLocked),
                  lockoutRemainingSeconds,
                  attemptsRemaining:
                    attemptsRemaining !== undefined ? attemptsRemaining : prev.attemptsRemaining,
                }
              : prev,
          );
        } else {
          setPinError('PIN verification failed. Please try again.');
        }
      } finally {
        setPinSubmitting(false);
      }
    },
    [fetchMyRewards, firebaseUser],
  );

  const handleRevealCode = useCallback(
    async (giftCardId: string) => {
      if (!firebaseUser || !pinSessionToken) return;
      setRevealing(true);
      setRevealError(null);
      try {
        const idToken = await firebaseUser.getIdToken();
        setFirebaseIdToken(idToken);
        const revealed = await apiClient.revealGiftCard(idToken, pinSessionToken, giftCardId);
        setRevealedMap((prev) => ({ ...prev, [giftCardId]: revealed }));

        // Refresh cards & history from backend so status updates to redeemed
        await fetchMyRewards(idToken, pinSessionToken);

        void mirrorRedemptionToFirestore({
          redemptionId: `rdm_${giftCardId}`,
          userId: firebaseUser.uid,
          userEmail: (firebaseUser.email || '').toLowerCase(),
          giftCardId: revealed.giftCardId,
          brand: revealed.brand,
          amount: revealed.amount,
          currency: revealed.currency,
          redeemedAt: revealed.redeemedAt,
          status: 'revealed',
        });
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
          setPinSessionToken(null);
          setSpread(2);
          setPinError(error.message);
        } else {
          setRevealError(error instanceof Error ? error.message : 'Unable to reveal gift card code.');
        }
      } finally {
        setRevealing(false);
      }
    },
    [fetchMyRewards, firebaseUser, pinSessionToken],
  );

  const handleLockPin = useCallback(() => {
    setPinSessionToken(null);
    setRevealedMap({});
    setFlipDirection('prev');
    setSpread(2);
  }, []);

  const authGate = {
    isAuthenticated: Boolean(userProfile),
    isPinVerified: Boolean(pinSessionToken),
  };

  const handleNavigateSpread = useCallback(
    (target: PassportSpread) => {
      const check = canAccessSpread(target, authGate);
      if (!check.allowed) {
        setBlockedNotice(check.reason || 'Complete the current verification step first.');
        return;
      }
      setBlockedNotice(null);
      setFlipDirection(target >= spread ? 'next' : 'prev');
      setSpread(target);
      if (target === 3 && pinSessionToken) {
        void fetchMyRewards();
      }
    },
    [authGate, fetchMyRewards, pinSessionToken, spread],
  );

  const handleStepPage = useCallback(
    (direction: 'next' | 'prev') => {
      const res = getNextAccessibleSpread(spread, direction, authGate);
      if (res.blockedReason) {
        setBlockedNotice(res.blockedReason);
        return;
      }
      setBlockedNotice(null);
      if ((res.target === 0 || res.target === 5) && spread !== res.target) {
        playCoverTurnSound('close');
      }
      setCoverDragProgress(0);
      setFlipDirection(direction);
      setSpread(res.target);
      if (res.target === 3 && pinSessionToken) {
        void fetchMyRewards();
      }
    },
    [authGate, fetchMyRewards, pinSessionToken, spread],
  );

  // Keyboard Enter/Space/Arrow on closed Front Cover (0) or Back Cover (5)
  useEffect(() => {
    if (viewMode !== 'passport' || (spread !== 0 && spread !== 5)) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'BUTTON' || tag === 'A') return;
      if (spread === 0 && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) {
        e.preventDefault();
        handleOpenPassport();
      } else if (spread === 5 && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        handleReopenFromBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleOpenPassport, handleReopenFromBack, spread, viewMode]);

  if (viewMode === 'admin') {
    return (
      <AdminDashboard
        firebaseIdToken={firebaseIdToken}
        googleUser={userProfile}
        onGoogleSignIn={handleGoogleSignIn}
        onReturnToPassport={() => switchViewMode('passport')}
      />
    );
  }

  const selectedCard =
    giftCards.find((c) => c.giftCardId === selectedCardId) || giftCards[0] || null;
  const activeRevealedCard = selectedCard ? revealedMap[selectedCard.giftCardId] || null : null;

  let leftPageNode: React.ReactNode = null;
  let rightPageNode: React.ReactNode = null;

  if (spread === 1) {
    leftPageNode = <Spread1LeftPage user={userProfile} />;
    rightPageNode = (
      <Spread1RightPage
        user={userProfile}
        authLoading={authLoading}
        authError={authError}
        onGoogleSignIn={handleGoogleSignIn}
        onContinueToPin={() => handleNavigateSpread(2)}
        onSignOut={handleSignOut}
      />
    );
  } else if (spread === 2) {
    leftPageNode = (
      <Spread2LeftPage
        user={userProfile}
        pinStatus={pinStatus}
        isPinVerified={Boolean(pinSessionToken)}
      />
    );
    rightPageNode = (
      <Spread2RightPage
        user={userProfile}
        pinStatus={pinStatus}
        isPinVerified={Boolean(pinSessionToken)}
        submitting={pinSubmitting}
        error={pinError}
        onSetupPin={handleSetupPin}
        onVerifyPin={handleVerifyPin}
        onOpenRewards={() => handleNavigateSpread(3)}
      />
    );
  } else if (spread === 3) {
    leftPageNode = (
      <Spread3LeftPage
        user={userProfile}
        giftCards={giftCards}
        selectedCardId={selectedCard?.giftCardId || null}
        loading={rewardsLoading}
        onSelectCard={(id) => {
          setSelectedCardId(id);
          setRevealError(null);
        }}
        onRefresh={() => void fetchMyRewards()}
      />
    );
    rightPageNode = (
      <Spread3RightPage
        giftCard={selectedCard}
        revealedCard={activeRevealedCard}
        revealing={revealing}
        revealError={revealError}
        onRevealCode={handleRevealCode}
      />
    );
  } else if (spread === 4) {
    leftPageNode = (
      <Spread4LeftPage
        redemptionHistory={redemptionHistory}
        giftCardsCount={giftCards.length}
      />
    );
    rightPageNode = (
      <Spread4RightPage
        user={userProfile}
        onLockPin={handleLockPin}
        onCloseBook={handleCloseBook}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div
      className="relative min-h-screen w-full flex flex-col justify-between overflow-x-hidden"
      data-book-state={
        spread === 0
          ? isOpeningCover
            ? 'opening'
            : 'closed'
          : spread === 5
            ? isReopeningBackCover
              ? 'reopening-back'
              : 'back-cover'
            : `spread-${spread}`
      }
    >
      <CuttingMatBackdrop />

      {/* Minimal Studio Top Bar (unobtrusive over the cutting mat) */}
      <header className="relative z-20 w-full max-w-[1440px] mx-auto px-5 sm:px-9 pt-3.5 pb-1 flex items-center justify-between gap-6">
        <button
          type="button"
          onClick={() => switchViewMode('admin')}
          className="inline-flex items-center gap-2 font-sans text-sm font-extrabold tracking-[0.14em] text-[#f3faf5] uppercase whitespace-nowrap shrink-0 hover:text-white transition-colors cursor-pointer bg-transparent border-0 p-0"
        >
          <GigBountyLogoImage className="w-6 h-6" rounded="rounded-md" />
          <span>GIGBOUNTY</span>
        </button>

        <div className="flex items-center gap-3 shrink-0">
          {userProfile && (
            <span className="hidden sm:inline font-mono text-xs text-[#e5f7ec] truncate max-w-[210px]">
              {userProfile.email}
            </span>
          )}
        </div>
      </header>

      {/* Centered 3D Physical Passport Stage */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center py-2 sm:py-4">
        <AnimatePresence mode="wait">
          {spread === 0 ? (
            <motion.div
              key="closed-passport-cover"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 1.03 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-[740px] mx-auto px-4 flex flex-col items-center"
            >
              <div className="relative w-full flex items-center justify-center">
                {/* Peeking vintage postcards & barcode stub behind closed cover (fades cleanly when dragging/opening) */}
                {!isOpeningCover && (
                  <div
                    className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[280px] sm:w-[330px] h-[405px] sm:h-[472px] transition-opacity duration-150"
                    style={{ opacity: Math.max(0, 1 - coverDragProgress * 4) }}
                  >
                    <PeekingBookEphemera mode="closed" />
                  </div>
                )}
                <PassportBook3D
                  key="front-cover-3d"
                  side="front"
                  isOpening={isOpeningCover}
                  holderName={userProfile?.displayName || 'GIGBOUNTY REWARDS'}
                  onBookClick={handleOpenPassport}
                  onOpenAnimationComplete={handleOpenAnimationComplete}
                  onDragProgressChange={setCoverDragProgress}
                />
              </div>

              <div className="mt-1 sm:mt-2 flex flex-col items-center text-center relative z-20">
                <button
                  type="button"
                  onClick={handleOpenPassport}
                  disabled={isOpeningCover}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#f5f2ea] hover:bg-white active:scale-[0.98] text-[#171717] font-sans font-bold text-xs sm:text-sm tracking-[0.12em] uppercase shadow-[0_14px_28px_rgba(6,28,16,0.42)] transition-all cursor-pointer disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                >
                  <BookOpen className="w-4 h-4 text-[#344ad1]" />
                  <span>{isOpeningCover ? 'OPENING PASSPORT...' : 'OPEN YOUR PASSPORT'}</span>
                </button>
              </div>
            </motion.div>
          ) : spread === 5 ? (
            <motion.div
              key="closed-passport-back-cover"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 1.03 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-[740px] mx-auto px-4 flex flex-col items-center"
            >
              <div className="relative w-full flex items-center justify-center">
                {!isReopeningBackCover && (
                  <div
                    className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[280px] sm:w-[330px] h-[405px] sm:h-[472px] transition-opacity duration-150"
                    style={{ opacity: Math.max(0, 1 - coverDragProgress * 4) }}
                  >
                    <PeekingBookEphemera mode="closed" />
                  </div>
                )}
                <PassportBook3D
                  key="back-cover-3d"
                  side="back"
                  isOpening={isReopeningBackCover}
                  holderName={userProfile?.displayName || 'GIGBOUNTY REWARDS'}
                  onBookClick={handleReopenFromBack}
                  onOpenAnimationComplete={handleBackReopenComplete}
                  onDragProgressChange={setCoverDragProgress}
                />
              </div>

              <div className="mt-1 sm:mt-2 flex items-center justify-center gap-3 relative z-20">
                <button
                  type="button"
                  onClick={handleReopenFromBack}
                  disabled={isReopeningBackCover}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#f5f2ea] hover:bg-white active:scale-[0.98] text-[#171717] font-sans font-bold text-xs sm:text-sm tracking-[0.12em] uppercase shadow-[0_14px_28px_rgba(6,28,16,0.42)] transition-all cursor-pointer disabled:opacity-70"
                >
                  <BookOpen className="w-4 h-4 text-[#344ad1]" />
                  <span>{isReopeningBackCover ? 'OPENING PAGES...' : 'REOPEN LAST PAGE'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloseBook}
                  disabled={isReopeningBackCover}
                  className="inline-flex items-center gap-2 px-4 py-3.5 rounded-lg bg-[#163f29]/82 hover:bg-[#113220] border border-white/22 text-[#eefaf2] font-sans font-semibold text-xs tracking-[0.08em] uppercase transition-colors cursor-pointer backdrop-blur-xs"
                >
                  <span>Front Cover</span>
                </button>
              </div>
            </motion.div>
          ) : (
            <OpenPassportBook
              key="open-passport-spread"
              spread={spread}
              flipDirection={flipDirection}
              authGate={authGate}
              leftPage={leftPageNode}
              rightPage={rightPageNode}
              blockedNotice={blockedNotice}
              onNavigateSpread={handleNavigateSpread}
              onStepPage={handleStepPage}
              onCloseBook={handleCloseBook}
            />
          )}
        </AnimatePresence>
      </main>

      {/* Authentic Wrapped Corner Desk Imprint (Bottom-Left Logo + Bottom-Right URL) */}
      <footer className="relative z-20 w-full max-w-[1440px] mx-auto px-5 sm:px-9 pb-3 pt-1 flex items-center justify-between text-xs text-white/90">
        <div className="inline-flex items-center gap-2">
          <GigBountyLogoImage className="w-6 h-6" rounded="rounded-md" />
          <span className="font-mono text-[11px] tracking-[0.14em] uppercase opacity-85">
            GIGBOUNTY
          </span>
        </div>
        <span className="font-sans text-[13px] font-medium tracking-tight opacity-90">
          gigbounty.app/passport
        </span>
      </footer>

      {/* Signature Natural Dappled Sunlight & Tree-Leaf Shadow Overlay over Mat & Book */}
      <SunlitLeafShadowOverlay />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GigBountyPassportApp />
    </ErrorBoundary>
  );
}
