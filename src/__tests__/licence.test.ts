import { evaluate, freshState, OFFLINE_GRACE_DAYS, TRIAL_DAYS, type Stored } from '../licence/state';

const DAY = 86_400_000;
const T0 = Date.parse('2026-12-01T09:00:00Z');

describe('trial', () => {
  it('runs 14 days from the first launch', () => {
    const s = freshState(T0);
    expect(evaluate(s, T0).status).toMatchObject({ kind: 'trial', daysLeft: TRIAL_DAYS });
    expect(evaluate(s, T0 + 13.5 * DAY).status).toMatchObject({ kind: 'trial', daysLeft: 1 });
    expect(evaluate(s, T0 + 14 * DAY).status).toEqual({ kind: 'locked', reason: 'trial_ended' });
  });

  it('uses the server’s earlier date after a reinstall', () => {
    const reinstalled: Stored = { ...freshState(T0 + 10 * DAY), serverTrialStart: T0 };
    expect(evaluate(reinstalled, T0 + 10 * DAY).status).toMatchObject({ kind: 'trial', daysLeft: 4 });
  });

  it('locks when the clock is set back, and the high-water mark only moves forward', () => {
    const { next } = evaluate(freshState(T0), T0 + 5 * DAY);
    expect(next.highWater).toBe(T0 + 5 * DAY);
    expect(evaluate(next, T0 + 2 * DAY).status).toEqual({ kind: 'locked', reason: 'clock' });
    expect(evaluate(next, T0 + 5 * DAY - 60_000).status.kind).toBe('trial'); // small drift is fine
  });
});

describe('trial on first launch', () => {
  it('never shows more days than the trial has, even with a clock read just before install', () => {
    // The screen's clock can be read a moment before the fresh install time is stored.
    expect(evaluate(freshState(T0 + 50), T0).status).toMatchObject({ kind: 'trial', daysLeft: TRIAL_DAYS });
  });
});

describe('signed in with a plan', () => {
  const withPlan = (checkedAt: number, accessUntil: string | null, active = true): Stored => ({
    ...freshState(T0 - 30 * DAY),
    entitlement: { active, via: active ? 'team' : null, plan: 'Pro', accessUntil, checkedAt },
  });

  it('unlocks after the trial and for 7 days offline', () => {
    const s = withPlan(T0, '2027-03-01');
    expect(evaluate(s, T0 + DAY).status).toMatchObject({ kind: 'licensed', via: 'team', plan: 'Pro' });
    expect(evaluate(s, T0 + OFFLINE_GRACE_DAYS * DAY + 1).status).toEqual({ kind: 'locked', reason: 'check_needed' });
  });

  it('never past the plan’s access date', () => {
    const s = withPlan(T0, '2026-12-02');
    expect(evaluate(s, Date.parse('2026-12-02T23:00:00Z')).status.kind).toBe('licensed');
    expect(evaluate(s, Date.parse('2026-12-03T00:00:01Z')).status).toEqual({ kind: 'locked', reason: 'check_needed' });
  });

  it('a signed-in account without a plan gets the trial, then "no plan"', () => {
    expect(evaluate({ ...withPlan(T0, null, false), installedAt: T0 }, T0 + DAY).status.kind).toBe('trial');
    expect(evaluate(withPlan(T0, null, false), T0 + DAY).status).toEqual({ kind: 'locked', reason: 'no_plan' });
  });
});
