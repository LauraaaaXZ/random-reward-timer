import { type ChangeEvent, type ReactNode, useRef } from 'react';
import { categoryName, copy, durationText, minutesText, percentText } from '../i18n';
import { buildReport, MIN_SAMPLES_FOR_CALIBRATION } from '../engine/stats';
import type { SessionRecord } from '../store/storage';

export function CalibrationScreen({
  sessions,
  onBack,
  onExport,
  onImport,
  onFileError,
  devTools,
}: {
  sessions: SessionRecord[];
  onBack: () => void;
  onExport: () => void;
  onImport: (text: string) => void;
  onFileError: () => void;
  devTools: ReactNode;
}) {
  const report = buildReport(sessions);
  const fileRef = useRef<HTMLInputElement>(null);

  function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onImport(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = onFileError;
    reader.readAsText(file);
  }
  // Shared scale for the range bars, so categories compare at a glance.
  const scaleMax = Math.max(1, ...report.categories.map((c) => c.actual.p75));
  const topReason = report.retreats.reasons[0];

  return (
    <section className="screen calibration">
      <header className="masthead">
        <button className="link link-quiet" onClick={onBack}>
          {copy.back}
        </button>
        <span className="wordmark-sub masthead-link">{copy.calTitle}</span>
      </header>

      {!report.ready ? (
        <div className="locked">
          <div className="ticks" aria-hidden>
            {Array.from({ length: MIN_SAMPLES_FOR_CALIBRATION }, (_, i) => (
              <span key={i} className={i < report.validCount ? 'tick tick-on' : 'tick'} />
            ))}
          </div>
          <p>{copy.calLocked(report.missing)}</p>
          <p className="muted small teaser">{copy.calLockedTeaser}</p>
          <p className="muted small">{copy.calLockedSub}</p>
        </div>
      ) : (
        <>
          <section className="cal-block">
            <h3 className="label">{copy.calCategories}</h3>
            {report.categories.map((c) => (
              <div key={c.category} className="cal-row">
                <div className="cal-row-head">
                  <span className="cal-name">{categoryName(c.category, c.label)}</span>
                  <span className="muted small mono">{copy.calSamples(c.actual.n)}</span>
                </div>
                <div className="cal-figure">
                  <span className="cal-median">
                    <small>{copy.calMedian}</small> {minutesText(c.actual.median)}
                  </span>
                  <span className="muted small mono">{copy.calRange(minutesText(c.actual.p25), minutesText(c.actual.p75))}</span>
                </div>
                <div className="range" aria-hidden>
                  <div
                    className="range-iqr"
                    style={{ left: `${(c.actual.p25 / scaleMax) * 100}%`, width: `${Math.max(1, ((c.actual.p75 - c.actual.p25) / scaleMax) * 100)}%` }}
                  />
                  <div className="range-median" style={{ left: `${(c.actual.median / scaleMax) * 100}%` }} />
                </div>
                {c.estimate ? (
                  <p className="muted small">
                    {copy.calEstimate(minutesText(c.estimate.planned.median), minutesText(c.estimate.actual.median), c.estimate.ratio.median.toFixed(1))}
                  </p>
                ) : null}
              </div>
            ))}
          </section>

          <section className="cal-block">
            <h3 className="label">{copy.calSlots}</h3>
            <p className="cal-callout">{report.golden ? copy.calGolden(copy.slots[report.golden]) : copy.calGoldenNone}</p>
            <table className="cal-table">
              <thead>
                <tr>
                  <th />
                  <th>{copy.calContinue}</th>
                  <th>{copy.calStuck}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {report.slots.map((s) => (
                  <tr key={s.slot} className={report.golden === s.slot ? 'golden' : undefined}>
                    <td>{copy.slots[s.slot]}</td>
                    <td className="mono">{percentText(s.continuationRate)}</td>
                    <td className="mono">{percentText(s.stuckRate)}</td>
                    <td className="muted small">{copy.calSlotRow(s.probes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted small">{copy.calSlotNote}</p>
          </section>

          <section className="cal-block">
            <h3 className="label">{copy.calReasons}</h3>
            {topReason ? (
              <>
                <p className="cal-callout">{copy.calTopReason(copy.reasons[topReason.reason])}</p>
                {report.retreats.reasons.map((r) => (
                  <div key={r.reason} className="bar-row">
                    <span>{copy.reasons[r.reason]}</span>
                    <div className="bar">
                      <div className="bar-fill" style={{ width: `${r.share * 100}%` }} />
                    </div>
                    <span className="mono small">{r.count}</span>
                  </div>
                ))}
                {report.retreats.unspecified ? <p className="muted small">{copy.calReasonsUnspecified(report.retreats.unspecified)}</p> : null}
              </>
            ) : (
              <p className="muted small">{copy.calReasonsNone}</p>
            )}
          </section>

          <p className="muted small">{copy.calFootnote}</p>
        </>
      )}

      <footer className="cal-foot">
        {report.restMinutes >= 1 ? <p className="muted small">{copy.calRest(durationText(report.restMinutes * 60))}</p> : null}
        <div className="cal-backup">
          <button className="link link-quiet" onClick={onExport}>
            {copy.exportJson}
          </button>
          <span aria-hidden>·</span>
          <button className="link link-quiet" onClick={() => fileRef.current?.click()}>
            {copy.importJson}
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={pickFile} />
        </div>
      </footer>

      {devTools}
    </section>
  );
}
