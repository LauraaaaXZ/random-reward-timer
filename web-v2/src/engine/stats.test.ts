import { describe, expect, it } from 'vitest';
import {
  buildReport,
  byCategory,
  bySlot,
  continuedPastProbe,
  goldenSlot,
  median,
  quantile,
  retreatBreakdown,
  slotOf,
  spread,
  todaysSamples,
  validSamples,
  type Sample,
} from './stats';
import { mockSessions, seeded } from './mock';
import { BUILTIN_CATEGORIES } from '../store/storage';

/** Local-time timestamp on a fixed day, so slots don't depend on the machine's timezone. */
const at = (hour: number, day = 12) => new Date(2026, 11, day, hour, 0, 0).getTime();

function s(over: Partial<Sample> = {}): Sample {
  return {
    mode: 'probe_5m',
    category: 'deep',
    categoryLabel: '专注',
    plannedMinutes: 5,
    startedAt: at(9),
    extendedMinutes: 0,
    endStatus: 'done',
    durationSeconds: 600,
    ...over,
  };
}

describe('misclick filter', () => {
  it('drops samples under 60 s and keeps exactly 60 s', () => {
    const list = [s({ durationSeconds: 59 }), s({ durationSeconds: 60 }), s({ durationSeconds: 0 }), s({ durationSeconds: 1800 })];
    expect(validSamples(list).map((x) => x.durationSeconds)).toEqual([60, 1800]);
  });
  it('rejects non-finite durations', () => {
    expect(validSamples([s({ durationSeconds: Number.NaN })])).toEqual([]);
  });
  it('misclicks never reach the report', () => {
    const r = buildReport([s({ durationSeconds: 10 }), s({ durationSeconds: 20 })]);
    expect(r.validCount).toBe(0);
    expect(r.categories).toEqual([]);
  });
});

describe('median and P25–P75', () => {
  it('median of odd and even lists', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
  it('quantiles interpolate linearly (PERCENTILE.INC)', () => {
    const v = [10, 20, 30, 40, 50];
    expect(quantile(v, 0.25)).toBe(20);
    expect(quantile(v, 0.75)).toBe(40);
    expect(quantile([1, 2, 3, 4], 0.25)).toBeCloseTo(1.75);
  });
  it('one huge outlier barely moves the median, unlike a mean', () => {
    const v = [10, 11, 12, 13, 180];
    expect(median(v)).toBe(12);
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    expect(mean).toBeGreaterThan(40);
    expect(spread(v)).toEqual({ n: 5, p25: 11, median: 12, p75: 13 });
  });
  it('empty input is safe', () => {
    expect(spread([])).toBeNull();
    expect(Number.isNaN(quantile([], 0.5))).toBe(true);
  });
  it('a single value is its own range', () => {
    expect(spread([7])).toEqual({ n: 1, p25: 7, median: 7, p75: 7 });
  });
});

describe('per-category buckets', () => {
  const list = [
    s({ category: 'deep', durationSeconds: 10 * 60 }),
    s({ category: 'deep', durationSeconds: 20 * 60 }),
    s({ category: 'deep', durationSeconds: 30 * 60 }),
    s({ category: 'read', categoryLabel: '阅读', durationSeconds: 40 * 60 }),
    s({ category: 'read', categoryLabel: '阅读', durationSeconds: 30 }), // misclick, ignored
    s({ category: 'deep', mode: 'estimate', plannedMinutes: 30, durationSeconds: 45 * 60 }),
    s({ category: 'deep', mode: 'estimate', plannedMinutes: 30, durationSeconds: 30 * 60 }),
  ];
  const cats = byCategory(list);

  it('buckets by category, biggest first, misclicks excluded', () => {
    expect(cats.map((c) => [c.category, c.actual.n])).toEqual([
      ['deep', 5],
      ['read', 1],
    ]);
  });
  it('real minutes use median + IQR', () => {
    expect(cats[0]!.actual).toEqual({ n: 5, p25: 20, median: 30, p75: 30 });
  });
  it('estimate vs real only uses estimate-mode sessions', () => {
    const e = cats[0]!.estimate!;
    expect(e.planned.median).toBe(30);
    expect(e.actual.median).toBe(37.5);
    expect(e.ratio.median).toBe(1.25);
    expect(cats[1]!.estimate).toBeNull();
  });
});

describe('time-of-day probe stats', () => {
  it('slots: 05–12 morning, 12–18 afternoon, else evening', () => {
    expect(slotOf(at(5))).toBe('morning');
    expect(slotOf(at(11))).toBe('morning');
    expect(slotOf(at(12))).toBe('afternoon');
    expect(slotOf(at(17))).toBe('afternoon');
    expect(slotOf(at(18))).toBe('evening');
    expect(slotOf(at(2))).toBe('evening');
  });

  it('continuation = extended, or ran > 60 s past the bell', () => {
    expect(continuedPastProbe(s({ durationSeconds: 5 * 60 + 30 }))).toBe(false);
    expect(continuedPastProbe(s({ durationSeconds: 5 * 60 + 61 }))).toBe(true);
    expect(continuedPastProbe(s({ durationSeconds: 200, extendedMinutes: 10 }))).toBe(true);
  });

  const list = [
    // morning: 3 probes, 2 continued, 1 retreat
    s({ startedAt: at(9), durationSeconds: 25 * 60 }),
    s({ startedAt: at(10), durationSeconds: 12 * 60, mode: 'random_pick' }),
    s({ startedAt: at(11), durationSeconds: 3 * 60, endStatus: 'retreat' }),
    // afternoon: 2 probes, 0 continued, 2 retreats
    s({ startedAt: at(14), durationSeconds: 4 * 60, endStatus: 'retreat' }),
    s({ startedAt: at(15), durationSeconds: 5 * 60, endStatus: 'retreat' }),
    // evening: an estimate (not a probe) and a misclick probe
    s({ startedAt: at(20), mode: 'estimate', plannedMinutes: 30, durationSeconds: 30 * 60 }),
    s({ startedAt: at(21), durationSeconds: 20 }),
  ];
  const slots = bySlot(list);

  it('counts only valid probes per slot', () => {
    expect(slots.map((x) => [x.slot, x.probes, x.continued, x.stuck])).toEqual([
      ['morning', 3, 2, 1],
      ['afternoon', 2, 0, 2],
      ['evening', 0, 0, 0],
    ]);
  });
  it('rates are fractions, null when there is no data', () => {
    expect(slots[0]!.continuationRate).toBeCloseTo(2 / 3);
    expect(slots[1]!.stuckRate).toBe(1);
    expect(slots[2]!.continuationRate).toBeNull();
    expect(slots[2]!.stuckRate).toBeNull();
  });
  it('golden slot needs enough probes and at least one continuation', () => {
    expect(goldenSlot(slots)).toBe('morning');
    expect(goldenSlot(slots, 4)).toBeNull();
    expect(goldenSlot(bySlot([s({ startedAt: at(9), durationSeconds: 120, endStatus: 'retreat' })]), 1)).toBeNull();
  });
});

describe('rest is isolated from work calibration', () => {
  const work = [
    s({ startedAt: at(9), durationSeconds: 20 * 60 }),
    s({ startedAt: at(10), durationSeconds: 3 * 60, endStatus: 'retreat', retreatReason: 'too_big' }),
    s({ mode: 'estimate', plannedMinutes: 30, durationSeconds: 45 * 60 }),
  ];
  const rest = [
    s({ category: 'rest', categoryLabel: '休息', startedAt: at(9), durationSeconds: 2 * 60, endStatus: 'retreat', retreatReason: 'no_energy' }),
    s({ category: 'rest', categoryLabel: '休息', startedAt: at(10), durationSeconds: 30 * 60 }),
    s({ category: 'rest', categoryLabel: '休息', mode: 'estimate', plannedMinutes: 15, durationSeconds: 60 * 60 }),
    s({ category: 'rest', categoryLabel: '休息', durationSeconds: 30 }), // misclick, not counted anywhere
  ];
  const a = buildReport(work);
  const b = buildReport([...work, ...rest]);

  it('estimate ratio, continuation, stuck and reasons are identical with or without rest', () => {
    expect(b.categories).toEqual(a.categories);
    expect(b.slots).toEqual(a.slots);
    expect(b.golden).toEqual(a.golden);
    expect(b.retreats).toEqual(a.retreats);
    expect(b.categories.some((c) => c.category === 'rest')).toBe(false);
  });
  it('rest does not count toward the 5-sample gate', () => {
    expect(b.validCount).toBe(3);
    expect(buildReport(rest.concat(rest)).ready).toBe(false);
  });
  it('rest shows up only as total recharge minutes (sum of valid rest)', () => {
    expect(a.restMinutes).toBe(0);
    expect(b.restMinutes).toBe(92);
  });
});

describe('continuation and stuck never overlap', () => {
  it('a probe that kept going and then retreated counts as continued only', () => {
    const slots = bySlot([
      s({ startedAt: at(9), durationSeconds: 20 * 60, endStatus: 'retreat' }),
      s({ startedAt: at(9), durationSeconds: 2 * 60, endStatus: 'retreat' }),
    ]);
    expect(slots[0]).toMatchObject({ probes: 2, continued: 1, stuck: 1, continuationRate: 0.5, stuckRate: 0.5 });
    for (const x of slots) expect((x.continuationRate ?? 0) + (x.stuckRate ?? 0)).toBeLessThanOrEqual(1);
  });
});

describe('retreat reasons', () => {
  it('shares are of tagged retreats, sorted, untagged counted apart', () => {
    const r = retreatBreakdown([
      s({ endStatus: 'retreat', retreatReason: 'too_big' }),
      s({ endStatus: 'retreat', retreatReason: 'too_big' }),
      s({ endStatus: 'retreat', retreatReason: 'no_energy' }),
      s({ endStatus: 'retreat' }),
      s({ endStatus: 'done', retreatReason: 'missing_info' }), // not a retreat: ignored
      s({ endStatus: 'retreat', retreatReason: 'missing_info', durationSeconds: 30 }), // misclick
    ]);
    expect(r.total).toBe(4);
    expect(r.unspecified).toBe(1);
    expect(r.reasons).toEqual([
      { reason: 'too_big', count: 2, share: 2 / 3 },
      { reason: 'no_energy', count: 1, share: 1 / 3 },
    ]);
  });
});

describe('report gate and receipt', () => {
  it('lights up at 5 valid samples, not before', () => {
    const four = Array.from({ length: 4 }, () => s());
    expect(buildReport(four)).toMatchObject({ ready: false, missing: 1 });
    expect(buildReport([...four, s({ durationSeconds: 59 })]).ready).toBe(false);
    expect(buildReport([...four, s()])).toMatchObject({ ready: true, missing: 0 });
  });
  it('today only, in time order, misclicks hidden', () => {
    const now = at(23);
    const list = [s({ startedAt: at(15) }), s({ startedAt: at(9) }), s({ startedAt: at(10, 11) }), s({ startedAt: at(8), durationSeconds: 5 })];
    expect(todaysSamples(list, now).map((x) => new Date(x.startedAt).getHours())).toEqual([9, 15]);
  });
});

describe('mock samples (dev button)', () => {
  it('makes 10 valid, flagged, past samples that light up the page', () => {
    let i = 0;
    const now = at(12);
    const list = mockSessions(10, now, BUILTIN_CATEGORIES, () => `m${i++}`, seeded(42));
    expect(list).toHaveLength(10);
    expect(list.every((x) => x.simulated && x.durationSeconds >= 60 && x.startedAt < now)).toBe(true);
    expect(buildReport(list).ready).toBe(true);
  });
});
