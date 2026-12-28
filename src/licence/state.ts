/**
 * The app's licence rules, as pure functions of what is stored and the time:
 *  - a 14-day trial from the first launch (the server's first-seen date wins after a reinstall);
 *  - signed in with a live plan (owner or team agent): unlocked, and for 7 days offline after
 *    the last successful check, never past the plan's access date;
 *  - the clock set back more than 5 minutes locks the app (like the desktop's clock guard).
 */

export const TRIAL_DAYS = 14;
export const OFFLINE_GRACE_DAYS = 7;
const DAY = 86_400_000;
const CLOCK_TOLERANCE = 5 * 60_000;

export interface Entitlement {
  active: boolean;
  via: 'plan' | 'team' | null;
  plan: string | null;
  /** Last day access lasts (YYYY-MM-DD), or null for no end. */
  accessUntil: string | null;
  /** When the server last confirmed it (ms). */
  checkedAt: number;
}

export interface Stored {
  installedAt: number;
  /** The server's first-seen date for this phone (ms), once known. */
  serverTrialStart?: number;
  /** Latest time the app has seen; never moves back. */
  highWater: number;
  entitlement?: Entitlement;
  customer?: { name: string; email: string };
}

export type LockReason = 'trial_ended' | 'no_plan' | 'check_needed' | 'clock';

export type Status =
  | { kind: 'trial'; daysLeft: number; endsAt: number }
  | { kind: 'licensed'; via: 'plan' | 'team'; plan: string | null; until: number | null; offlineUntil: number }
  | { kind: 'locked'; reason: LockReason };

export const freshState = (now: number): Stored => ({ installedAt: now, highWater: now });

const endOfDay = (isoDay: string) => Date.parse(`${isoDay}T23:59:59.999Z`);

export function trialStart(s: Stored): number {
  return Math.min(s.installedAt, s.serverTrialStart ?? Number.POSITIVE_INFINITY);
}

/** Evaluate the licence now; also returns the state with the advanced high-water mark to store. */
export function evaluate(stored: Stored, now: number): { status: Status; next: Stored } {
  if (now < stored.highWater - CLOCK_TOLERANCE) {
    return { status: { kind: 'locked', reason: 'clock' }, next: stored };
  }
  const next: Stored = { ...stored, highWater: Math.max(stored.highWater, now) };

  const e = stored.entitlement;
  if (e?.active && e.via) {
    const until = e.accessUntil ? endOfDay(e.accessUntil) : null;
    const offlineUntil = e.checkedAt + OFFLINE_GRACE_DAYS * DAY;
    if (now <= offlineUntil && (until === null || now <= until)) {
      return { status: { kind: 'licensed', via: e.via, plan: e.plan, until, offlineUntil }, next };
    }
  }

  const endsAt = trialStart(stored) + TRIAL_DAYS * DAY;
  if (now < endsAt) {
    // Capped: the screen may evaluate with a clock read a moment before the install time was
    // stored, which would otherwise round a fresh 14-day trial up to "15 days left".
    return { status: { kind: 'trial', daysLeft: Math.min(TRIAL_DAYS, Math.max(1, Math.ceil((endsAt - now) / DAY))), endsAt }, next };
  }
  const reason: LockReason = !e ? 'trial_ended' : e.active ? 'check_needed' : 'no_plan';
  return { status: { kind: 'locked', reason }, next };
}

export const canUseTools = (s: Status) => s.kind !== 'locked';
