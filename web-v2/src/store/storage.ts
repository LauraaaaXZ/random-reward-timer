import { uuid } from '../lib/id';

// ── Schema ────────────────────────────────────────────────────────────────
// All timestamps are epoch milliseconds (number). Everything lives in ONE
// localStorage key so a write is all-or-nothing.

export type Mode = 'probe_5m' | 'estimate' | 'random_pick';
/** Built-in ids; user-made tags get `c_xxxxxxxx`. Old `read` is migrated to `study`. */
export type BuiltinCategory = 'deep' | 'study' | 'admin' | 'rest';
export type Category = string;
export type EndStatus = 'done' | 'ongoing' | 'retreat' | 'skipped';
export type RetreatReason = 'too_big' | 'missing_info' | 'no_energy';
export type Lang = 'zh' | 'en';

export const MODES: Mode[] = ['probe_5m', 'estimate', 'random_pick'];
export const END_STATUSES: EndStatus[] = ['done', 'ongoing', 'retreat', 'skipped'];
export const RETREAT_REASON_IDS: RetreatReason[] = ['too_big', 'missing_info', 'no_energy'];
export const BUILTIN_IDS: BuiltinCategory[] = ['deep', 'study', 'admin', 'rest'];
/** Rest is timed and logged, but kept out of work calibration. */
export const REST_CATEGORY: BuiltinCategory = 'rest';

export interface CategoryDef {
  id: Category;
  /** For built-ins this is only a fallback; the UI shows the localized name. */
  label: string;
}

export const BUILTIN_CATEGORIES: CategoryDef[] = [
  { id: 'deep', label: '深度' },
  { id: 'study', label: '学习' },
  { id: 'admin', label: '杂事' },
  { id: 'rest', label: '休息' },
];
export const MAX_CATEGORIES = 8;
export const MAX_CATEGORY_LABEL = 6;
export const MAX_TODOS = 200;
/** Bump when built-in categories change, so existing users get the new ones once. */
const CATEGORIES_REV = 2;

export function isBuiltinCategory(id: string): id is BuiltinCategory {
  return (BUILTIN_IDS as string[]).includes(id);
}

/** Old ids that map onto a current built-in. */
export function migrateCategoryId(id: string): Category {
  return id === 'read' ? 'study' : id;
}

export interface SessionRecord {
  sessionId: string;
  mode: Mode;
  category: Category;
  plannedMinutes: number;
  startedAt: number;
  endedAt: number;
  extendedMinutes: number;
  endStatus: EndStatus;
  /** Label at the time of the session, so stats survive deleting a tag. Local only, never sent. */
  categoryLabel: string;
  /** Optional one-tap tag after a retreat. */
  retreatReason?: RetreatReason;
  /** Dev-only injected sample (can be wiped in one tap). */
  simulated?: boolean;
  /** Seconds that count for stats: real elapsed, or the user's corrected value. */
  durationSeconds: number;
  /** True when the user replaced the real duration in the >3h / >2h-away confirm. */
  durationEdited: boolean;
  /** Local only. Never sent anywhere. */
  taskName?: string;
}

export interface PendingEnd {
  endedAt: number;
  durationSeconds: number;
  durationEdited: boolean;
  /** Waiting for the one-step "record / edit / discard" confirm. */
  needsConfirm: boolean;
}

export interface ActiveSession {
  sessionId: string;
  mode: Mode;
  category: Category;
  plannedMinutes: number;
  extendedMinutes: number;
  startedAt: number;
  /** Last time the page was visibly alive; used to detect a > 2 h absence. */
  lastSeenAt: number;
  longestGapMs: number;
  /** Snapshot at start (absent on Step 1 sessions). */
  categoryLabel?: string;
  taskName?: string;
  todoId?: string;
  /** milestone_5m_passed already sent for this session (survives reloads). */
  milestone5m?: boolean;
  /** Set once the timer stops, so a reload during calibration resumes there. */
  pendingEnd?: PendingEnd;
}

export interface Todo {
  id: string;
  text: string;
  createdAt: number;
}

/** Shown as the one-line "continue · 5 more minutes" bar after an ongoing. */
export interface LastOngoing {
  category: Category;
  categoryLabel: string;
  taskName?: string;
  todoId?: string;
  at: number;
}

export interface Prefs {
  lastCategory: Category;
  lastOngoing?: LastOngoing;
  /** Unset = follow the browser language. */
  lang?: Lang;
  categoriesRev?: number;
}

export interface AppData {
  version: 1;
  anonId: string;
  createdAt: number;
  sessions: SessionRecord[];
  active: ActiveSession | null;
  todos: Todo[];
  categories: CategoryDef[];
  prefs: Prefs;
}

const KEY = 'probe.v1';

function defaultCategories(): CategoryDef[] {
  return BUILTIN_CATEGORIES.map((c) => ({ ...c }));
}

function fresh(): AppData {
  return {
    version: 1,
    anonId: uuid(),
    createdAt: Date.now(),
    sessions: [],
    active: null,
    todos: [],
    categories: defaultCategories(),
    prefs: { lastCategory: 'deep', categoriesRev: CATEGORIES_REV },
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function builtinLabel(id: string): string | undefined {
  return BUILTIN_CATEGORIES.find((c) => c.id === id)?.label;
}

/** Stored label (custom tags). For built-ins the UI localizes by id instead. */
export function categoryLabelOf(data: Pick<AppData, 'categories'>, id: string, fallback?: string): string {
  return data.categories.find((c) => c.id === id)?.label ?? fallback ?? builtinLabel(id) ?? id;
}

function normalizeCategories(raw: unknown, rev: number | undefined): CategoryDef[] {
  if (!Array.isArray(raw)) return defaultCategories();
  const out: CategoryDef[] = [];
  for (const c of raw) {
    if (!isObject(c) || typeof c.id !== 'string' || typeof c.label !== 'string' || !c.label.trim()) continue;
    const id = migrateCategoryId(c.id);
    if (out.some((o) => o.id === id)) continue;
    out.push({ id, label: isBuiltinCategory(id) ? builtinLabel(id)! : c.label.trim().slice(0, MAX_CATEGORY_LABEL) });
  }
  if (!out.length) return defaultCategories();
  // Older lists predate Study/Rest: add any missing built-in once.
  if ((rev ?? 0) < CATEGORIES_REV) {
    for (const b of BUILTIN_CATEGORIES) if (!out.some((o) => o.id === b.id)) out.push({ ...b });
  }
  return out.slice(0, MAX_CATEGORIES);
}

/**
 * Validate + migrate one session record from storage or a backup file.
 * Returns null for anything unusable instead of throwing.
 */
export function normalizeSession(raw: unknown, labelOf: (id: string) => string = (id) => builtinLabel(id) ?? id): SessionRecord | null {
  if (!isObject(raw)) return null;
  const { sessionId, startedAt, durationSeconds } = raw;
  if (typeof sessionId !== 'string' || !sessionId || !isNum(startedAt) || !isNum(durationSeconds)) return null;
  const category = migrateCategoryId(typeof raw.category === 'string' && raw.category ? raw.category : 'deep');
  const mode = MODES.includes(raw.mode as Mode) ? (raw.mode as Mode) : 'probe_5m';
  const endStatus = END_STATUSES.includes(raw.endStatus as EndStatus) ? (raw.endStatus as EndStatus) : 'skipped';
  const reason = RETREAT_REASON_IDS.includes(raw.retreatReason as RetreatReason) ? (raw.retreatReason as RetreatReason) : undefined;
  const rec: SessionRecord = {
    sessionId,
    mode,
    category,
    categoryLabel:
      isBuiltinCategory(category) ? builtinLabel(category)! : typeof raw.categoryLabel === 'string' && raw.categoryLabel ? raw.categoryLabel : labelOf(category),
    plannedMinutes: isNum(raw.plannedMinutes) ? raw.plannedMinutes : 5,
    startedAt,
    endedAt: isNum(raw.endedAt) ? raw.endedAt : startedAt + durationSeconds * 1000,
    extendedMinutes: isNum(raw.extendedMinutes) ? raw.extendedMinutes : 0,
    endStatus,
    durationSeconds,
    durationEdited: raw.durationEdited === true,
  };
  if (reason && endStatus === 'retreat') rec.retreatReason = reason;
  if (raw.simulated === true) rec.simulated = true;
  if (typeof raw.taskName === 'string' && raw.taskName) rec.taskName = raw.taskName;
  return rec;
}

/** Fill gaps from older/partial data instead of crashing on it. */
export function normalize(raw: unknown): AppData {
  const base = fresh();
  if (!isObject(raw) || raw.version !== 1) return base;
  const rawPrefs = isObject(raw.prefs) ? (raw.prefs as Partial<Prefs>) : {};
  const categories = normalizeCategories(raw.categories, rawPrefs.categoriesRev);
  const labelOf = (id: string) => categoryLabelOf({ categories }, id);
  const sessions = (Array.isArray(raw.sessions) ? raw.sessions : [])
    .map((r) => normalizeSession(r, labelOf))
    .filter((r): r is SessionRecord => r !== null);
  const prefs: Prefs = { ...base.prefs, ...rawPrefs, categoriesRev: CATEGORIES_REV };
  prefs.lastCategory = migrateCategoryId(String(prefs.lastCategory));
  if (!categories.some((c) => c.id === prefs.lastCategory)) prefs.lastCategory = categories[0]!.id;
  if (prefs.lastOngoing) prefs.lastOngoing = { ...prefs.lastOngoing, category: migrateCategoryId(prefs.lastOngoing.category) };
  if (prefs.lang !== 'zh' && prefs.lang !== 'en') delete prefs.lang;
  const active = isObject(raw.active) ? (raw.active as unknown as ActiveSession) : null;
  return {
    version: 1,
    anonId: typeof raw.anonId === 'string' && raw.anonId ? raw.anonId : base.anonId,
    createdAt: isNum(raw.createdAt) ? raw.createdAt : base.createdAt,
    sessions,
    active: active ? { ...active, category: migrateCategoryId(String(active.category)) } : null,
    todos: Array.isArray(raw.todos) ? (raw.todos as Todo[]).filter((t) => isObject(t) && typeof t.text === 'string') : [],
    categories,
    prefs,
  };
}

let memory: AppData | null = null;

export function load(): AppData {
  if (memory) return memory;
  let text: string | null = null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    // storage blocked (private mode, disabled cookies): run in memory only
  }
  if (!text) {
    memory = fresh();
    save(memory); // persists anonId on first open
    return memory;
  }
  try {
    memory = normalize(JSON.parse(text));
    save(memory); // write back migrations (read → study, new built-ins)
  } catch {
    // Corrupt JSON: keep a copy for recovery, start clean rather than crash.
    try {
      localStorage.setItem(`${KEY}.corrupt.${Date.now()}`, text);
    } catch {
      /* ignore */
    }
    memory = fresh();
    save(memory);
  }
  return memory;
}

export function save(data: AppData): void {
  memory = data;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // quota / blocked: in-memory copy still works for this tab
  }
}

/** Immutable update helper: returns the new snapshot after persisting it. */
export function update(fn: (d: AppData) => AppData): AppData {
  const next = fn(load());
  save(next);
  return next;
}
