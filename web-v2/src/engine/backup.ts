// JSON backup: export history to a local file, import + merge it back.
// Pure: strings and arrays in, results out. Never throws on bad input.
import {
  isBuiltinCategory,
  MAX_CATEGORIES,
  MAX_CATEGORY_LABEL,
  migrateCategoryId,
  normalizeSession,
  type AppData,
  type CategoryDef,
  type SessionRecord,
} from '../store/storage';

export const BACKUP_FORMAT = 'probe-backup';
export const BACKUP_VERSION = 1;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: number;
  sessions: SessionRecord[];
  categories: CategoryDef[];
}

export function exportBackup(data: Pick<AppData, 'sessions' | 'categories'>, now = Date.now()): string {
  const backup: Backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now,
    // Simulated dev samples are not real history.
    sessions: data.sessions.filter((s) => !s.simulated),
    categories: data.categories,
  };
  return JSON.stringify(backup, null, 2);
}

export function backupFileName(now = Date.now()): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, '0');
  return `probe-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.json`;
}

export type ParseError = 'invalid_json' | 'not_probe' | 'empty';
export type ParseResult = { ok: true; sessions: SessionRecord[]; categories: CategoryDef[]; dropped: number } | { ok: false; error: ParseError };

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** Accepts a Probe backup file, or a raw copy of the `probe.v1` localStorage value. */
export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'invalid_json' };
  }
  if (!isObject(raw) || !Array.isArray(raw.sessions)) return { ok: false, error: 'not_probe' };
  const isBackup = raw.format === BACKUP_FORMAT;
  const isAppData = raw.version === 1 && typeof raw.anonId === 'string';
  if (!isBackup && !isAppData) return { ok: false, error: 'not_probe' };

  const categories: CategoryDef[] = [];
  if (Array.isArray(raw.categories)) {
    for (const c of raw.categories) {
      if (!isObject(c) || typeof c.id !== 'string' || typeof c.label !== 'string' || !c.label.trim()) continue;
      const id = migrateCategoryId(c.id);
      if (!categories.some((x) => x.id === id)) categories.push({ id, label: c.label.trim().slice(0, MAX_CATEGORY_LABEL) });
    }
  }
  const labelOf = (id: string) => categories.find((c) => c.id === id)?.label ?? id;
  const sessions: SessionRecord[] = [];
  let dropped = 0;
  for (const r of raw.sessions) {
    const s = normalizeSession(r, labelOf);
    if (s) sessions.push(s);
    else dropped += 1;
  }
  if (!sessions.length) return { ok: false, error: 'empty' };
  return { ok: true, sessions, categories, dropped };
}

export interface MergeResult {
  sessions: SessionRecord[];
  categories: CategoryDef[];
  added: number;
  duplicates: number;
}

/** Union by sessionId (existing copy wins), sorted by start time. Custom tags from the file are added if there is room. */
export function mergeBackup(
  current: Pick<AppData, 'sessions' | 'categories'>,
  incoming: { sessions: SessionRecord[]; categories: CategoryDef[] },
): MergeResult {
  const ids = new Set(current.sessions.map((s) => s.sessionId));
  const fresh: SessionRecord[] = [];
  let duplicates = 0;
  for (const s of incoming.sessions) {
    if (ids.has(s.sessionId)) {
      duplicates += 1;
      continue;
    }
    ids.add(s.sessionId);
    fresh.push(s);
  }
  const categories = [...current.categories];
  for (const c of incoming.categories) {
    if (isBuiltinCategory(c.id) || categories.some((x) => x.id === c.id || x.label === c.label)) continue;
    if (categories.length >= MAX_CATEGORIES) break;
    categories.push(c);
  }
  return {
    sessions: [...current.sessions, ...fresh].sort((a, b) => a.startedAt - b.startedAt),
    categories,
    added: fresh.length,
    duplicates,
  };
}
