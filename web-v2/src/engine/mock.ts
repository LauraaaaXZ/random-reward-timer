// Dev-only sample generator for previewing the calibration page.
import type { CategoryDef, EndStatus, Mode, RetreatReason, SessionRecord } from '../store/storage';

/** Small seeded PRNG (mulberry32) so tests can pin the output. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HOURS = [8, 9, 10, 11, 14, 15, 16, 20, 21, 22];
const REASONS: RetreatReason[] = ['too_big', 'missing_info', 'no_energy'];

export function mockSessions(
  count: number,
  now: number,
  categories: readonly CategoryDef[],
  makeId: () => string,
  rand: () => number = Math.random,
): SessionRecord[] {
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
  const cats = categories.filter((c) => c.id !== 'rest').slice(0, 3);
  if (!cats.length) cats.push({ id: 'deep', label: '深度' });
  const out: SessionRecord[] = [];
  for (let i = 0; i < count; i += 1) {
    const day = new Date(now);
    day.setDate(day.getDate() - Math.floor(rand() * 7));
    day.setHours(pick(HOURS), Math.floor(rand() * 60), 0, 0);
    let startedAt = day.getTime();
    if (startedAt > now - 3_600_000) startedAt -= 86_400_000; // keep it in the past
    const mode: Mode = rand() < 0.55 ? 'probe_5m' : rand() < 0.5 ? 'random_pick' : 'estimate';
    const plannedMinutes = mode === 'estimate' ? pick([15, 30, 60]) : 5;
    const r = rand();
    const endStatus: EndStatus = r < 0.45 ? 'done' : r < 0.7 ? 'ongoing' : r < 0.9 ? 'retreat' : 'skipped';
    let minutes: number;
    if (endStatus === 'retreat') minutes = 2 + rand() * 5;
    else if (mode === 'estimate') minutes = plannedMinutes * (0.8 + rand() * 0.9);
    else minutes = rand() < 0.65 ? 8 + rand() * 40 : 3 + rand() * 3;
    const extendedMinutes = mode !== 'estimate' && minutes > 15 && rand() < 0.5 ? 10 : 0;
    const durationSeconds = Math.round(minutes * 60);
    // Every 5th sample is rest (when that tag exists), so the recharge line shows up too.
    const rest = categories.find((c) => c.id === 'rest');
    const cat = rest && i % 5 === 4 ? rest : pick(cats);
    out.push({
      sessionId: makeId(),
      mode,
      category: cat.id,
      categoryLabel: cat.label,
      plannedMinutes,
      startedAt,
      endedAt: startedAt + durationSeconds * 1000,
      extendedMinutes,
      endStatus,
      retreatReason: endStatus === 'retreat' && rand() < 0.8 ? pick(REASONS) : undefined,
      durationSeconds,
      durationEdited: false,
      simulated: true,
    });
  }
  return out.sort((a, b) => a.startedAt - b.startedAt);
}
