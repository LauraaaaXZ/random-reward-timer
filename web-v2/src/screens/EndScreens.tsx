import { FormEvent, useState } from 'react';
import { copy, durationText } from '../i18n';
import { MAX_SESSION_SECONDS } from '../engine/session';
import type { ActiveSession, EndStatus, PendingEnd } from '../store/storage';
import type { AnomalyChoice } from '../App';

/** One-step confirm for > 3 h sessions or > 2 h absences. */
export function AnomalyScreen({
  session,
  pending,
  onChoose,
}: {
  session: ActiveSession;
  pending: PendingEnd;
  onChoose: (c: AnomalyChoice) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [minutes, setMinutes] = useState(() => String(Math.min(60, Math.round(pending.durationSeconds / 60))));
  const dur = durationText(pending.durationSeconds);
  const valid = Number(minutes) >= 1;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) onChoose({ kind: 'edit', minutes: Number(minutes) });
  }

  return (
    <section className="screen end">
      <p className="label">{session.taskName || copy.untitled}</p>
      <h2 className="end-title">{copy.anomalyTitle}</h2>
      <p className="muted">
        {pending.durationSeconds > MAX_SESSION_SECONDS ? copy.anomalyLong(dur) : copy.anomalyAway}
      </p>
      <div className="stack">
        <button className="big" onClick={() => onChoose({ kind: 'keep' })}>
          {copy.anomalyKeep(dur)}
        </button>
        {editing ? (
          <form className="edit-row" onSubmit={submit}>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={Math.max(1, Math.round(pending.durationSeconds / 60))}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              autoFocus
            />
            <span className="muted">{copy.anomalyEditUnit}</span>
            <button type="submit" className="primary primary-compact" disabled={!valid}>
              <span className="primary-title">{copy.anomalyEditSave}</span>
            </button>
          </form>
        ) : (
          <button className="big" onClick={() => setEditing(true)}>
            {copy.anomalyEdit}
          </button>
        )}
        <button className="big big-quiet" onClick={() => onChoose({ kind: 'discard' })}>
          {copy.anomalyDiscard}
        </button>
      </div>
    </section>
  );
}

/** 1-second calibration: three big buttons, skippable. */
export function CalibrateScreen({
  session,
  categoryLabel,
  pending,
  onChoose,
}: {
  session: ActiveSession;
  categoryLabel: string;
  pending: PendingEnd;
  onChoose: (s: EndStatus) => void;
}) {
  return (
    <section className="screen end">
      <p className="label">
        {categoryLabel} · {durationText(pending.durationSeconds)}
        {session.taskName ? ` · ${session.taskName}` : ''}
      </p>
      <h2 className="end-title">{copy.calibrateTitle}</h2>
      <div className="stack">
        <button className="big" onClick={() => onChoose('done')}>
          {copy.statusDone}
        </button>
        <button className="big" onClick={() => onChoose('ongoing')}>
          {copy.statusOngoing}
        </button>
        <button className="big" onClick={() => onChoose('retreat')}>
          {copy.statusRetreat}
        </button>
      </div>
      <button className="link link-quiet center" onClick={() => onChoose('skipped')}>
        {copy.skip}
      </button>
    </section>
  );
}
