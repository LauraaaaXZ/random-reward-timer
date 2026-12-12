// Pure timing rules. No DOM, no storage: everything takes `now` explicitly so it
// can be unit-tested in Step 2.

export const MIN_VALID_SECONDS = 60; // shorter = accidental tap, silently discarded
export const MAX_SESSION_SECONDS = 3 * 60 * 60; // longer = ask before recording
export const MAX_HIDDEN_GAP_MS = 2 * 60 * 60 * 1000; // away longer = ask on return
export const PROBE_MINUTES = 5;
export const EXTEND_MINUTES = 10;
export const ESTIMATE_OPTIONS = [15, 30, 60] as const;

export function elapsedSeconds(startedAt: number, now: number): number {
  return Math.max(0, Math.floor((now - startedAt) / 1000));
}

export function targetSeconds(plannedMinutes: number, extendedMinutes: number): number {
  return Math.max(0, (plannedMinutes + extendedMinutes) * 60);
}

/** mm:ss, or h:mm:ss past an hour. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export type EndCheck = 'misclick' | 'anomaly' | 'normal';

/**
 * How a finished session should be treated before calibration.
 * - misclick: < 60 s, dropped without asking
 * - anomaly: > 3 h, or the page was away > 2 h: one confirm step
 */
export function classifyEnd(durationSeconds: number, longestGapMs = 0): EndCheck {
  if (durationSeconds < MIN_VALID_SECONDS) return 'misclick';
  if (durationSeconds > MAX_SESSION_SECONDS || longestGapMs > MAX_HIDDEN_GAP_MS) return 'anomaly';
  return 'normal';
}

/** True when the page comes back after being away long enough to doubt the timer. */
export function isLongAbsence(lastSeenAt: number, now: number): boolean {
  return now - lastSeenAt > MAX_HIDDEN_GAP_MS;
}

/** Clamp a user-typed "roughly N minutes" into a sane recorded duration. */
export function editedDurationSeconds(minutesInput: number, maxSeconds: number): number | null {
  if (!Number.isFinite(minutesInput) || minutesInput < 1) return null;
  // Can't have worked longer than the clock actually ran.
  return Math.min(Math.round(minutesInput) * 60, Math.max(maxSeconds, 60));
}
