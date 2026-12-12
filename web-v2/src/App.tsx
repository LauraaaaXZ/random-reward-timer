import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { browserLang, categoryName, copy, setLang } from './i18n';
import { createAppAnalytics, type EndStatusEvent } from './analytics';
import { backupFileName, exportBackup, mergeBackup, parseBackup } from './engine/backup';
import { parseLaunchParams, stripLaunchParams } from './engine/launch';
import { classifyEnd, editedDurationSeconds, elapsedSeconds, isLongAbsence, PROBE_MINUTES, EXTEND_MINUTES } from './engine/session';
import { parseTodoImport } from './engine/text';
import { uuid } from './lib/id';
import {
  ActiveSession,
  AppData,
  Category,
  categoryLabelOf,
  EndStatus,
  Lang,
  load,
  MAX_CATEGORIES,
  MAX_CATEGORY_LABEL,
  MAX_TODOS,
  Mode,
  RetreatReason,
  SessionRecord,
  update,
} from './store/storage';
import { StartScreen } from './screens/StartScreen';
import { TimerScreen } from './screens/TimerScreen';
import { AnomalyScreen, CalibrateScreen } from './screens/EndScreens';
import { ResultScreen } from './screens/ResultScreen';
import { CalibrationScreen } from './screens/CalibrationScreen';

// Dev-only tools: in a production build this branch is constant-false, so the
// module (and its strings) is never bundled.
const DevTools = import.meta.env.DEV ? lazy(() => import('./dev/DevTools')) : null;
const analytics = createAppAnalytics(() => load().anonId);
let pageOpenSent = false; // StrictMode runs effects twice in dev
let launchHandled = false;

export type StartInput = { mode: Mode; category: Category; plannedMinutes: number; taskName?: string; todoId?: string };
export type AnomalyChoice = { kind: 'keep' } | { kind: 'edit'; minutes: number } | { kind: 'discard' };

const HEARTBEAT_MS = 15_000;
/** The "继续刚才" bar disappears after this long. */
const ONGOING_TTL_MS = 12 * 3600_000;

export default function App() {
  const [data, setData] = useState<AppData>(load);
  const lang: Lang = data.prefs.lang ?? browserLang();
  // Idempotent, and synchronous so this very render already uses the right dictionary.
  setLang(lang);
  /** Session waiting to report session_end_status (retreats wait for an optional reason). */
  const pendingEndEvent = useRef<{ sessionId: string; mode: ActiveSession['mode']; category: string; status: EndStatus } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [view, setView] = useState<'home' | 'calibration'>('home');
  const [resultId, setResultId] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const commit = useCallback((fn: (d: AppData) => AppData) => setData(update(fn)), []);
  const flash = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);
  const clearToast = useCallback(() => {
    window.clearTimeout(toastTimer.current);
    setToast(null);
  }, []);

  const active = data.active;

  const trackEnd = useCallback(
    (s: Pick<ActiveSession, 'sessionId' | 'mode' | 'category'>, status: EndStatusEvent, retreatReason?: RetreatReason, beacon = false) => {
      analytics.track('session_end_status', { sessionId: s.sessionId, mode: s.mode, category: s.category, endStatus: status, retreatReason, lang }, { beacon });
    },
    [lang],
  );

  /** Send the held-back end event (if any), with the retreat reason when one was picked. */
  const flushEndEvent = useCallback(
    (reason?: RetreatReason, beacon = false) => {
      const p = pendingEndEvent.current;
      if (!p) return;
      pendingEndEvent.current = null;
      trackEnd(p, p.status, reason, beacon);
    },
    [trackEnd],
  );

  useEffect(() => {
    if (!pageOpenSent) {
      pageOpenSent = true;
      analytics.track('page_open', { lang });
    }
    const onHide = () => flushEndEvent(undefined, true);
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [flushEndEvent, lang]);

  // ── stop: decide misclick / anomaly / normal ──────────────────────────
  const stop = useCallback(
    (forceConfirm = false) => {
      const current = load().active;
      if (!current || current.pendingEnd) return;
      const now = Date.now();
      const duration = elapsedSeconds(current.startedAt, now);
      const gap = Math.max(current.longestGapMs, now - current.lastSeenAt);
      const check = forceConfirm ? 'anomaly' : classifyEnd(duration, gap);
      if (check === 'misclick') {
        trackEnd(current, 'misclick');
        commit((d) => ({ ...d, active: null }));
        flash(copy.toastMisclick);
        return;
      }
      commit((d) => ({
        ...d,
        active: d.active && {
          ...d.active,
          longestGapMs: gap,
          pendingEnd: { endedAt: now, durationSeconds: duration, durationEdited: false, needsConfirm: check === 'anomaly' },
        },
      }));
    },
    [commit, flash, trackEnd],
  );

  // ── liveness: heartbeat + background/return + long-absence detection ──
  useEffect(() => {
    if (!active || active.pendingEnd) return;
    const touch = () => {
      const current = load().active;
      if (!current || current.pendingEnd) return;
      const now = Date.now();
      if (isLongAbsence(current.lastSeenAt, now)) {
        // Back after > 2 h (tab hidden, phone locked, laptop asleep, or reopened).
        stop(true);
        return;
      }
      const gap = now - current.lastSeenAt;
      commit((d) => ({
        ...d,
        active: d.active && { ...d.active, lastSeenAt: now, longestGapMs: Math.max(d.active.longestGapMs, gap) },
      }));
    };
    touch(); // also covers a page reload / reopen
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') touch();
    }, HEARTBEAT_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') touch();
      else commit((d) => ({ ...d, active: d.active && !d.active.pendingEnd ? { ...d.active, lastSeenAt: Date.now() } : d.active }));
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', touch);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', touch);
    };
  }, [active?.sessionId, Boolean(active?.pendingEnd), commit, stop]);

  // URL launch hook: /?start=5&cat=deep&task=…  Runs once per page load.
  useEffect(() => {
    if (launchHandled) return;
    launchHandled = true;
    const req = parseLaunchParams(window.location.search);
    if (!req) return;
    // Clear the parameters first, so a refresh can never start a second round.
    window.history.replaceState(window.history.state, '', stripLaunchParams(window.location.href));
    const d = load();
    if (d.active) return; // a running timer is never overwritten
    const category = req.category ?? d.prefs.lastCategory;
    start({ mode: req.mode, category, plannedMinutes: req.plannedMinutes, taskName: req.taskName });
  }, []);

  // Keep the tab title quiet when nothing runs.
  useEffect(() => {
    if (!active || active.pendingEnd) document.title = copy.titleIdle;
  }, [active, lang]);

  // ── session actions ───────────────────────────────────────────────────
  function start(input: StartInput) {
    clearToast(); // a new round starts clean
    flushEndEvent();
    setResultId(null);
    setView('home');
    const now = Date.now();
    const sessionId = uuid();
    analytics.track('session_start', { sessionId, mode: input.mode, category: input.category, lang });
    commit((d) => {
      const session: ActiveSession = {
        sessionId,
        mode: input.mode,
        category: input.category,
        categoryLabel: categoryLabelOf(d, input.category),
        plannedMinutes: input.plannedMinutes,
        extendedMinutes: 0,
        startedAt: now,
        lastSeenAt: now,
        longestGapMs: 0,
        taskName: input.taskName?.trim() || undefined,
        todoId: input.todoId,
      };
      return { ...d, active: session, prefs: { ...d.prefs, lastCategory: input.category, lastOngoing: undefined } };
    });
  }

  function grab(category: Category) {
    const pool = load().todos;
    if (!pool.length) {
      flash(copy.toastPoolEmpty);
      return false;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)]!;
    start({ mode: 'random_pick', category, plannedMinutes: PROBE_MINUTES, taskName: pick.text, todoId: pick.id });
    flash(copy.toastGrabbed(pick.text));
    return true;
  }

  function startTodo(todoId: string, category: Category) {
    const t = load().todos.find((x) => x.id === todoId);
    if (t) start({ mode: 'probe_5m', category, plannedMinutes: PROBE_MINUTES, taskName: t.text, todoId: t.id });
  }

  function retryLast() {
    const d = load();
    const last = d.prefs.lastOngoing;
    if (!last) return;
    const category = d.categories.some((c) => c.id === last.category) ? last.category : d.categories[0]!.id;
    const todoId = last.todoId && d.todos.some((t) => t.id === last.todoId) ? last.todoId : undefined;
    start({ mode: 'probe_5m', category, plannedMinutes: PROBE_MINUTES, taskName: last.taskName, todoId });
  }

  function markMilestone() {
    const current = load().active;
    if (!current || current.milestone5m) return;
    analytics.track('milestone_5m_passed', { sessionId: current.sessionId, mode: current.mode, category: current.category, lang });
    commit((d) => ({ ...d, active: d.active && { ...d.active, milestone5m: true } }));
  }

  function extend() {
    commit((d) => ({ ...d, active: d.active && { ...d.active, extendedMinutes: d.active.extendedMinutes + EXTEND_MINUTES } }));
  }

  function resolveAnomaly(choice: AnomalyChoice) {
    const current = load().active;
    if (!current?.pendingEnd) return;
    if (choice.kind === 'discard') {
      trackEnd(current, 'discarded');
      commit((d) => ({ ...d, active: null }));
      flash(copy.toastDiscarded);
      return;
    }
    let duration = current.pendingEnd.durationSeconds;
    let edited = false;
    if (choice.kind === 'edit') {
      const s = editedDurationSeconds(choice.minutes, current.pendingEnd.durationSeconds);
      if (s === null) return;
      duration = s;
      edited = true;
    }
    commit((d) => ({
      ...d,
      active: d.active?.pendingEnd
        ? { ...d.active, pendingEnd: { ...d.active.pendingEnd, durationSeconds: duration, durationEdited: edited, needsConfirm: false } }
        : d.active,
    }));
  }

  function calibrate(status: EndStatus) {
    const current = load().active;
    if (!current?.pendingEnd) return;
    const end = current.pendingEnd;
    const now = Date.now();
    commit((d) => {
      const categoryLabel = categoryLabelOf(d, current.category, current.categoryLabel);
      const record: SessionRecord = {
        sessionId: current.sessionId,
        mode: current.mode,
        category: current.category,
        categoryLabel,
        plannedMinutes: current.plannedMinutes,
        startedAt: current.startedAt,
        endedAt: end.endedAt,
        extendedMinutes: current.extendedMinutes,
        endStatus: status,
        durationSeconds: end.durationSeconds,
        durationEdited: end.durationEdited,
        taskName: current.taskName,
      };
      return {
        ...d,
        active: null,
        sessions: [...d.sessions, record],
        // A to-do that got done leaves the pool.
        todos: status === 'done' && current.todoId ? d.todos.filter((t) => t.id !== current.todoId) : d.todos,
        prefs: {
          ...d.prefs,
          lastOngoing:
            status === 'ongoing'
              ? { category: current.category, categoryLabel, taskName: current.taskName, todoId: current.todoId, at: now }
              : d.prefs.lastOngoing,
        },
      };
    });
    flushEndEvent();
    if (status === 'retreat') pendingEndEvent.current = { sessionId: current.sessionId, mode: current.mode, category: current.category, status };
    else trackEnd(current, status);
    if (status === 'skipped') flash(copy.toastSkipped);
    else setResultId(current.sessionId);
  }

  function setRetreatReason(sessionId: string, reason: RetreatReason | undefined) {
    if (reason && pendingEndEvent.current?.sessionId === sessionId) flushEndEvent(reason);
    commit((d) => ({ ...d, sessions: d.sessions.map((s) => (s.sessionId === sessionId ? { ...s, retreatReason: reason } : s)) }));
  }

  // ── categories ────────────────────────────────────────────────────────
  function addCategory(raw: string): boolean {
    const label = raw.trim().slice(0, MAX_CATEGORY_LABEL);
    if (!label) return false;
    const d = load();
    if (d.categories.length >= MAX_CATEGORIES) {
      flash(copy.toastCategoryFull);
      return false;
    }
    if (d.categories.some((c) => c.label === label || categoryName(c.id, c.label) === label)) {
      flash(copy.toastCategoryDup);
      return false;
    }
    const id = `c_${uuid().slice(0, 8)}`;
    commit((x) => ({ ...x, categories: [...x.categories, { id, label }], prefs: { ...x.prefs, lastCategory: id } }));
    return true;
  }

  function removeCategory(id: string) {
    if (load().categories.length <= 1) {
      flash(copy.toastCategoryLast);
      return;
    }
    commit((x) => {
      const categories = x.categories.filter((c) => c.id !== id);
      return { ...x, categories, prefs: { ...x.prefs, lastCategory: x.prefs.lastCategory === id ? categories[0]!.id : x.prefs.lastCategory } };
    });
  }

  function selectCategory(id: string) {
    commit((d) => ({ ...d, prefs: { ...d.prefs, lastCategory: id } }));
  }

  // ── to-do pool ────────────────────────────────────────────────────────
  function importTodos(text: string): number {
    const d = load();
    const room = MAX_TODOS - d.todos.length;
    if (room <= 0) {
      flash(copy.toastPoolFull);
      return 0;
    }
    const { items, skipped } = parseTodoImport(text, d.todos.map((t) => t.text), room);
    if (items.length) {
      const now = Date.now();
      commit((x) => ({ ...x, todos: [...x.todos, ...items.map((t, i) => ({ id: uuid(), text: t, createdAt: now + i }))] }));
    }
    flash(copy.toastImported(items.length, skipped));
    return items.length;
  }

  function addTodo(text: string) {
    const d = load();
    if (d.todos.length >= MAX_TODOS) {
      flash(copy.toastPoolFull);
      return;
    }
    // Same cleaning/dedupe as a batch import, silently.
    const { items } = parseTodoImport(text, d.todos.map((x) => x.text), 1);
    if (!items.length) return;
    commit((x) => ({ ...x, todos: [...x.todos, { id: uuid(), text: items[0]!, createdAt: Date.now() }] }));
  }
  function removeTodo(id: string) {
    commit((d) => ({ ...d, todos: d.todos.filter((t) => t.id !== id) }));
  }
  function clearTodos() {
    commit((d) => ({ ...d, todos: [] }));
  }

  // ── language ──────────────────────────────────────────────────────
  function chooseLang(next: Lang) {
    commit((d) => ({ ...d, prefs: { ...d.prefs, lang: next } }));
  }

  // ── backup ────────────────────────────────────────────────────────────
  function exportJson() {
    const blob = new Blob([exportBackup(load())], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = backupFileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    flash(copy.toastExported);
  }

  function importJson(text: string) {
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      flash(copy.backupErrors[parsed.error]);
      return;
    }
    const merged = mergeBackup(load(), parsed);
    commit((d) => ({ ...d, sessions: merged.sessions, categories: merged.categories }));
    flash(copy.toastBackupMerged(merged.added, merged.duplicates));
  }

  // ── view ──────────────────────────────────────────────────────────────
  const result = resultId ? data.sessions.find((s) => s.sessionId === resultId) : undefined;
  const lastOngoing = data.prefs.lastOngoing && Date.now() - data.prefs.lastOngoing.at < ONGOING_TTL_MS ? data.prefs.lastOngoing : undefined;
  const sessionLabel = active ? categoryName(active.category, categoryLabelOf(data, active.category, active.categoryLabel)) : '';

  let screen;
  if (active?.pendingEnd?.needsConfirm)
    screen = <AnomalyScreen session={active} pending={active.pendingEnd} onChoose={resolveAnomaly} />;
  else if (active?.pendingEnd)
    screen = <CalibrateScreen session={active} categoryLabel={sessionLabel} pending={active.pendingEnd} onChoose={calibrate} />;
  else if (active) screen = <TimerScreen session={active} categoryLabel={sessionLabel} onExtend={extend} onStop={() => stop()} onMilestone={markMilestone} />;
  else if (result)
    screen = (
      <ResultScreen
        record={result}
        ordinal={data.sessions.indexOf(result) + 1}
        onReason={(r) => setRetreatReason(result.sessionId, r)}
        onRetry={result.endStatus === 'ongoing' ? retryLast : undefined}
        onClose={() => {
          flushEndEvent();
          setResultId(null);
        }}
      />
    );
  else if (view === 'calibration')
    screen = (
      <CalibrationScreen
        sessions={data.sessions}
        onBack={() => setView('home')}
        onExport={exportJson}
        onImport={importJson}
        onFileError={() => flash(copy.toastFileFail)}
        devTools={
          DevTools ? (
            <Suspense fallback={null}>
              <DevTools data={data} onChange={(sessions, message) => {
                commit((d) => ({ ...d, sessions }));
                flash(message);
              }} />
            </Suspense>
          ) : null
        }
      />
    );
  else
    screen = (
      <StartScreen
        sessions={data.sessions}
        todos={data.todos}
        categories={data.categories}
        selected={data.prefs.lastCategory}
        lastOngoing={lastOngoing}
        onSelectCategory={selectCategory}
        onAddCategory={addCategory}
        onRemoveCategory={removeCategory}
        onStart={start}
        onGrab={grab}
        onStartTodo={startTodo}
        onRetry={retryLast}
        onAddTodo={addTodo}
        onImportTodos={importTodos}
        onRemoveTodo={removeTodo}
        onClearTodos={clearTodos}
        onOpenCalibration={() => setView('calibration')}
        onToast={flash}
        lang={lang}
        onLang={chooseLang}
        analyticsOn={analytics.enabled}
      />
    );

  return (
    <div className="app">
      <div className={`toast ${toast ? 'toast-on' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
      <main className="sheet">{screen}</main>
    </div>
  );
}
