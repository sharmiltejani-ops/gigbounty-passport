import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookMarked, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import {
  PASSPORT_SPREADS,
  canAccessSpread,
  type PassportAuthGate,
  type PassportSpread,
} from '../lib/passportNavigation';
import { playPageTurnSound } from '../lib/pageTurnSound';
import { PeekingBookEphemera, PerforatedMarginPunch } from './GigBountyMark';

interface OpenPassportBookProps {
  spread: PassportSpread;
  flipDirection: 'next' | 'prev';
  authGate: PassportAuthGate;
  leftPage: React.ReactNode;
  rightPage: React.ReactNode;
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
  // Spread 1 (Image 2): Warm archival cream on both pages
  1: { leftBg: '#f3efe6', rightBg: '#f5f2ea', rightDarkPunch: true },
  // Spread 2 (Image 5): Vibrant editorial sunflower gold left + archival cream right
  2: { leftBg: '#f1cb4c', rightBg: '#f5f2ea', rightDarkPunch: true },
  // Spread 3 (Image 6): Rich royal cobalt blue left + archival cream right
  3: { leftBg: '#4359e6', rightBg: '#f5f2ea', rightDarkPunch: true },
  // Spread 4 (Image 8): Warm archival cream exit & archive spread
  4: { leftBg: '#f3efe6', rightBg: '#f5f2ea', rightDarkPunch: true },
  // Spread 5 (Image 9): Royal-indigo leather back cover
  5: { leftBg: '#22367c', rightBg: '#22367c', rightDarkPunch: false },
};

const INTERACTIVE_DRAG_GUARD_SELECTOR =
  'button, input, a, textarea, select, label, [role="button"], [data-testid="revealed-redeem-code"], [data-no-page-drag="true"]';

interface LivePageDragState {
  dir: 'next' | 'prev';
  progress: number;
  blocked: boolean;
}

export function OpenPassportBook({
  spread,
  flipDirection,
  authGate,
  leftPage,
  rightPage,
  blockedNotice,
  onNavigateSpread,
  onStepPage,
  onCloseBook,
}: OpenPassportBookProps) {
  const [mobileSide, setMobileSide] = useState<'left' | 'right'>('right');
  const [flipSweep, setFlipSweep] = useState<{
    id: number;
    dir: 'next' | 'prev';
    fromAngle: number;
    toAngle: number;
    duration: number;
    frontBg: string;
    backBg: string;
  } | null>(null);
  const [dragState, setDragState] = useState<LivePageDragState | null>(null);

  const prevSpreadRef = useRef<PassportSpread>(spread);
  const bookSurfaceRef = useRef<HTMLDivElement>(null);
  const releaseSweepRef = useRef<{
    fromAngle: number;
    frontBg: string;
    backBg: string;
  } | null>(null);

  const dragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    bookWidth: number;
    active: boolean;
    dir: 'next' | 'prev';
    progress: number;
    blocked: boolean;
  } | null>(null);

  useEffect(() => {
    setMobileSide('right');
    setDragState(null);
    dragSessionRef.current = null;
    if (prevSpreadRef.current !== spread) {
      const prev = prevSpreadRef.current;
      const dir: 'next' | 'prev' = spread >= prev ? 'next' : 'prev';
      prevSpreadRef.current = spread;

      const prevColors = SPREAD_PAPER_COLORS[prev] || SPREAD_PAPER_COLORS[1];
      const nextColors = SPREAD_PAPER_COLORS[spread] || SPREAD_PAPER_COLORS[1];
      const released = releaseSweepRef.current;
      releaseSweepRef.current = null;

      const defaultFrom = dir === 'next' ? 0 : -180;
      const toAngle = dir === 'next' ? -180 : 0;
      const fromAngle = released ? released.fromAngle : defaultFrom;
      const remainingRatio = Math.max(0.28, Math.abs(toAngle - fromAngle) / 180);

      setFlipSweep((cur) => ({
        id: (cur?.id ?? 0) + 1,
        dir,
        fromAngle,
        toAngle,
        duration: Number((0.48 * remainingRatio).toFixed(2)),
        frontBg: released
          ? released.frontBg
          : dir === 'next'
            ? prevColors.rightBg
            : nextColors.rightBg,
        backBg: released
          ? released.backBg
          : dir === 'next'
            ? nextColors.leftBg
            : prevColors.leftBg,
      }));
      playPageTurnSound(dir);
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
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onStepPage, onCloseBook]);

  const handleBookPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_DRAG_GUARD_SELECTOR)) return;

    const surface = bookSurfaceRef.current;
    if (!surface) return;
    const rect = surface.getBoundingClientRect();

    dragSessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      bookWidth: Math.max(rect.width, 320),
      active: false,
      dir: 'next',
      progress: 0,
      blocked: false,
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
      session.active = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported in synthetic test events
      }
    }

    const dir: 'next' | 'prev' = dx < 0 ? 'next' : 'prev';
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

    if (!session.active || cancelled) {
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

    if (window.innerWidth < 1024) {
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

    const curPalette = SPREAD_PAPER_COLORS[spread] || SPREAD_PAPER_COLORS[1];
    const targetSpread =
      dir === 'next'
        ? (Math.min(5, spread + 1) as PassportSpread)
        : (Math.max(0, spread - 1) as PassportSpread);
    const targetPalette = SPREAD_PAPER_COLORS[targetSpread] || SPREAD_PAPER_COLORS[1];

    releaseSweepRef.current = {
      fromAngle: dir === 'next' ? -progress * 180 : -180 + progress * 180,
      frontBg: dir === 'next' ? curPalette.rightBg : targetPalette.rightBg,
      backBg: dir === 'next' ? targetPalette.leftBg : curPalette.leftBg,
    };
    onStepPage(dir);
  };

  const activeMeta = PASSPORT_SPREADS.find((s) => s.spread === spread) || PASSPORT_SPREADS[0];
  const palette = SPREAD_PAPER_COLORS[spread] || SPREAD_PAPER_COLORS[1];

  // Compute live 3D leaf visuals while user drags a page with cursor/finger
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
  const liveFrontIsLeatherCover =
    Boolean(dragState) && dragState?.dir === 'prev' && spread === 1;
  const liveBackIsLeatherCover =
    Boolean(dragState) && dragState?.dir === 'next' && spread === 4 && !dragState.blocked;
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

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: 14 }}
      transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-[980px] mx-auto px-3 sm:px-8"
    >
      {/* Mobile single-page folio toggle (only visible below lg) */}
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

      {/* Physical Wrapped Passport Open Book Stage + Peeking Ephemera Underneath */}
      <div className="book-stage-3d relative my-2">
        {/* Authentic peeking vintage postcards, ticket stubs & stickers behind the book */}
        <PeekingBookEphemera mode="open" />

        {/* Crisp Royal-Indigo Outer Leather Rim (exact wrapped passport silhouette) */}
        <div className="wrapped-leather-rim relative z-10 rounded-[20px] sm:rounded-[24px] p-[5px] sm:p-[6px]">
          {/* White top & bottom center spine thread notches */}
          <div
            className="hidden lg:block absolute top-0 left-1/2 -translate-x-1/2 w-[5px] h-[7px] bg-[#eae6dc] rounded-b-[2px] z-30 pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="hidden lg:block absolute bottom-0 left-1/2 -translate-x-1/2 w-[5px] h-[7px] bg-[#eae6dc] rounded-t-[2px] z-30 pointer-events-none"
            aria-hidden="true"
          />

          {/* Open Two-Page Spread Container (drag left/right to turn page smoothly with cursor) */}
          <div
            ref={bookSurfaceRef}
            data-testid="open-passport-surface"
            data-page-dragging={dragState ? dragState.dir : 'idle'}
            onPointerDown={handleBookPointerDown}
            onPointerMove={handleBookPointerMove}
            onPointerUp={(e) => finalizeBookPointerDrag(e, false)}
            onPointerCancel={(e) => finalizeBookPointerDrag(e, true)}
            className={`relative grid grid-cols-1 lg:grid-cols-2 min-h-[530px] sm:min-h-[570px] rounded-[15px] sm:rounded-[18px] overflow-hidden bg-[#f5f2ea] touch-pan-y ${
              dragState ? 'cursor-grabbing select-none' : 'cursor-grab'
            }`}
            style={{ perspective: '2200px' }}
          >
            {/* Center Saddle-Stitched Spine Valley + 5 Crisp White Binding Thread Stitches (desktop) */}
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

            {/* Live Cursor-Following 3D Hinged Turning Page Leaf (desktop) */}
            {dragState && dragState.progress > 0.01 && (
              <>
                {/* Geometry-accurate opaque reveal strictly behind the lifting edge of the turning leaf */}
                {!dragState.blocked && (
                  <div
                    aria-hidden="true"
                    className={`hidden lg:block pointer-events-none absolute top-0 bottom-0 w-1/2 z-[22] ${
                      dragState.dir === 'next'
                        ? 'left-1/2 rounded-r-[16px]'
                        : 'left-0 rounded-l-[16px]'
                    }`}
                    style={{
                      background:
                        dragState.dir === 'prev' && spread === 1
                          ? 'linear-gradient(135deg, #2b6d49 0%, #245c3d 100%)'
                          : dragState.dir === 'next' && spread === 4
                            ? 'linear-gradient(135deg, #2b6d49 0%, #245c3d 100%)'
                            : dragState.dir === 'next'
                              ? liveDragTargetPalette.rightBg
                              : liveDragTargetPalette.leftBg,
                      clipPath:
                        dragState.dir === 'next'
                          ? `inset(0 0 0 ${Math.max(0, Math.cos(Math.min(0.5, dragState.progress) * Math.PI) * 100).toFixed(1)}%)`
                          : `inset(0 ${Math.max(0, Math.cos(Math.min(0.5, dragState.progress) * Math.PI) * 100).toFixed(1)}% 0 0)`,
                      boxShadow:
                        dragState.dir === 'next'
                          ? 'inset 24px 0 36px rgba(10, 16, 36, 0.22)'
                          : 'inset -24px 0 36px rgba(10, 16, 36, 0.22)',
                    }}
                  />
                )}

                {/* Dynamic soft cast shadow over the underlying book spread */}
                <div
                  aria-hidden="true"
                  className="hidden lg:block pointer-events-none absolute inset-0 z-[25]"
                  style={{
                    background:
                      dragState.dir === 'next'
                        ? `linear-gradient(to left, rgba(10,16,34,0) 0%, rgba(10,16,34,${(0.28 * liveLiftIntensity).toFixed(3)}) ${Math.max(5, Math.min(95, (1 - dragState.progress) * 100)).toFixed(1)}%, rgba(10,16,34,0) 100%)`
                        : `linear-gradient(to right, rgba(10,16,34,0) 0%, rgba(10,16,34,${(0.28 * liveLiftIntensity).toFixed(3)}) ${Math.max(5, Math.min(95, dragState.progress * 100)).toFixed(1)}%, rgba(10,16,34,0) 100%)`,
                  }}
                />

                {/* Real 3D Spine-Anchored Leaf rotating directly with cursor angle */}
                <div
                  aria-hidden="true"
                  data-testid="live-page-leaf"
                  style={{
                    transformOrigin: 'left center',
                    transformStyle: 'preserve-3d',
                    transform: `rotateY(${liveDragAngle.toFixed(2)}deg)`,
                  }}
                  className="hidden lg:block pointer-events-none absolute top-0 bottom-0 left-1/2 w-1/2 z-30 will-change-transform"
                >
                  {/* Front face (0° to -90°) */}
                  <div
                    className="absolute inset-0 rounded-r-[16px] overflow-hidden"
                    style={{
                      backfaceVisibility: 'hidden',
                      background: liveFrontIsLeatherCover
                        ? 'linear-gradient(135deg, #273e8e 0%, #203478 52%, #192964 100%)'
                        : liveFrontBg,
                      boxShadow: `-18px 0 36px rgba(10, 16, 34, ${(0.22 + 0.16 * liveLiftIntensity).toFixed(3)})`,
                    }}
                  >
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(to right, rgba(15,22,44,0.18) 0%, rgba(255,255,255,0.22) 14%, rgba(255,255,255,0.04) 68%, rgba(15,22,44,0.12) 100%)',
                      }}
                    />
                    {liveFrontIsLeatherCover && (
                      <div className="absolute inset-6 rounded-xl border border-white/15 flex flex-col items-center justify-center text-white/80 font-mono text-[10px] tracking-[0.26em] uppercase">
                        <span>GIGBOUNTY</span>
                        <span className="mt-1 opacity-70">REWARD PASSPORT</span>
                      </div>
                    )}
                  </div>

                  {/* Back face (-90° to -180°) */}
                  <div
                    className="absolute inset-0 rounded-l-[16px] overflow-hidden"
                    style={{
                      backfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                      background: liveBackIsLeatherCover
                        ? 'linear-gradient(135deg, #273e8e 0%, #203478 52%, #192964 100%)'
                        : liveBackBg,
                      boxShadow: `18px 0 36px rgba(10, 16, 34, ${(0.22 + 0.16 * liveLiftIntensity).toFixed(3)})`,
                    }}
                  >
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(to left, rgba(15,22,44,0.18) 0%, rgba(255,255,255,0.2) 14%, rgba(255,255,255,0.03) 68%, rgba(15,22,44,0.12) 100%)',
                      }}
                    />
                    {liveBackIsLeatherCover && (
                      <div className="absolute inset-6 rounded-xl border border-white/15 flex flex-col items-center justify-center text-white/75 font-mono text-[10px] tracking-[0.26em] uppercase">
                        <span>GIGBOUNTY</span>
                        <span className="mt-1 opacity-65">BACK COVER · 2026</span>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Real 3D Spine-Anchored Folding Page-Leaf Sweep Overlay (on release / button / key turn) */}
            <AnimatePresence>
              {flipSweep && !dragState && (
                <motion.div
                  key={flipSweep.id}
                  aria-hidden="true"
                  initial={{
                    rotateY: flipSweep.fromAngle,
                    opacity: 0.98,
                  }}
                  animate={{
                    rotateY: flipSweep.toAngle,
                    opacity: [0.98, 0.95, 0],
                  }}
                  transition={{ duration: flipSweep.duration, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    transformOrigin: 'left center',
                    transformStyle: 'preserve-3d',
                  }}
                  className="hidden lg:block pointer-events-none absolute top-0 bottom-0 left-1/2 w-1/2 z-30"
                >
                  <div
                    className="absolute inset-0 rounded-r-[16px]"
                    style={{
                      backfaceVisibility: 'hidden',
                      background: flipSweep.frontBg,
                      boxShadow: '-16px 0 34px rgba(10, 16, 34, 0.25)',
                    }}
                  >
                    <div
                      className="absolute inset-0 rounded-r-[16px]"
                      style={{
                        background:
                          'linear-gradient(to right, rgba(15,22,44,0.14) 0%, rgba(255,255,255,0.22) 18%, rgba(15,22,44,0.08) 100%)',
                      }}
                    />
                  </div>
                  <div
                    className="absolute inset-0 rounded-l-[16px]"
                    style={{
                      backfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                      background: flipSweep.backBg,
                      boxShadow: '16px 0 34px rgba(10, 16, 34, 0.25)',
                    }}
                  >
                    <div
                      className="absolute inset-0 rounded-l-[16px]"
                      style={{
                        background:
                          'linear-gradient(to left, rgba(15,22,44,0.14) 0%, rgba(255,255,255,0.2) 18%, rgba(15,22,44,0.08) 100%)',
                      }}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Animated Spread Content */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={spread}
                initial={{
                  opacity: 0.6,
                  rotateY: flipDirection === 'next' ? 7 : -7,
                  scale: 0.994,
                }}
                animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                exit={{
                  opacity: 0.45,
                  rotateY: flipDirection === 'next' ? -8 : 8,
                  scale: 0.994,
                }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                className="col-span-1 lg:col-span-2 grid grid-cols-1 lg:grid-cols-2 preserve-3d"
              >
                {/* LEFT PAGE */}
                <section
                  aria-label={`Passport Page ${activeMeta.leftPageNum}`}
                  style={{ backgroundColor: palette.leftBg }}
                  className={`passport-sheet-left p-6 sm:p-8 lg:p-9 lg:pr-10 flex flex-col min-h-[520px] sm:min-h-[570px] overflow-hidden ${
                    mobileSide === 'left' ? 'flex' : 'hidden lg:flex'
                  }`}
                >
                  {leftPage}
                </section>

                {/* RIGHT PAGE */}
                <section
                  aria-label={`Passport Page ${activeMeta.rightPageNum}`}
                  style={{ backgroundColor: palette.rightBg }}
                  className={`passport-sheet-right p-6 sm:p-8 lg:p-9 lg:pl-10 lg:pr-11 flex flex-col min-h-[520px] sm:min-h-[570px] overflow-hidden ${
                    mobileSide === 'right' ? 'flex' : 'hidden lg:flex'
                  }`}
                >
                  <PerforatedMarginPunch word="GIGBOUNTY" darkText={palette.rightDarkPunch} />
                  {rightPage}
                </section>
              </motion.div>
            </AnimatePresence>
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

      {/* Clean Studio Desk Bottom Page Navigation */}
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
    </motion.div>
  );
}
