import React from 'react';

export function CuttingMatBackdrop() {
  const horizNums = Array.from({ length: 21 }, (_, i) => i + 1);
  const vertNums = Array.from({ length: 11 }, (_, i) => i + 1);

  return (
    <div
      className="cutting-mat-surface fixed inset-0 overflow-hidden pointer-events-none select-none z-0"
      aria-hidden="true"
    >
      {/* Subtle full-mat organic mat grain */}
      <div
        className="absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.16) 0.6px, transparent 0.6px), radial-gradient(rgba(8,36,20,0.22) 0.7px, transparent 0.7px)',
          backgroundSize: '18px 18px, 26px 26px',
          backgroundPosition: '0 0, 9px 11px',
        }}
      />

      {/* Exact Wrapped Cutting Mat Frame (1-21 Horizontal, 1-11 Vertical + Fine Millimeter Ruler Ticks) */}
      <div className="absolute top-14 bottom-12 left-4 right-4 sm:top-[64px] sm:bottom-[58px] sm:left-11 sm:right-11 border border-[#e3f7eb]/40">
        {/* Top fine ruler tick bar */}
        <div
          className="absolute -top-[6px] inset-x-0 h-[6px] opacity-65"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to right, rgba(227,247,235,0.55) 0px, rgba(227,247,235,0.55) 1px, transparent 1px, transparent 8px)',
          }}
        />
        {/* Bottom fine ruler tick bar */}
        <div
          className="absolute -bottom-[6px] inset-x-0 h-[6px] opacity-65"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to right, rgba(227,247,235,0.55) 0px, rgba(227,247,235,0.55) 1px, transparent 1px, transparent 8px)',
          }}
        />
        {/* Left fine ruler tick bar */}
        <div
          className="absolute -left-[6px] inset-y-0 w-[6px] opacity-65"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, rgba(227,247,235,0.55) 0px, rgba(227,247,235,0.55) 1px, transparent 1px, transparent 8px)',
          }}
        />
        {/* Right fine ruler tick bar */}
        <div
          className="absolute -right-[6px] inset-y-0 w-[6px] opacity-65"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, rgba(227,247,235,0.55) 0px, rgba(227,247,235,0.55) 1px, transparent 1px, transparent 8px)',
          }}
        />

        {/* Top Numbers 1..21 */}
        <div className="hidden md:flex items-center justify-between px-10 -mt-[21px] font-mono text-[9.5px] font-medium text-[#e3f7eb]/65 tabular-nums">
          {horizNums.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>

        {/* Bottom Numbers 1..21 */}
        <div className="hidden md:flex items-center justify-between px-10 absolute -bottom-[21px] inset-x-0 font-mono text-[9.5px] font-medium text-[#e3f7eb]/65 tabular-nums">
          {horizNums.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>

        {/* Left Numbers 1..11 */}
        <div className="hidden md:flex flex-col justify-between py-6 absolute -left-7 inset-y-0 font-mono text-[9.5px] font-medium text-[#e3f7eb]/65 tabular-nums text-right w-4">
          {vertNums.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>

        {/* Right Numbers 1..11 */}
        <div className="hidden md:flex flex-col justify-between py-6 absolute -right-7 inset-y-0 font-mono text-[9.5px] font-medium text-[#e3f7eb]/65 tabular-nums text-left w-4">
          {vertNums.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>

        {/* Diagonal 45° dashed drafting lines across mat */}
        <svg
          className="absolute inset-0 w-full h-full opacity-[0.14]"
          preserveAspectRatio="none"
          viewBox="0 0 1000 560"
          fill="none"
        >
          <line x1="0" y1="560" x2="560" y2="0" stroke="#e3f7eb" strokeWidth="0.9" strokeDasharray="4 6" />
          <line x1="440" y1="560" x2="1000" y2="0" stroke="#e3f7eb" strokeWidth="0.9" strokeDasharray="4 6" />
          <line x1="0" y1="0" x2="560" y2="560" stroke="#e3f7eb" strokeWidth="0.9" strokeDasharray="4 6" />
          <line x1="440" y1="0" x2="1000" y2="560" stroke="#e3f7eb" strokeWidth="0.9" strokeDasharray="4 6" />
        </svg>
      </div>
    </div>
  );
}

/**
 * Signature Natural Dappled Sunlight & Soft Tree-Foliage Shadow Overlay
 * Casts authentic diagonal window/tree-leaf shadows over BOTH the cutting mat and passport book
 * (exact tactile photography aesthetic of the 2026 Wrapped Builder Passport).
 */
export function SunlitLeafShadowOverlay() {
  return (
    <div
      className="sunlit-leaf-gobo fixed inset-0 pointer-events-none select-none z-30 overflow-hidden"
      aria-hidden="true"
    >
      <svg
        className="w-full h-full object-cover"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <filter id="leafBlurSoft" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="22" />
          </filter>
          <filter id="leafBlurMed" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="15" />
          </filter>
        </defs>

        <rect width="1440" height="900" fill="#ffffff" />

        {/* Organic sunlit botanical branches across upper-left & lower-left */}
        <g fill="#0c2618" opacity="0.48" filter="url(#leafBlurSoft)">
          <path d="M-40,120 C90,20 220,30 330,130 C210,180 80,210 -40,120 Z" />
          <path d="M120,-30 C260,10 340,120 290,220 C190,190 110,90 120,-30 Z" />
          <path d="M-30,360 C110,300 260,360 310,490 C180,530 40,480 -30,360 Z" />
          <path d="M80,580 C210,540 340,630 380,790 C220,830 80,730 80,580 Z" />
          <path d="M-50,740 C80,680 230,770 290,920 L-50,920 Z" />
        </g>

        {/* Soft diagonal leaf dapples crossing across the center book */}
        <g fill="#0d291a" opacity="0.30" filter="url(#leafBlurMed)">
          <path d="M470,180 C560,140 650,190 660,280 C570,310 480,260 470,180 Z" />
          <path d="M560,340 C660,310 730,370 720,460 C620,490 540,420 560,340 Z" />
          <path d="M430,490 C540,460 620,530 610,630 C510,660 420,580 430,490 Z" />
          <path d="M620,620 C730,590 810,660 790,760 C680,780 600,700 620,620 Z" />
          <path d="M780,140 C870,110 950,170 930,260 C840,280 760,220 780,140 Z" />
          <path d="M890,320 C970,290 1040,360 1010,440 C930,460 860,390 890,320 Z" />
        </g>

        {/* Right-side foliage canopy */}
        <g fill="#0c2618" opacity="0.46" filter="url(#leafBlurSoft)">
          <path d="M1110,-20 C1250,40 1380,120 1480,220 L1480,-20 Z" />
          <path d="M1070,220 C1200,170 1350,240 1470,380 C1310,420 1160,350 1070,220 Z" />
          <path d="M1140,480 C1280,430 1410,510 1480,660 C1320,690 1190,610 1140,480 Z" />
          <path d="M1010,720 C1150,660 1330,740 1460,920 L990,920 Z" />
        </g>
      </svg>
    </div>
  );
}
