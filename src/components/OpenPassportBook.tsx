import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { BookMarked, BookOpen, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import {
  PASSPORT_SPREADS,
  canAccessSpread,
  type PassportAuthGate,
  type PassportSpread,
} from '../lib/passportNavigation';
import { playCoverTurnSound, playPageTurnSound } from '../lib/pageTurnSound';
import { getBackCoverDataUrl, getFrontCoverDataUrl } from '../lib/coverArtwork';
import { PeekingBookEphemera, PerforatedMarginPunch } from './GigBountyMark';

interface OpenPassportBookProps {
  spread: PassportSpread;
  flipDirection: 'next' | 'prev';
  authGate: PassportAuthGate;
  leftPage: React.ReactNode;
  rightPage: React.ReactNode;
  prevLeftPage?: React.ReactNode;
  prevRightPage?: React.ReactNode;
  nextLeftPage?: React.ReactNode;
  nextRightPage?: React.ReactNode;
  holderName?: string;
  blockedNotice: string | null;
  onNavigateSpread: (target: PassportSpread) => void;
  onStepPage: (direction: 'next' | 'prev') => void;
  onCloseBook: () => void;
}

const SPREAD_PAPER_COLORS: Record<
  PassportSpread,
  { leftBg: string; rightBg: string; rightDarkPunch: boolean }
> = {
  0: { leftBg: '#22367c', rightBg: '#22367c', rightDarkPunch: false },
  // Spread 1: Warm archival cream on both pages
  1: { leftBg: '#f3efe6', rightBg: '#f5f2ea', rightDarkPunch: true },
  // Spread 2: Vibrant editorial sunflower gold left + archival cream right
  2: { leftBg: '#f1cb4c', rightBg: '#f5f2ea', rightDarkPunch: true },
  // Spread 3: Rich royal cobalt blue left + archival cream right
  3: { leftBg: '#4359e6', rightBg: '#f5f2ea', rightDarkPunch: true },
  // Spread 4: Warm archival cream exit & archive spread
  4: { leftBg: '#f3efe6', rightBg: '#f5f2ea', rightDarkPunch: true },
  // Spread 5: Royal-indigo leather back cover
  5: { leftBg: '#22367c', rightBg: '#22367c', rightDarkPunch: false },
};

const INTERACTIVE_DRAG_GUARD_SELECTOR =
  'button, input, a, textarea, select, label, [role="button"], [data-testid="revealed-redeem-code"], [data-no-page-drag="true"]';

interface LivePageDragState {
  dir: 'next' | 'prev';
  progress: number;
  blocked: boolean;
}

interface SpreadSnapshot {
  spread: PassportSpread;
  leftPage: React.ReactNode;
  rightPage: React.ReactNode;
  leftBg: string;
  rightBg: string;
  rightDarkPunch: boolean;
}

interface ActivePageTurn {
  id: number;
  dir: 'next' | 'prev';
  fromAngle: number;
  toAngle: number;
  duration: number;
  outgoing: SpreadSnapshot;
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1024,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return isDesktop;
}

export function OpenPassportBook({
  spread,
  authGate,
  leftPage,
  rightPage,
  prevLeftPage,
  prevRightPage,
  nextLeftPage,
  nextRightPage,
  holderName = 'GIGBOUNTY REWARDS',
  blockedNotice,
  onNavigateSpread,
  onStepPage,
  onCloseBook,
}: OpenPassportBookProps) {
  const isDesktop = useIsDesktop();
  const [mobileSide, setMobileSide] = useState<'left' | 'right'>('right');
  const [trackedSpread, setTrackedSpread] = useState<PassportSpread>(spread);
  const [activeTurn, setActiveTurn] = useState<ActivePageTurn | null>(null);
  const [dragState, setDragState] = useState<LivePageDragState | null>(null);

  const frontCoverImgUrl = useMemo(() => getFrontCoverDataUrl(holderName), [holderName]);
  const backCoverImgUrl = useMemo(() => getBackCoverDataUrl(), []);

  const turnCounterRef = useRef(0);
  const prevSoundSpreadRef = useRef<PassportSpread>(spread);
  const bookSurfaceRef = useRef<HTMLDivElement>(null);
  const releaseSweepRef = useRef<{ fromAngle: number } | null>(null);

  const initialPalette = SPREAD_PAPER_COLORS[spread] || SPREAD_PAPER_COLORS[1];
  const committedSnapshotRef = useRef<SpreadSnapshot>({
    spread,
    leftPage,
    rightPage,
    leftBg: initialPalette.leftBg,
    rightBg: initialPalette.rightBg,
    rightDarkPunch: initialPalette.rightDarkPunch,
  });

  const dragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    bookWidth: number;
    active: boolean;
    dir: 'next' | 'prev';
    progress: number;
    blocked: boolean;
    startedOnFrontCover: boolean;
    startedOnBackCover: boolean;
  } | null>(null);

  // Synchronous spread-change handoff BEFORE paint: prevents any 1-frame flash, double cover, or remount refresh!
  if (spread !== trackedSpread) {
    const outgoing = committedSnapshotRef.current;
    const dir: 'next' | 'prev' = spread >= trackedSpread ? 'next' : 'prev';
    const released = releaseSweepRef.current;
    releaseSweepRef.current = null;

    const defaultFrom = dir === 'next' ? 0 : -180;
    const toAngle = dir === 'next' ? -180 : 0;
    const fromAngle = released ? released.fromAngle : defaultFrom;
    const remainingDeg = Math.abs(toAngle - fromAngle);
    const desktopNow = typeof window === 'undefined' || window.innerWidth >= 1024;
    const isCoverTransition =
      (outgoing.spread === 0 && spread === 1) ||
      (outgoing.spread === 1 && spread === 0) ||
      (outgoing.spread === 4 && spread === 5) ||
      (outgoing.spread === 5 && spread === 4);
    const isAdjacentOrInner =
      isCoverTransition || (outgoing.spread >= 1 && outgoing.spread <= 4 && spread >= 1 && spread <= 4);

    setTrackedSpread(spread);
    setMobileSide('right');
    setDragState(null);
    dragSessionRef.current = null;

    if (desktopNow && remainingDeg >= 8 && outgoing.spread !== spread && isAdjacentOrInner) {
      turnCounterRef.current += 1;
      const remainingRatio = Math.max(0.24, remainingDeg / 180);
      const baseDuration = isCoverTransition ? 0.52 : 0.42;
      setActiveTurn({
        id: turnCounterRef.current,
        dir,
        fromAngle,
        toAngle,
        duration: Number((baseDuration * remainingRatio).toFixed(2)),
        outgoing,
      });
    } else {
      setActiveTurn(null);
    }
  }

  // Keep latest live snapshot for the current spread ready for the next turn
  const currentPaletteForSync = SPREAD_PAPER_COLORS[spread] || SPREAD_PAPER_COLORS[1];
  useEffect(() => {
    committedSnapshotRef.current = {
      spread,
      leftPage,
      rightPage,
      leftBg: currentPaletteForSync.leftBg,
      rightBg: currentPaletteForSync.rightBg,
      rightDarkPunch: currentPaletteForSync.rightDarkPunch,
    };
  }, [
    spread,
    leftPage,
    rightPage,
    currentPaletteForSync.leftBg,
    currentPaletteForSync.rightBg,
    currentPaletteForSync.rightDarkPunch,
  ]);

  // Play tactile cover / page-turn audio when spread changes
  useEffect(() => {
    const prev = prevSoundSpreadRef.current;
    if (prev !== spread) {
      prevSoundSpreadRef.current = spread;
      if (prev === 0 || prev === 5) {
        playCoverTurnSound('open');
      } else if (spread === 0 || spread === 5) {
        playCoverTurnSound('close');
      } else {
        playPageTurnSound(spread >= prev ? 'next' : 'prev');
      }
    }
  }, [spread]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      if (spread === 0 && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) {
        if (target?.tagName === 'BUTTON' || target?.tagName === 'A') return;
        e.preventDefault();
        onStepPage('next');
      } else if (spread === 5 && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowLeft')) {
        if (target?.tagName === 'BUTTON' || target?.tagName === 'A') return;
        e.preventDefault();
        onStepPage('prev');
      } else if (spread >= 1 && spread <= 4) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          onStepPage('next');
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onStepPage('prev');
        } else if (e.key === 'Escape') {
          e.preventDefault();
          onCloseBook();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [spread, onStepPage, onCloseBook]);

  const handleBookPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_DRAG_GUARD_SELECTOR)) return;

    const surface = bookSurfaceRef.current;
    if (!surface) return;
    const rect = surface.getBoundingClientRect();

    const startedOnFrontCover = Boolean(target?.closest('[data-testid="closed-front-cover"]'));
    const startedOnBackCover = Boolean(target?.closest('[data-testid="closed-back-cover"]'));

    // When closed, only initiate drag/click from the actual closed cover (ignore empty cutting mat half)
    if (spread === 0 && !startedOnFrontCover) return;
    if (spread === 5 && !startedOnBackCover) return;

    dragSessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      bookWidth: Math.max(rect.width, 320),
      active: false,
      dir: 'next',
      progress: 0,
      blocked: false,
      startedOnFrontCover,
      startedOnBackCover,
    };
  };

  const handleBookPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;

    const dx = e.clientX - session.startX;
    const dy = e.clientY - session.startY;

    if (!session.active) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        dragSessionRef.current = null;
        return;
      }
      const initialDir: 'next' | 'prev' = dx < 0 ? 'next' : 'prev';
      // Closed front cover can only be dragged leftwards ('next' to open)
      if (spread === 0 && initialDir === 'prev') return;
      // Closed back cover can only be dragged rightwards ('prev' to reopen)
      if (spread === 5 && initialDir === 'next') return;

      session.active = true;
      setActiveTurn(null);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported in synthetic test events
      }
    }

    const dir: 'next' | 'prev' = dx < 0 ? 'next' : 'prev';
    if ((spread === 0 && dir === 'prev') || (spread === 5 && dir === 'next')) {
      session.progress = 0;
      setDragState(null);
      return;
    }

    const rawProgress = Math.min(1, Math.max(0, Math.abs(dx) / (session.bookWidth * 0.56)));

    let blocked = false;
    let progress = rawProgress;

    if (dir === 'next') {
      const candidate = Math.min(5, spread + 1) as PassportSpread;
      const access = canAccessSpread(candidate, authGate);
      if (!access.allowed) {
        blocked = true;
        // Soft physical peel resistance against locked pages (~14% max)
        progress = Math.min(0.14, rawProgress * 0.28);
      }
    }

    session.dir = dir;
    session.progress = progress;
    session.blocked = blocked;
    setDragState({ dir, progress, blocked });
  };

  const finalizeBookPointerDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    dragSessionRef.current = null;

    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }

    // Clean click (without drag) on closed Front Cover or Back Cover opens smoothly!
    if (!session.active) {
      setDragState(null);
      if (!cancelled) {
        if (spread === 0 && session.startedOnFrontCover) {
          onStepPage('next');
        } else if (spread === 5 && session.startedOnBackCover) {
          onStepPage('prev');
        }
      }
      return;
    }

    if (cancelled) {
      setDragState(null);
      return;
    }

    const { dir, progress, blocked } = session;
    setDragState(null);

    if (blocked) {
      if (progress > 0.05) {
        onStepPage('next');
      }
      return;
    }

    if (progress < 0.22) {
      return;
    }

    if (window.innerWidth < 1024 && spread >= 1 && spread <= 4) {
      if (dir === 'next' && mobileSide === 'left') {
        setMobileSide('right');
        playPageTurnSound('next');
        return;
      }
      if (dir === 'prev' && mobileSide === 'right') {
        setMobileSide('left');
        playPageTurnSound('prev');
        return;
      }
    }

    releaseSweepRef.current = {
      fromAngle: dir === 'next' ? -progress * 180 : -180 + progress * 180,
    };
    onStepPage(dir);
  };

  const activeMeta = PASSPORT_SPREADS.find((s) => s.spread === spread) || PASSPORT_SPREADS[0];
  const palette = SPREAD_PAPER_COLORS[spread] || SPREAD_PAPER_COLORS[1];

  // Live drag geometry & cover detection
  const isDraggingActive = Boolean(dragState && dragState.progress > 0.01);
  const liveDragAngle = dragState
    ? dragState.dir === 'next'
      ? -dragState.progress * 180
      : -180 + dragState.progress * 180
    : 0;
  const liveDragTargetSpread: PassportSpread | null = dragState
    ? dragState.dir === 'next'
      ? (Math.min(5, spread + 1) as PassportSpread)
      : (Math.max(0, spread - 1) as PassportSpread)
    : null;
  const liveDragTargetPalette =
    liveDragTargetSpread !== null
      ? SPREAD_PAPER_COLORS[liveDragTargetSpread] || SPREAD_PAPER_COLORS[1]
      : palette;

  const isOpeningFrontCoverDrag = Boolean(
    isDraggingActive && dragState?.dir === 'next' && spread === 0,
  );
  const isClosingFrontCoverDrag = Boolean(
    isDraggingActive && dragState?.dir === 'prev' && spread === 1,
  );
  const isClosingBackCoverDrag = Boolean(
    isDraggingActive && dragState?.dir === 'next' && spread === 4 && !dragState.blocked,
  );
  const isReopeningBackCoverDrag = Boolean(
    isDraggingActive && dragState?.dir === 'prev' && spread === 5,
  );

  const liveFrontIsLeatherCover = isOpeningFrontCoverDrag || isClosingFrontCoverDrag;
  const liveBackIsLeatherCover = isClosingBackCoverDrag || isReopeningBackCoverDrag;
  const liveLeafIsCover = liveFrontIsLeatherCover || liveBackIsLeatherCover;

  const liveFrontBg = dragState
    ? dragState.dir === 'next'
      ? palette.rightBg
      : liveDragTargetPalette.rightBg
    : palette.rightBg;
  const liveBackBg = dragState
    ? dragState.dir === 'next'
      ? liveDragTargetPalette.leftBg
      : palette.leftBg
    : palette.leftBg;
  const liveLiftIntensity = dragState ? Math.sin(dragState.progress * Math.PI) : 0;

  // Active click/release turn cover detection
  const activeTurnIsOpeningFront = Boolean(
    activeTurn && activeTurn.outgoing.spread === 0 && spread === 1,
  );
  const activeTurnIsClosingFront = Boolean(
    activeTurn && activeTurn.outgoing.spread === 1 && spread === 0,
  );
  const activeTurnIsClosingBack = Boolean(
    activeTurn && activeTurn.outgoing.spread === 4 && spread === 5,
  );
  const activeTurnIsReopeningBack = Boolean(
    activeTurn && activeTurn.outgoing.spread === 5 && spread === 4,
  );
  const activeTurnFrontIsLeather = activeTurnIsOpeningFront || activeTurnIsClosingFront;
  const activeTurnBackIsLeather = activeTurnIsClosingBack || activeTurnIsReopeningBack;
  const activeTurnIsCover = activeTurnFrontIsLeather || activeTurnBackIsLeather;

  // Single-half leather rim & cutting-mat exposure states
  const isFrontCoverMode =
    spread === 0 ||
    isOpeningFrontCoverDrag ||
    isClosingFrontCoverDrag ||
    activeTurnIsOpeningFront ||
    activeTurnIsClosingFront;
  const isBackCoverMode =
    spread === 5 ||
    isClosingBackCoverDrag ||
    isReopeningBackCoverDrag ||
    activeTurnIsClosingBack ||
    activeTurnIsReopeningBack;

  // Hide static half behind lifting leaf or when closed onto the opposite half
  const hideStaticLeft =
    spread === 0 ||
    isClosingFrontCoverDrag ||
    isOpeningFrontCoverDrag ||
    activeTurnIsOpeningFront ||
    activeTurnIsClosingFront ||
    Boolean(isDraggingActive && dragState?.dir === 'prev' && spread >= 1 && spread <= 4);

  const hideStaticRight =
    spread === 5 ||
    isClosingBackCoverDrag ||
    isReopeningBackCoverDrag ||
    activeTurnIsClosingBack ||
    activeTurnIsReopeningBack ||
    Boolean(isDraggingActive && dragState?.dir === 'next' && spread >= 1 && spread <= 4);

  // Smooth horizontal centering glide on desktop:
  // Closed Front Cover occupies right half -> translateX(-25%) centers it smoothly!
  // Closed Back Cover occupies left half -> translateX(+25%) centers it smoothly!
  // Open spreads (1..4) occupy full width -> translateX(0%) centers them!
  let desktopShiftPercent = 0;
  if (isOpeningFrontCoverDrag && dragState) {
    desktopShiftPercent = -25 * (1 - dragState.progress);
  } else if (isClosingFrontCoverDrag && dragState) {
    desktopShiftPercent = -25 * dragState.progress;
  } else if (isClosingBackCoverDrag && dragState) {
    desktopShiftPercent = 25 * dragState.progress;
  } else if (isReopeningBackCoverDrag && dragState) {
    desktopShiftPercent = 25 * (1 - dragState.progress);
  } else if (spread === 0) {
    desktopShiftPercent = -25;
  } else if (spread === 5) {
    desktopShiftPercent = 25;
  }
  const appliedShiftPercent = isDesktop ? desktopShiftPercent : 0;

  // Determine peeking ephemera alignment
  const ephemeraMode: 'open' | 'closed-front' | 'closed-back' =
    spread === 0 && !isOpeningFrontCoverDrag
      ? 'closed-front'
      : spread === 5 && !isReopeningBackCoverDrag
        ? 'closed-back'
        : 'open';

  // Determine what renders on static right half (closed front cover vs open right page)
  const showIdleFrontCoverOnRight =
    spread === 0 && !isOpeningFrontCoverDrag && !activeTurnIsClosingFront;
  const showIdleBackCoverOnLeft =
    spread === 5 && !isReopeningBackCoverDrag && !activeTurnIsClosingBack;

  return (
    <div className="w-full max-w-[980px] mx-auto px-3 sm:px-8 overflow-visible">
      {/* Mobile single-page folio toggle (only visible below lg on open spreads 1..4) */}
      {spread >= 1 && spread <= 4 && (
        <div className="flex lg:hidden items-center justify-center gap-1.5 mb-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-[#163f29]/85 border border-white/20 backdrop-blur-xs">
            <button
              type="button"
              onClick={() => {
                if (mobileSide !== 'left') playPageTurnSound('prev');
                setMobileSide('left');
              }}
              className={`px-3.5 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mobileSide === 'left'
                  ? 'bg-[#f5f2ea] text-[#171717]'
                  : 'text-[#e3f7eb] hover:text-white'
              }`}
            >
              Page {activeMeta.leftPageNum}
            </button>
            <button
              type="button"
              onClick={() => {
                if (mobileSide !== 'right') playPageTurnSound('next');
                setMobileSide('right');
              }}
              className={`px-3.5 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mobileSide === 'right'
                  ? 'bg-[#f5f2ea] text-[#171717]'
                  : 'text-[#e3f7eb] hover:text-white'
              }`}
            >
              Page {activeMeta.rightPageNum}
            </button>
          </div>
        </div>
      )}

      {/* Physical Unified Wrapped Passport Book Stage — smoothly glides to center when closed on Front or Back Cover! */}
      <div
        data-testid="passport-book-stage"
        className="book-stage-3d relative z-30 my-2 overflow-visible will-change-transform"
        style={{
          transform: `translate3d(${appliedShiftPercent.toFixed(2)}%, 0, 0)`,
          transition: isDraggingActive
            ? 'none'
            : 'transform 0.54s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Authentic peeking vintage postcards, ticket stubs & stickers behind the book */}
        <PeekingBookEphemera
          mode={ephemeraMode}
          hideLeftEdge={isFrontCoverMode}
          hideRightEdge={isBackCoverMode}
        />

        {/* Crisp Royal-Indigo Outer Leather Rim Wrapper (overflow-visible so 3D turning leaves NEVER clip top/bottom!) */}
        <div
          className={`relative z-10 p-[5px] sm:p-[6px] overflow-visible ${
            spread === 0 || spread === 5 ? 'max-w-[468px] mx-auto lg:max-w-none' : ''
          }`}
        >
          {/* Dynamic Outer Leather Rim & Desk Shadow — hugs ONLY the closed half on cover states so real cutting mat shines! */}
          <div
            aria-hidden="true"
            className={`wrapped-leather-rim pointer-events-none absolute inset-y-0 z-0 ${
              isFrontCoverMode
                ? 'inset-x-0 lg:left-[calc(50%-3px)] lg:right-0 rounded-[20px] sm:rounded-[24px] lg:rounded-l-[4px] lg:rounded-r-[24px]'
                : isBackCoverMode
                  ? 'inset-x-0 lg:left-0 lg:right-[calc(50%-3px)] rounded-[20px] sm:rounded-[24px] lg:rounded-r-[4px] lg:rounded-l-[24px]'
                  : 'inset-x-0 rounded-[20px] sm:rounded-[24px]'
            }`}
          />

          {/* White top & bottom center spine thread notches (open spreads only) */}
          {!isFrontCoverMode && !isBackCoverMode && (
            <>
              <div
                className="hidden lg:block absolute top-0 left-1/2 -translate-x-1/2 w-[5px] h-[7px] bg-[#eae6dc] rounded-b-[2px] z-30 pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="hidden lg:block absolute bottom-0 left-1/2 -translate-x-1/2 w-[5px] h-[7px] bg-[#eae6dc] rounded-t-[2px] z-30 pointer-events-none"
                aria-hidden="true"
              />
            </>
          )}

          {/* Unified Book Surface — overflow-visible so 3D perspective page turns extend freely over cutting mat */}
          <div
            ref={bookSurfaceRef}
            data-testid="open-passport-surface"
            data-page-dragging={dragState ? dragState.dir : 'idle'}
            onPointerDown={handleBookPointerDown}
            onPointerMove={handleBookPointerMove}
            onPointerUp={(e) => finalizeBookPointerDrag(e, false)}
            onPointerCancel={(e) => finalizeBookPointerDrag(e, true)}
            className={`relative z-10 grid grid-cols-1 lg:grid-cols-2 min-h-[530px] sm:min-h-[570px] rounded-[15px] sm:rounded-[18px] overflow-visible touch-pan-y ${
              dragState
                ? 'cursor-grabbing select-none'
                : spread === 0 || spread === 5
                  ? 'cursor-pointer'
                  : 'cursor-grab'
            }`}
            style={{ perspective: '1900px', perspectiveOrigin: '50% 50%' }}
          >
            {/* Center Saddle-Stitched Spine Valley + 5 Crisp White Binding Thread Stitches (open spreads) */}
            {!isFrontCoverMode && !isBackCoverMode ? (
              <div
                className="hidden lg:flex flex-col items-center justify-between py-14 pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-10 z-20"
                style={{
                  background:
                    'linear-gradient(to right, rgba(12,18,36,0) 0%, rgba(12,18,36,0.09) 34%, rgba(10,15,30,0.28) 49%, rgba(8,12,24,0.38) 50%, rgba(10,15,30,0.24) 51%, rgba(12,18,36,0.08) 66%, rgba(12,18,36,0) 100%)',
                }}
                aria-hidden="true"
              >
                {[0, 1, 2, 3, 4].map((idx) => (
                  <span
                    key={idx}
                    className="w-[2.5px] h-7 rounded-full bg-[#f4f1e8]/92 shadow-[0_0_2px_rgba(0,0,0,0.45)]"
                  />
                ))}
              </div>
            ) : (
              /* Crisp single-edge blue leather spine strip during cover lifts */
              <div
                className="hidden lg:block pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-[6px] z-20"
                style={{
                  background: 'linear-gradient(to right, #182b6e 0%, #274199 50%, #14245c 100%)',
                }}
                aria-hidden="true"
              />
            )}

            {/* Live Cursor-Following 3D Hinged Turning Page / Cover Leaf (desktop) */}
            {isDraggingActive && dragState && (
              <>
                {/* Underlying exposed page on the lifted half (inner page turns + opening front/back cover!) */}
                {!isClosingFrontCoverDrag && !isClosingBackCoverDrag && (
                  <div
                    aria-hidden="true"
                    data-testid="live-page-reveal"
                    className={`hidden lg:flex flex-col pointer-events-none select-none absolute top-0 bottom-0 w-1/2 z-[18] overflow-hidden ${
                      dragState.dir === 'next'
                        ? 'left-1/2 rounded-r-[15px] sm:rounded-r-[18px]'
                        : 'left-0 rounded-l-[15px] sm:rounded-l-[18px]'
                    }`}
                    style={{
                      background: dragState.blocked
                        ? '#eae5d9'
                        : dragState.dir === 'next'
                          ? liveDragTargetPalette.rightBg
                          : liveDragTargetPalette.leftBg,
                      boxShadow:
                        dragState.dir === 'next'
                          ? 'inset 22px 0 34px rgba(10, 16, 36, 0.2)'
                          : 'inset -22px 0 34px rgba(10, 16, 36, 0.2)',
                    }}
                  >
                    {!dragState.blocked && dragState.dir === 'next' && spread < 4 && nextRightPage && (
                      <div className="passport-sheet-right relative flex-1 p-6 sm:p-8 lg:p-9 lg:pl-10 lg:pr-11 flex flex-col min-h-[520px] sm:min-h-[570px] overflow-hidden">
                        <PerforatedMarginPunch
                          word="GIGBOUNTY"
                          darkText={liveDragTargetPalette.rightDarkPunch}
                        />
                        {nextRightPage}
                      </div>
                    )}
                    {!dragState.blocked && dragState.dir === 'prev' && spread > 1 && prevLeftPage && (
                      <div className="passport-sheet-left relative flex-1 p-6 sm:p-8 lg:p-9 lg:pr-10 flex flex-col min-h-[520px] sm:min-h-[570px] overflow-hidden">
                        {prevLeftPage}
                      </div>
                    )}
                  </div>
                )}

                {/* Dynamic soft cast shadow strictly over the flat book surface */}
                <div
                  aria-hidden="true"
                  className={`hidden lg:block pointer-events-none absolute inset-y-0 z-[25] overflow-hidden ${
                    isFrontCoverMode
                      ? 'left-1/2 right-0 rounded-r-[15px] sm:rounded-r-[18px]'
                      : isBackCoverMode
                        ? 'left-0 right-1/2 rounded-l-[15px] sm:rounded-l-[18px]'
                        : 'inset-x-0 rounded-[15px] sm:rounded-[18px]'
                  }`}
                  style={{
                    background:
                      dragState.dir === 'next'
                        ? `linear-gradient(to left, rgba(10,16,34,0) 0%, rgba(10,16,34,${(0.26 * liveLiftIntensity).toFixed(3)}) ${Math.max(5, Math.min(95, (1 - dragState.progress) * 100)).toFixed(1)}%, rgba(10,16,34,0) 100%)`
                        : `linear-gradient(to right, rgba(10,16,34,0) 0%, rgba(10,16,34,${(0.26 * liveLiftIntensity).toFixed(3)}) ${Math.max(5, Math.min(95, dragState.progress * 100)).toFixed(1)}%, rgba(10,16,34,0) 100%)`,
                  }}
                />

                {/* Real 3D Spine-Anchored Leaf rotating freely in unclipped 3D perspective above & below the book */}
                <div
                  aria-hidden="true"
                  data-testid="live-page-leaf"
                  style={{
                    transformOrigin: 'left center',
                    transformStyle: 'preserve-3d',
                    transform: `rotateY(${liveDragAngle.toFixed(2)}deg)`,
                  }}
                  className={`hidden lg:block pointer-events-none select-none absolute left-1/2 z-40 will-change-transform ${
                    liveLeafIsCover
                      ? '-top-[5px] -bottom-[5px] sm:-top-[6px] sm:-bottom-[6px] w-[calc(50%+5px)] sm:w-[calc(50%+6px)]'
                      : 'top-0 bottom-0 w-1/2'
                  }`}
                >
                  {/* Front face (0° to -90°) */}
                  <div
                    className={`absolute inset-0 overflow-hidden flex flex-col ${
                      liveLeafIsCover
                        ? 'rounded-r-[20px] sm:rounded-r-[24px]'
                        : 'rounded-r-[15px] sm:rounded-r-[18px]'
                    } ${
                      liveBackIsLeatherCover
                        ? 'p-[5px] sm:p-[6px] pl-0 bg-gradient-to-br from-[#253f9d] via-[#193082] to-[#112263]'
                        : ''
                    }`}
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                      background: liveFrontIsLeatherCover
                        ? '#1b2c69'
                        : liveBackIsLeatherCover
                          ? undefined
                          : liveFrontBg,
                      boxShadow: `-18px 8px 38px rgba(8, 16, 30, ${(0.24 + 0.18 * liveLiftIntensity).toFixed(3)})`,
                    }}
                  >
                    {liveFrontIsLeatherCover ? (
                      <img
                        src={frontCoverImgUrl}
                        alt=""
                        draggable={false}
                        className="w-full h-full object-cover select-none pointer-events-none"
                      />
                    ) : dragState.dir === 'next' ? (
                      <div
                        style={{ backgroundColor: palette.rightBg }}
                        className={`passport-sheet-right relative flex-1 p-6 sm:p-8 lg:p-9 lg:pl-10 lg:pr-11 flex flex-col overflow-hidden ${
                          liveBackIsLeatherCover ? 'rounded-r-[15px] sm:rounded-r-[18px]' : ''
                        }`}
                      >
                        <PerforatedMarginPunch word="GIGBOUNTY" darkText={palette.rightDarkPunch} />
                        {rightPage}
                      </div>
                    ) : (
                      prevRightPage && (
                        <div
                          style={{ backgroundColor: liveDragTargetPalette.rightBg }}
                          className={`passport-sheet-right relative flex-1 p-6 sm:p-8 lg:p-9 lg:pl-10 lg:pr-11 flex flex-col overflow-hidden ${
                            liveBackIsLeatherCover ? 'rounded-r-[15px] sm:rounded-r-[18px]' : ''
                          }`}
                        >
                          <PerforatedMarginPunch
                            word="GIGBOUNTY"
                            darkText={liveDragTargetPalette.rightDarkPunch}
                          />
                          {prevRightPage}
                        </div>
                      )
                    )}
                    {/* Subtle 3D specular veil that fades to 0 when flat for seamless handoff */}
                    <div
                      className="pointer-events-none absolute inset-0 z-10"
                      style={{
                        opacity: liveFrontIsLeatherCover ? liveLiftIntensity : 1,
                        background:
                          'linear-gradient(to right, rgba(15,22,44,0.14) 0%, rgba(255,255,255,0.15) 14%, rgba(255,255,255,0.02) 68%, rgba(15,22,44,0.1) 100%)',
                      }}
                    />
                  </div>

                  {/* Back face (-90° to -180°) */}
                  <div
                    className={`absolute inset-0 overflow-hidden flex flex-col ${
                      liveLeafIsCover
                        ? 'rounded-l-[20px] sm:rounded-l-[24px]'
                        : 'rounded-l-[15px] sm:rounded-l-[18px]'
                    } ${
                      liveFrontIsLeatherCover
                        ? 'p-[5px] sm:p-[6px] pr-0 bg-gradient-to-br from-[#253f9d] via-[#193082] to-[#112263]'
                        : ''
                    }`}
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                      background: liveBackIsLeatherCover
                        ? '#1b2c69'
                        : liveFrontIsLeatherCover
                          ? undefined
                          : liveBackBg,
                      boxShadow: `18px 8px 38px rgba(8, 16, 30, ${(0.24 + 0.18 * liveLiftIntensity).toFixed(3)})`,
                    }}
                  >
                    {liveBackIsLeatherCover ? (
                      <img
                        src={backCoverImgUrl}
                        alt=""
                        draggable={false}
                        className="w-full h-full object-cover select-none pointer-events-none"
                      />
                    ) : dragState.dir === 'prev' ? (
                      <div
                        style={{ backgroundColor: palette.leftBg }}
                        className={`passport-sheet-left relative flex-1 p-6 sm:p-8 lg:p-9 lg:pr-10 flex flex-col overflow-hidden ${
                          liveFrontIsLeatherCover ? 'rounded-l-[15px] sm:rounded-l-[18px]' : ''
                        }`}
                      >
                        {leftPage}
                      </div>
                    ) : (
                      !dragState.blocked &&
                      nextLeftPage && (
                        <div
                          style={{ backgroundColor: liveDragTargetPalette.leftBg }}
                          className={`passport-sheet-left relative flex-1 p-6 sm:p-8 lg:p-9 lg:pr-10 flex flex-col overflow-hidden ${
                            liveFrontIsLeatherCover ? 'rounded-l-[15px] sm:rounded-l-[18px]' : ''
                          }`}
                        >
                          {nextLeftPage}
                        </div>
                      )
                    )}
                    {/* Subtle 3D specular veil that fades to 0 when flat for seamless handoff */}
                    <div
                      className="pointer-events-none absolute inset-0 z-10"
                      style={{
                        opacity: liveBackIsLeatherCover ? liveLiftIntensity : 1,
                        background:
                          'linear-gradient(to left, rgba(15,22,44,0.14) 0%, rgba(255,255,255,0.15) 14%, rgba(255,255,255,0.02) 68%, rgba(15,22,44,0.1) 100%)',
                      }}
                    />
                  </div>
                </div>
              </>
            )}

            {/* Seamless 3D Real-Content Page / Cover Turn Leaf (runs from exact drag-release or click angle to flat landing — ZERO refresh!) */}
            {activeTurn && !isDraggingActive && (
              <motion.div
                key={activeTurn.id}
                aria-hidden="true"
                data-testid="active-page-turn-leaf"
                initial={{ rotateY: activeTurn.fromAngle }}
                animate={{ rotateY: activeTurn.toAngle }}
                transition={{ duration: activeTurn.duration, ease: [0.22, 1, 0.36, 1] }}
                onAnimationComplete={() => {
                  const finishedId = activeTurn.id;
                  setActiveTurn((cur) => (cur && cur.id === finishedId ? null : cur));
                }}
                style={{
                  transformOrigin: 'left center',
                  transformStyle: 'preserve-3d',
                }}
                className={`hidden lg:block pointer-events-none select-none absolute left-1/2 z-40 will-change-transform ${
                  activeTurnIsCover
                    ? '-top-[5px] -bottom-[5px] sm:-top-[6px] sm:-bottom-[6px] w-[calc(50%+5px)] sm:w-[calc(50%+6px)]'
                    : 'top-0 bottom-0 w-1/2'
                }`}
              >
                {/* Front face (0° to -90°) */}
                <div
                  className={`absolute inset-0 overflow-hidden flex flex-col ${
                    activeTurnIsCover
                      ? 'rounded-r-[20px] sm:rounded-r-[24px]'
                      : 'rounded-r-[15px] sm:rounded-r-[18px]'
                  } ${
                    activeTurnBackIsLeather
                      ? 'p-[5px] sm:p-[6px] pl-0 bg-gradient-to-br from-[#253f9d] via-[#193082] to-[#112263]'
                      : ''
                  }`}
                  style={{
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    backgroundColor: activeTurnFrontIsLeather
                      ? '#1b2c69'
                      : activeTurnBackIsLeather
                        ? undefined
                        : activeTurn.dir === 'next'
                          ? activeTurn.outgoing.rightBg
                          : palette.rightBg,
                    boxShadow: '-16px 6px 34px rgba(10, 16, 34, 0.24)',
                  }}
                >
                  {activeTurnFrontIsLeather ? (
                    <img
                      src={frontCoverImgUrl}
                      alt=""
                      draggable={false}
                      className="w-full h-full object-cover select-none pointer-events-none"
                    />
                  ) : (
                    <div
                      style={{
                        backgroundColor:
                          activeTurn.dir === 'next' ? activeTurn.outgoing.rightBg : palette.rightBg,
                      }}
                      className={`passport-sheet-right relative flex-1 p-6 sm:p-8 lg:p-9 lg:pl-10 lg:pr-11 flex flex-col overflow-hidden ${
                        activeTurnBackIsLeather ? 'rounded-r-[15px] sm:rounded-r-[18px]' : ''
                      }`}
                    >
                      <PerforatedMarginPunch
                        word="GIGBOUNTY"
                        darkText={
                          activeTurn.dir === 'next'
                            ? activeTurn.outgoing.rightDarkPunch
                            : palette.rightDarkPunch
                        }
                      />
                      {activeTurn.dir === 'next' ? activeTurn.outgoing.rightPage : rightPage}
                    </div>
                  )}
                  <motion.div
                    initial={{ opacity: activeTurn.dir === 'next' ? 0.15 : 0.6 }}
                    animate={{ opacity: 0 }}
                    transition={{ duration: activeTurn.duration, ease: 'easeOut' }}
                    className="pointer-events-none absolute inset-0 z-10"
                    style={{
                      background:
                        'linear-gradient(to right, rgba(15,22,44,0.12) 0%, rgba(255,255,255,0.14) 16%, rgba(255,255,255,0) 70%, rgba(15,22,44,0.08) 100%)',
                    }}
                  />
                </div>

                {/* Back face (-90° to -180°) */}
                <div
                  className={`absolute inset-0 overflow-hidden flex flex-col ${
                    activeTurnIsCover
                      ? 'rounded-l-[20px] sm:rounded-l-[24px]'
                      : 'rounded-l-[15px] sm:rounded-l-[18px]'
                  } ${
                    activeTurnFrontIsLeather
                      ? 'p-[5px] sm:p-[6px] pr-0 bg-gradient-to-br from-[#253f9d] via-[#193082] to-[#112263]'
                      : ''
                  }`}
                  style={{
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                    backgroundColor: activeTurnBackIsLeather
                      ? '#1b2c69'
                      : activeTurnFrontIsLeather
                        ? undefined
                        : activeTurn.dir === 'next'
                          ? palette.leftBg
                          : activeTurn.outgoing.leftBg,
                    boxShadow: '16px 6px 34px rgba(10, 16, 34, 0.24)',
                  }}
                >
                  {activeTurnBackIsLeather ? (
                    <img
                      src={backCoverImgUrl}
                      alt=""
                      draggable={false}
                      className="w-full h-full object-cover select-none pointer-events-none"
                    />
                  ) : (
                    <div
                      style={{
                        backgroundColor:
                          activeTurn.dir === 'next' ? palette.leftBg : activeTurn.outgoing.leftBg,
                      }}
                      className={`passport-sheet-left relative flex-1 p-6 sm:p-8 lg:p-9 lg:pr-10 flex flex-col overflow-hidden ${
                        activeTurnFrontIsLeather ? 'rounded-l-[15px] sm:rounded-l-[18px]' : ''
                      }`}
                    >
                      {activeTurn.dir === 'next' ? leftPage : activeTurn.outgoing.leftPage}
                    </div>
                  )}
                  <motion.div
                    initial={{ opacity: activeTurn.dir === 'next' ? 0.6 : 0.15 }}
                    animate={{ opacity: 0 }}
                    transition={{ duration: activeTurn.duration, ease: 'easeOut' }}
                    className="pointer-events-none absolute inset-0 z-10"
                    style={{
                      background:
                        'linear-gradient(to left, rgba(15,22,44,0.12) 0%, rgba(255,255,255,0.14) 16%, rgba(255,255,255,0) 70%, rgba(15,22,44,0.08) 100%)',
                    }}
                  />
                </div>
              </motion.div>
            )}

            {/* Rock-Solid Static Book Surface — NEVER unmounts, NEVER fades, NEVER refreshes on page or cover turn! */}
            <div className="col-span-1 lg:col-span-2 grid grid-cols-1 lg:grid-cols-2">
              {/* LEFT HALF: Closed Back Cover (spread 5) OR Left Page (spreads 1..4) OR transparent cutting mat (spread 0) */}
              {showIdleBackCoverOnLeft ? (
                <section
                  aria-label="GigBounty Reward Passport Back Cover"
                  data-testid="closed-back-cover"
                  className="relative flex flex-col min-h-[520px] sm:min-h-[570px] -m-[5px] sm:-m-[6px] lg:mr-0 rounded-[20px] sm:rounded-[24px] lg:rounded-r-none overflow-hidden bg-[#1b2c69] cursor-pointer select-none"
                >
                  <img
                    src={backCoverImgUrl}
                    alt="GigBounty Reward Passport Back Cover"
                    draggable={false}
                    className="w-full h-full object-cover flex-1 select-none pointer-events-none"
                  />
                </section>
              ) : (
                <section
                  aria-label={`Passport Page ${activeMeta.leftPageNum}`}
                  style={{
                    backgroundColor:
                      activeTurn && activeTurn.dir === 'next'
                        ? activeTurn.outgoing.leftBg
                        : palette.leftBg,
                  }}
                  className={`passport-sheet-left p-6 sm:p-8 lg:p-9 lg:pr-10 flex flex-col min-h-[520px] sm:min-h-[570px] overflow-hidden rounded-[15px] sm:rounded-[18px] lg:rounded-r-none ${
                    spread === 0
                      ? 'hidden lg:flex lg:opacity-0 pointer-events-none'
                      : mobileSide === 'left' || spread === 5
                        ? 'flex'
                        : 'hidden lg:flex'
                  } ${hideStaticLeft ? 'lg:opacity-0 pointer-events-none' : ''}`}
                >
                  {activeTurn && activeTurn.dir === 'next' ? activeTurn.outgoing.leftPage : leftPage}
                </section>
              )}

              {/* RIGHT HALF: Closed Front Cover (spread 0) OR Right Page (spreads 1..4) OR transparent cutting mat (spread 5) */}
              {showIdleFrontCoverOnRight ? (
                <section
                  aria-label="GigBounty Reward Passport Front Cover"
                  data-testid="closed-front-cover"
                  className="relative flex flex-col min-h-[520px] sm:min-h-[570px] -m-[5px] sm:-m-[6px] lg:ml-0 rounded-[20px] sm:rounded-[24px] lg:rounded-l-none overflow-hidden bg-[#1b2c69] cursor-pointer select-none"
                >
                  <img
                    src={frontCoverImgUrl}
                    alt="GigBounty Reward Passport Front Cover"
                    draggable={false}
                    className="w-full h-full object-cover flex-1 select-none pointer-events-none"
                  />
                </section>
              ) : (
                <section
                  aria-label={`Passport Page ${activeMeta.rightPageNum}`}
                  style={{
                    backgroundColor:
                      activeTurn && activeTurn.dir === 'prev'
                        ? activeTurn.outgoing.rightBg
                        : palette.rightBg,
                  }}
                  className={`passport-sheet-right p-6 sm:p-8 lg:p-9 lg:pl-10 lg:pr-11 flex flex-col min-h-[520px] sm:min-h-[570px] overflow-hidden rounded-[15px] sm:rounded-[18px] lg:rounded-l-none ${
                    spread === 5
                      ? 'hidden lg:flex lg:opacity-0 pointer-events-none'
                      : mobileSide === 'right' || spread === 0
                        ? 'flex'
                        : 'hidden lg:flex'
                  } ${hideStaticRight ? 'lg:opacity-0 pointer-events-none' : ''}`}
                >
                  <PerforatedMarginPunch
                    word="GIGBOUNTY"
                    darkText={
                      activeTurn && activeTurn.dir === 'prev'
                        ? activeTurn.outgoing.rightDarkPunch
                        : palette.rightDarkPunch
                    }
                  />
                  {activeTurn && activeTurn.dir === 'prev'
                    ? activeTurn.outgoing.rightPage
                    : rightPage}
                </section>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Blocked page-turn feedback notice */}
      {blockedNotice && (
        <div
          role="status"
          className="mt-4 mx-auto max-w-md rounded-lg bg-[#143a25]/92 border border-white/20 px-4 py-2 text-center text-xs text-[#eefaf2] font-medium shadow-md"
        >
          {blockedNotice}
        </div>
      )}

      {/* Clean Studio Desk Bottom Controls — adapts smoothly to Front Cover, Open Spreads, and Back Cover */}
      {spread === 0 ? (
        <div className="mt-8 flex flex-col items-center text-center relative z-20">
          <button
            type="button"
            onClick={() => onStepPage('next')}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#f5f2ea] hover:bg-white active:scale-[0.98] text-[#171717] font-sans font-bold text-xs sm:text-sm tracking-[0.12em] uppercase shadow-[0_14px_28px_rgba(6,28,16,0.42)] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            <BookOpen className="w-4 h-4 text-[#344ad1]" />
            <span>OPEN YOUR PASSPORT</span>
          </button>
        </div>
      ) : spread === 5 ? (
        <div className="mt-8 flex items-center justify-center gap-3 relative z-20">
          <button
            type="button"
            onClick={() => onStepPage('prev')}
            className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#f5f2ea] hover:bg-white active:scale-[0.98] text-[#171717] font-sans font-bold text-xs sm:text-sm tracking-[0.12em] uppercase shadow-[0_14px_28px_rgba(6,28,16,0.42)] transition-all cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#344ad1]" />
            <span>REOPEN LAST PAGE</span>
          </button>
          <button
            type="button"
            onClick={onCloseBook}
            className="inline-flex items-center gap-2 px-4 py-3.5 rounded-lg bg-[#163f29]/82 hover:bg-[#113220] border border-white/22 text-[#eefaf2] font-sans font-semibold text-xs tracking-[0.08em] uppercase transition-colors cursor-pointer backdrop-blur-xs"
          >
            <span>Front Cover</span>
          </button>
        </div>
      ) : (
        <nav
          aria-label="Passport page navigation"
          className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-3 px-1 relative z-20"
        >
          <div className="w-full sm:w-auto flex items-center justify-between sm:justify-start gap-2 order-1">
            <button
              type="button"
              onClick={() => onStepPage('prev')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#163f29]/82 hover:bg-[#113220] border border-white/22 text-[#eefaf2] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap backdrop-blur-xs shadow-xs"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{spread <= 1 ? 'Close Cover' : 'Previous'}</span>
            </button>

            <button
              type="button"
              onClick={() => onStepPage('next')}
              disabled={spread >= 5}
              className="sm:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#163f29]/82 hover:bg-[#113220] border border-white/22 text-[#eefaf2] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span>{spread === 4 ? 'Back' : 'Next'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Spread chapter tabs */}
          <div className="w-full sm:w-auto grid grid-cols-4 sm:flex items-center gap-1 p-1 rounded-lg bg-[#163f29]/82 border border-white/22 order-2 backdrop-blur-xs shadow-xs">
            {PASSPORT_SPREADS.map((item) => {
              const access = canAccessSpread(item.spread, authGate);
              const active = spread === item.spread;
              return (
                <button
                  key={item.spread}
                  type="button"
                  onClick={() => onNavigateSpread(item.spread)}
                  className={`inline-flex items-center justify-center gap-1 px-2 sm:px-3 py-1.5 rounded-md text-[11px] font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#f5f2ea] text-[#171717]'
                      : access.allowed
                        ? 'text-[#e3f7eb] hover:text-white'
                        : 'text-[#b4d9c4]/75 hover:text-[#dcf3e5]'
                  }`}
                  aria-current={active ? 'page' : undefined}
                >
                  {!access.allowed && <Lock className="w-3 h-3 shrink-0" />}
                  <span className="sm:hidden">{item.leftPageNum}</span>
                  <span className="hidden sm:inline">{item.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden sm:flex items-center gap-2 order-3">
            {spread > 1 && (
              <button
                type="button"
                onClick={onCloseBook}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#163f29]/75 hover:bg-[#113220] border border-white/20 text-[#e3f7eb] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap backdrop-blur-xs"
              >
                <BookMarked className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onStepPage('next')}
              disabled={spread >= 5}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#163f29]/82 hover:bg-[#113220] border border-white/22 text-[#eefaf2] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed backdrop-blur-xs shadow-xs"
            >
              <span>{spread === 4 ? 'Back Cover' : 'Next Spread'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
