// URL launch hook, e.g. from a Shortcut or an assistant:
//   /?start=5&cat=deep&task=改简历
// Pure: a query string in, a start request (or null) out.
import { BUILTIN_IDS, migrateCategoryId, type BuiltinCategory, type Mode } from '../store/storage';
import { ESTIMATE_OPTIONS, PROBE_MINUTES } from './session';
import { MAX_TODO_LENGTH } from './text';

export const LAUNCH_MINUTES = [PROBE_MINUTES, ...ESTIMATE_OPTIONS] as const; // 5 / 15 / 30 / 60

export interface LaunchRequest {
  mode: Mode;
  plannedMinutes: number;
  /** Undefined = use the user's current default tag. */
  category?: BuiltinCategory;
  taskName?: string;
}

/** Returns null when there is no `start` parameter at all. Bad values fall back instead of failing. */
export function parseLaunchParams(search: string): LaunchRequest | null {
  const params = new URLSearchParams(search);
  if (!params.has('start')) return null;

  const n = Number(params.get('start'));
  const plannedMinutes = (LAUNCH_MINUTES as readonly number[]).includes(n) ? n : PROBE_MINUTES;

  const rawCat = migrateCategoryId((params.get('cat') ?? '').trim().toLowerCase());
  const category = (BUILTIN_IDS as string[]).includes(rawCat) ? (rawCat as BuiltinCategory) : undefined;

  // Strip control characters, collapse whitespace, cut by characters (not UTF-16 units).
  const cleaned = (params.get('task') ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  const taskName = cleaned ? Array.from(cleaned).slice(0, MAX_TODO_LENGTH).join('') : undefined;

  return { mode: plannedMinutes === PROBE_MINUTES ? 'probe_5m' : 'estimate', plannedMinutes, category, taskName };
}

/** The same URL without the launch parameters (other parameters and the hash are kept). */
export function stripLaunchParams(href: string): string {
  const url = new URL(href);
  for (const k of ['start', 'cat', 'task']) url.searchParams.delete(k);
  return url.pathname + url.search + url.hash;
}
