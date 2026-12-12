import { useEffect, useRef, useState } from 'react';
import { copy } from '../i18n';
import { elapsedSeconds, formatClock, targetSeconds } from '../engine/session';
import type { ActiveSession } from '../store/storage';

export function TimerScreen({
  session,
  categoryLabel,
  onExtend,
  onStop,
  onMilestone,
}: {
  session: ActiveSession;
  categoryLabel: string;
  onExtend: () => void;
  onStop: () => void;
  onMilestone: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());

  // The clock is always recomputed from startedAt, so throttled background
  // timers, a locked phone or a reload never drift the real elapsed time.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    const onVisible = () => setNow(Date.now());
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const elapsed = elapsedSeconds(session.startedAt, now);
  const target = targetSeconds(session.plannedMinutes, session.extendedMinutes);
  const remaining = target - elapsed;
  const timeUp = remaining <= 0;
  const progress = target > 0 ? Math.min(1, elapsed / target) : 1;
  const clock = formatClock(timeUp ? -remaining : remaining);

  // One gentle buzz per target (re-armed after each extension); no sound, no lock.
  const buzzedFor = useRef<number | null>(null);
  useEffect(() => {
    if (timeUp && buzzedFor.current !== target) {
      buzzedFor.current = target;
      // Browsers block (and log an error for) vibrate before any user gesture,
      // e.g. when a reload restores an already-expired timer.
      const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
      if (ua?.hasBeenActive) navigator.vibrate?.([120, 80, 120]);
    }
  }, [timeUp, target]);

  // milestone_5m_passed: once per session (App persists the flag across reloads).
  const passed5m = elapsed >= 300;
  useEffect(() => {
    if (passed5m && !session.milestone5m) onMilestone();
  }, [passed5m, session.milestone5m, onMilestone]);

  useEffect(() => {
    document.title = timeUp ? copy.titleTimeUp : copy.titleRunning(clock);
  }, [timeUp, clock]);

  return (
    <section className="screen timer">
      <div className="timer-meta">
        <span>{categoryLabel}</span>
        <span className="dot">·</span>
        <span>{copy.modeLabel[session.mode]}</span>
        {session.extendedMinutes ? (
          <>
            <span className="dot">·</span>
            <span>{copy.extendedNote(session.extendedMinutes)}</span>
          </>
        ) : null}
      </div>
      <h1 className="timer-task">{session.taskName || copy.untitled}</h1>

      <div className={timeUp ? 'clock clock-over' : 'clock'} aria-live="off">
        {timeUp ? '+' : ''}
        {clock}
      </div>
      <div className="rule" aria-hidden>
        <div className="rule-fill" style={{ transform: `scaleX(${progress})` }} />
      </div>

      {timeUp ? (
        <div className="timeup">
          <p className="timeup-label">{copy.timeUp}</p>
          <button className="primary primary-compact" onClick={onExtend}>
            <span className="primary-title">{copy.extendCta}</span>
          </button>
          <button className="ghost wide" onClick={onStop}>
            {copy.finishCta}
          </button>
        </div>
      ) : (
        <button className="ghost wide quiet-stop" onClick={onStop}>
          {session.mode === 'estimate' ? copy.stopEarly : copy.stopProbe}
        </button>
      )}
    </section>
  );
}
