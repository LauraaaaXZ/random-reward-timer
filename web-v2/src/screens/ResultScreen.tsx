import { cardNo, categoryName, clockOf, copy, dateOf, durationText } from '../i18n';
import { formatClock } from '../engine/session';
import { RETREAT_REASONS, isProbe } from '../engine/stats';
import type { RetreatReason, SessionRecord } from '../store/storage';

/** Single-session result card, quiet enough to screenshot. */
export function ResultScreen({
  record,
  ordinal,
  onReason,
  onRetry,
  onClose,
}: {
  record: SessionRecord;
  ordinal: number;
  onReason: (r: RetreatReason | undefined) => void;
  onRetry?: () => void;
  onClose: () => void;
}) {
  const actual = durationText(record.durationSeconds);
  const plan = isProbe(record) ? copy.cardProbe(record.plannedMinutes, actual) : copy.cardEstimate(record.plannedMinutes, actual);

  return (
    <section className="screen result">
      <article className="card">
        <div className="card-head">
          <span>PROBE · {cardNo(ordinal)}</span>
          <span>
            {dateOf(record.startedAt).slice(5)} {clockOf(record.startedAt)}
          </span>
        </div>
        <p className="card-task">
          {categoryName(record.category, record.categoryLabel)}
          {record.taskName ? ` · ${record.taskName}` : ''}
        </p>
        <div className="card-clock">{record.durationEdited ? actual : formatClock(record.durationSeconds)}</div>
        <p className="card-plan">
          {plan}
          {record.extendedMinutes ? ` · ${copy.cardExtended(record.extendedMinutes)}` : ''}
        </p>
        {record.durationEdited ? <p className="card-note">{copy.cardEdited}</p> : null}
        <div className="card-rule" />
        <p className="card-status">
          <span>{copy.statusShort[record.endStatus]}</span>
          <span className="card-line">{copy.cardLine[record.endStatus]}</span>
        </p>
      </article>

      {record.endStatus === 'retreat' ? (
        <div className="reasons">
          <span className="label">{copy.reasonPrompt}</span>
          <div className="chips">
            {RETREAT_REASONS.map((r) => (
              <button
                key={r}
                className={record.retreatReason === r ? 'chip chip-on' : 'chip'}
                aria-pressed={record.retreatReason === r}
                onClick={() => onReason(record.retreatReason === r ? undefined : r)}
              >
                {copy.reasons[r]}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="stack">
        {onRetry ? (
          <button className="primary primary-compact" onClick={onRetry}>
            <span className="primary-title">{copy.retryCta}</span>
          </button>
        ) : null}
        <button className="ghost wide" onClick={onClose}>
          {copy.backHome}
        </button>
      </div>
    </section>
  );
}
