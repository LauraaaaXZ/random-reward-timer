import { useEffect, useState } from 'react';
import { categoryName, clockOf, copy, dateOf, durationText, minutesText } from '../i18n';
import { isSameLocalDay, todaysSamples, validSamples } from '../engine/stats';
import type { SessionRecord } from '../store/storage';

type Tab = 'today' | 'all';

/** Plain-text log. Deliberately no streaks, heatmaps or "failure rate". */
export function ReceiptSheet({
  sessions,
  onClose,
  onOpenCalibration,
}: {
  sessions: SessionRecord[];
  onClose: () => void;
  onOpenCalibration: () => void;
}) {
  const [tab, setTab] = useState<Tab>('today');
  const now = Date.now();
  const today = todaysSamples(sessions, now);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="receipt" role="dialog" aria-modal="true" aria-label={copy.receiptTitle} onClick={(e) => e.stopPropagation()}>
        <div className="receipt-head">
          <span>PROBE · {copy.receiptTitle}</span>
          <span className="receipt-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'today'} className={tab === 'today' ? 'tab-on' : ''} onClick={() => setTab('today')}>
              {copy.receiptToday}
            </button>
            <span aria-hidden>|</span>
            <button role="tab" aria-selected={tab === 'all'} className={tab === 'all' ? 'tab-on' : ''} onClick={() => setTab('all')}>
              {copy.receiptAll}
            </button>
          </span>
        </div>
        <div className="receipt-rule" />
        {tab === 'today' ? (
          <>
            <div className="receipt-date">{dateOf(now)}</div>
            {today.length ? <Rows rows={today} /> : <p className="muted small">{copy.receiptEmpty}</p>}
            <div className="receipt-rule" />
            <div className="receipt-foot">
              <span>{today.length ? copy.receiptTotal(today.length, durationText(today.reduce((a, r) => a + r.durationSeconds, 0))) : ''}</span>
              <button className="link" onClick={onOpenCalibration}>
                {copy.receiptToCalibration}
              </button>
            </div>
          </>
        ) : (
          <AllDays sessions={sessions} />
        )}
        <button className="ghost wide" onClick={onClose}>
          {copy.close}
        </button>
      </div>
    </div>
  );
}

function Rows({ rows }: { rows: SessionRecord[] }) {
  return (
    <ol className="receipt-rows">
      {rows.map((r) => (
        <li key={r.sessionId}>
          <span>{clockOf(r.startedAt)}</span>
          <span className="receipt-cat">{categoryName(r.category, r.categoryLabel)}</span>
          <span className="receipt-dur">{minutesText(r.durationSeconds / 60)}</span>
          <span className="receipt-status">
            {copy.statusShort[r.endStatus]}
            {r.retreatReason ? ` · ${copy.reasons[r.retreatReason]}` : ''}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Every day, newest day first; rows inside a day in time order, like a receipt. */
function AllDays({ sessions }: { sessions: SessionRecord[] }) {
  const sorted = validSamples(sessions).sort((a, b) => b.startedAt - a.startedAt);
  if (!sorted.length) return <p className="muted small">{copy.receiptAllEmpty}</p>;
  const days: SessionRecord[][] = [];
  for (const s of sorted) {
    const last = days[days.length - 1];
    if (last && isSameLocalDay(last[0]!.startedAt, s.startedAt)) last.push(s);
    else days.push([s]);
  }
  return (
    <div className="receipt-days">
      {days.map((rows) => {
        const asc = [...rows].reverse();
        return (
          <section key={rows[0]!.sessionId}>
            <div className="receipt-date">
              <span>{dateOf(rows[0]!.startedAt)}</span>
              <span>{copy.receiptTotal(rows.length, durationText(rows.reduce((a, r) => a + r.durationSeconds, 0)))}</span>
            </div>
            <Rows rows={asc} />
          </section>
        );
      })}
    </div>
  );
}
