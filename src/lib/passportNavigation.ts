export type PassportSpread = 0 | 1 | 2 | 3 | 4 | 5;

export interface PassportAuthGate {
  isAuthenticated: boolean;
  isPinVerified: boolean;
}

export interface SpreadMeta {
  spread: PassportSpread;
  leftPageNum: string;
  rightPageNum: string;
  title: string;
  shortLabel: string;
  requiresAuth: boolean;
  requiresPin: boolean;
}

export const PASSPORT_SPREADS: readonly SpreadMeta[] = [
  {
    spread: 1,
    leftPageNum: '01',
    rightPageNum: '02',
    title: 'Identity & Sign-In',
    shortLabel: '01–02 Sign In',
    requiresAuth: false,
    requiresPin: false,
  },
  {
    spread: 2,
    leftPageNum: '03',
    rightPageNum: '04',
    title: 'Passport PIN Vault',
    shortLabel: '03–04 PIN',
    requiresAuth: true,
    requiresPin: false,
  },
  {
    spread: 3,
    leftPageNum: '05',
    rightPageNum: '06',
    title: 'My Redeem Code',
    shortLabel: '05–06 Rewards',
    requiresAuth: true,
    requiresPin: true,
  },
  {
    spread: 4,
    leftPageNum: '07',
    rightPageNum: '08',
    title: 'Redemption Archive',
    shortLabel: '07–08 Archive',
    requiresAuth: true,
    requiresPin: true,
  },
] as const;

export function canAccessSpread(spread: PassportSpread, gate: PassportAuthGate): {
  allowed: boolean;
  reason?: string;
} {
  if (spread === 0 || spread === 1) {
    return { allowed: true };
  }
  if (spread === 2) {
    if (!gate.isAuthenticated) {
      return { allowed: false, reason: 'Sign in with Google on Page 02 first.' };
    }
    return { allowed: true };
  }
  if (!gate.isAuthenticated) {
    return { allowed: false, reason: 'Sign in with Google first to open your reward pages.' };
  }
  if (!gate.isPinVerified) {
    return { allowed: false, reason: 'Verify your 6-digit passport PIN before viewing rewards.' };
  }
  return { allowed: true };
}

export function getNextAccessibleSpread(
  current: PassportSpread,
  direction: 'next' | 'prev',
  gate: PassportAuthGate,
): { target: PassportSpread; blockedReason?: string } {
  if (direction === 'prev') {
    if (current <= 1) return { target: 0 };
    return { target: (current - 1) as PassportSpread };
  }

  if (current >= 5) {
    return { target: 5 };
  }
  const candidate = (current + 1) as PassportSpread;
  const check = canAccessSpread(candidate, gate);
  if (!check.allowed) {
    return { target: current, blockedReason: check.reason };
  }
  return { target: candidate };
}

export function resolvePostAuthSpread(gate: PassportAuthGate): PassportSpread {
  if (!gate.isAuthenticated) return 1;
  if (!gate.isPinVerified) return 2;
  return 3;
}

export function formatCurrencyAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency.toUpperCase()} ${amount}`;
  }
}

export function formatPassportDate(isoString?: string): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
    .format(date)
    .toUpperCase();
}
