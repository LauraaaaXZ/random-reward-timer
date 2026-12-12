// Pure statistics. Rules:
// - Samples shorter than 60 s are misclicks and never count.
// - Central value = median; spread = P25–P75. No arithmetic mean anywhere:
//   one forgotten 3-hour timer must not move "how long do I really take".
import { REST_CATEGORY, type Category, type Mode, type RetreatReason, type SessionRecord } from '../store/storage';
import { MIN_VALID_SECONDS } from './session';

export const MIN_SAMPLES_FOR_CALIBRATION = 5;
/** A probe "continued" if it ran this long past its bell (or was extended). */
export const CONTINUE_GRACE_SECONDS = 60;
/** A slot needs this many probes before it can be called the golden slot. */
export const MIN_PROBES_FOR_GOLDEN = 2;

export type Sample = Pick<
  SessionRecord,
  'mode' | 'category' | 'categoryLabel' | 'plannedMinutes' | 'startedAt' | 'extendedMinutes' | 'endStatus' | 'durationSeconds' | 'retreatReason'
>;

export interface Spread {
  n: number;
  p25: number;
  median: number;
  p75: number;
}

/** Linear-interpolated quantile (same as Excel PERCENTILE.INC / R type 7). */
export function quantile(values: readonly number[], p: number): number {
  if (!values.length) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * Math.min(1, Math.max(0, p));
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo]!;
  const b = sorted[hi]!;
  return a + (b - a) * (pos - lo);
}

export function median(values: readonly number[]): number {
  return quantile(values, 0.5);
}

export function spread(values: readonly number[]): Spread | null {
  if (!values.length) return null;
  return { n: values.length, p25: quantile(values, 0.25), median: quantile(values, 0.5), p75: quantile(values, 0.75) };
}

export function isValidSample(s: Pick<Sample, 'durationSeconds'>): boolean {
  return Number.isFinite(s.durationSeconds) && s.durationSeconds >= MIN_VALID_SECONDS;
}

export function validSamples<T extends Pick<Sample, 'durationSeconds'>>(list: readonly T[]): T[] {
  return list.filter(isValidSample);
}

export function isRest(s: Pick<Sample, 'category'>): boolean {
  return s.category === REST_CATEGORY;
}

/** Valid, non-rest samples: the only ones that feed work calibration. */
export function workSamples<T extends Pick<Sample, 'durationSeconds' | 'category'>>(list: readonly T[]): T[] {
  return validSamples(list).filter((s) => !isRest(s));
}

/** Total minutes of logged rest. A sum, not an average: "how much did I recharge". */
export function restMinutes(list: readonly Pick<Sample, 'durationSeconds' | 'category'>[]): number {
  return validSamples(list)
    .filter(isRest)
    .reduce((a, s) => a + s.durationSeconds / 60, 0);
}

// ── time of day ─────────────────────────────────────────────────────────
export type Slot = 'morning' | 'afternoon' | 'evening';
export const SLOTS: Slot[] = ['morning', 'afternoon', 'evening'];

/** Local time: 05–12 morning, 12–18 afternoon, 18–05 evening (late night folds into evening). */
export function slotOf(ts: number): Slot {
  const h = new Date(ts).getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 18) return 'afternoon';
  return 'evening';
}

export function isProbe(s: Pick<Sample, 'mode'>): boolean {
  const probeModes: Mode[] = ['probe_5m', 'random_pick'];
  return probeModes.includes(s.mode);
}

export function continuedPastProbe(s: Pick<Sample, 'extendedMinutes' | 'durationSeconds' | 'plannedMinutes'>): boolean {
  return s.extendedMinutes > 0 || s.durationSeconds > s.plannedMinutes * 60 + CONTINUE_GRACE_SECONDS;
}

const rate = (k: number, n: number): number | null => (n > 0 ? k / n : null);

// ── per category ────────────────────────────────────────────────────────
export interface CategoryStats {
  category: Category;
  label: string;
  /** Real minutes, all modes. */
  actual: Spread;
  /** Only sessions started with a 15/30/60 estimate. */
  estimate: { planned: Spread; actual: Spread; ratio: Spread } | null;
}

export function byCategory(list: readonly Sample[]): CategoryStats[] {
  const groups = new Map<Category, Sample[]>();
  for (const s of workSamples(list)) {
    const g = groups.get(s.category);
    if (g) g.push(s);
    else groups.set(s.category, [s]);
  }
  const out: CategoryStats[] = [];
  for (const [category, items] of groups) {
    const est = items.filter((s) => s.mode === 'estimate' && s.plannedMinutes > 0);
    out.push({
      category,
      label: items[items.length - 1]!.categoryLabel,
      actual: spread(items.map((s) => s.durationSeconds / 60))!,
      estimate: est.length
        ? {
            planned: spread(est.map((s) => s.plannedMinutes))!,
            actual: spread(est.map((s) => s.durationSeconds / 60))!,
            ratio: spread(est.map((s) => s.durationSeconds / 60 / s.plannedMinutes))!,
          }
        : null,
    });
  }
  return out.sort((a, b) => b.actual.n - a.actual.n);
}

// ── per time of day ─────────────────────────────────────────────────────
export interface SlotStats {
  slot: Slot;
  /** 5-minute probes (probe_5m + random_pick) started in this slot. */
  probes: number;
  continued: number;
  continuationRate: number | null;
  /** Retreated without getting past the probe. Disjoint from `continued`, so the two never add past 100%. */
  stuck: number;
  stuckRate: number | null;
}

export function bySlot(list: readonly Sample[]): SlotStats[] {
  const probes = workSamples(list).filter(isProbe);
  return SLOTS.map((slot) => {
    const items = probes.filter((s) => slotOf(s.startedAt) === slot);
    const continued = items.filter(continuedPastProbe).length;
    const stuck = items.filter((s) => s.endStatus === 'retreat' && !continuedPastProbe(s)).length;
    return {
      slot,
      probes: items.length,
      continued,
      continuationRate: rate(continued, items.length),
      stuck,
      stuckRate: rate(stuck, items.length),
    };
  });
}

/** Slot where a probe most often turns into real work; ties go to fewer retreats, then more data. */
export function goldenSlot(slots: readonly SlotStats[], minProbes = MIN_PROBES_FOR_GOLDEN): Slot | null {
  const eligible = slots.filter((s) => s.probes >= minProbes && s.continuationRate !== null && s.continued > 0);
  if (!eligible.length) return null;
  const best = [...eligible].sort(
    (a, b) => b.continuationRate! - a.continuationRate! || a.stuckRate! - b.stuckRate! || b.probes - a.probes,
  )[0]!;
  return best.slot;
}

// ── retreat reasons ─────────────────────────────────────────────────────
export const RETREAT_REASONS: RetreatReason[] = ['too_big', 'missing_info', 'no_energy'];

export interface RetreatBreakdown {
  total: number;
  unspecified: number;
  /** Share is of tagged retreats only, highest first. */
  reasons: { reason: RetreatReason; count: number; share: number }[];
}

export function retreatBreakdown(list: readonly Sample[]): RetreatBreakdown {
  const retreats = workSamples(list).filter((s) => s.endStatus === 'retreat');
  const tagged = retreats.filter((s) => s.retreatReason && RETREAT_REASONS.includes(s.retreatReason));
  const reasons = RETREAT_REASONS.map((reason) => {
    const count = tagged.filter((s) => s.retreatReason === reason).length;
    return { reason, count, share: tagged.length ? count / tagged.length : 0 };
  })
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);
  return { total: retreats.length, unspecified: retreats.length - tagged.length, reasons };
}

// ── whole report ────────────────────────────────────────────────────────
export interface Report {
  /** Valid work samples (rest excluded). */
  validCount: number;
  ready: boolean;
  missing: number;
  categories: CategoryStats[];
  slots: SlotStats[];
  golden: Slot | null;
  retreats: RetreatBreakdown;
  restMinutes: number;
}

export function buildReport(list: readonly Sample[]): Report {
  const valid = workSamples(list);
  const slots = bySlot(valid);
  return {
    validCount: valid.length,
    ready: valid.length >= MIN_SAMPLES_FOR_CALIBRATION,
    missing: Math.max(0, MIN_SAMPLES_FOR_CALIBRATION - valid.length),
    categories: byCategory(valid),
    slots,
    golden: goldenSlot(slots),
    retreats: retreatBreakdown(valid),
    restMinutes: restMinutes(list),
  };
}

// ── day helpers (receipt) ───────────────────────────────────────────────
export function isSameLocalDay(a: number, b: number): boolean {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

export function todaysSamples<T extends Pick<Sample, 'startedAt' | 'durationSeconds'>>(list: readonly T[], now: number): T[] {
  return validSamples(list)
    .filter((s) => isSameLocalDay(s.startedAt, now))
    .sort((a, b) => a.startedAt - b.startedAt);
}
