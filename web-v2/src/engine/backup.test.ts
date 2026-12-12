import { describe, expect, it } from 'vitest';
import { exportBackup, mergeBackup, parseBackup } from './backup';
import { BUILTIN_CATEGORIES, normalize, type SessionRecord } from '../store/storage';

const rec = (id: string, over: Partial<SessionRecord> = {}): SessionRecord => ({
  sessionId: id,
  mode: 'probe_5m',
  category: 'deep',
  categoryLabel: '深度',
  plannedMinutes: 5,
  startedAt: 1_700_000_000_000 + Number(id.replace(/\D/g, '') || 0) * 60_000,
  endedAt: 1_700_000_600_000,
  extendedMinutes: 0,
  endStatus: 'done',
  durationSeconds: 600,
  durationEdited: false,
  ...over,
});
const cats = BUILTIN_CATEGORIES.map((c) => ({ ...c }));

describe('JSON backup', () => {
  it('export → import round-trips, and re-importing adds nothing (dedupe by sessionId)', () => {
    const data = { sessions: [rec('s1'), rec('s2', { taskName: '写周报' })], categories: cats };
    const parsed = parseBackup(exportBackup(data));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.sessions).toEqual(data.sessions);
    const merged = mergeBackup(data, parsed);
    expect(merged).toMatchObject({ added: 0, duplicates: 2 });
    expect(merged.sessions).toHaveLength(2);
  });

  it('merges new records from another device, sorted by time, existing copy wins', () => {
    const here = { sessions: [rec('s1'), rec('s3')], categories: cats };
    const file = exportBackup({ sessions: [rec('s2'), rec('s3', { endStatus: 'retreat' })], categories: cats });
    const parsed = parseBackup(file);
    if (!parsed.ok) throw new Error('should parse');
    const merged = mergeBackup(here, parsed);
    expect(merged.sessions.map((s) => s.sessionId)).toEqual(['s1', 's2', 's3']);
    expect(merged.sessions[2]!.endStatus).toBe('done');
    expect(merged).toMatchObject({ added: 1, duplicates: 1 });
  });

  it('maps legacy `read` to `study` and keeps custom tags', () => {
    const legacy = JSON.stringify({
      format: 'probe-backup',
      version: 1,
      sessions: [rec('s1', { category: 'read', categoryLabel: '阅读' }), rec('s2', { category: 'c_abcd1234', categoryLabel: '写作' })],
      categories: [{ id: 'read', label: '阅读' }, { id: 'c_abcd1234', label: '写作' }],
    });
    const parsed = parseBackup(legacy);
    if (!parsed.ok) throw new Error('should parse');
    expect(parsed.sessions[0]).toMatchObject({ category: 'study', categoryLabel: '学习' });
    const merged = mergeBackup({ sessions: [], categories: cats }, parsed);
    expect(merged.categories.map((c) => c.id)).toEqual(['deep', 'study', 'admin', 'rest', 'c_abcd1234']);
  });

  it('accepts a raw probe.v1 localStorage dump', () => {
    const parsed = parseBackup(JSON.stringify({ version: 1, anonId: 'x', sessions: [rec('s1')], categories: cats }));
    expect(parsed.ok).toBe(true);
  });

  it.each([
    ['{ not json', 'invalid_json'],
    ['', 'invalid_json'],
    ['null', 'not_probe'],
    ['[1,2,3]', 'not_probe'],
    ['{"hello":"world"}', 'not_probe'],
    ['{"format":"probe-backup","version":1,"sessions":"oops"}', 'not_probe'],
    ['{"format":"probe-backup","version":1,"sessions":[{"bad":true},42,null]}', 'empty'],
  ])('bad file %j → %s, never throws', (text, error) => {
    expect(() => parseBackup(text)).not.toThrow();
    expect(parseBackup(text)).toEqual({ ok: false, error });
  });

  it('drops individual broken records but keeps the good ones', () => {
    const parsed = parseBackup(JSON.stringify({ format: 'probe-backup', version: 1, sessions: [rec('s1'), { sessionId: 'x' }, 'junk'] }));
    expect(parsed).toMatchObject({ ok: true, dropped: 2 });
  });

  it('simulated dev samples are not exported', () => {
    const parsed = parseBackup(exportBackup({ sessions: [rec('s1'), rec('s2', { simulated: true })], categories: cats }));
    expect(parsed.ok && parsed.sessions.map((s) => s.sessionId)).toEqual(['s1']);
  });
});

describe('local data migration', () => {
  it('Step 2 data: read → study everywhere, Rest added once, labels refreshed', () => {
    const old = {
      version: 1,
      anonId: 'a',
      createdAt: 1,
      sessions: [rec('s1', { category: 'read', categoryLabel: '阅读' })],
      active: null,
      todos: [],
      categories: [{ id: 'deep', label: '专注' }, { id: 'read', label: '阅读' }, { id: 'admin', label: '杂事' }],
      prefs: { lastCategory: 'read' },
    };
    const d = normalize(old);
    expect(d.categories.map((c) => c.id)).toEqual(['deep', 'study', 'admin', 'rest']);
    expect(d.categories[0]!.label).toBe('深度');
    expect(d.sessions[0]!.category).toBe('study');
    expect(d.prefs.lastCategory).toBe('study');
    // Once migrated, deleting Rest sticks.
    const again = normalize({ ...d, categories: d.categories.filter((c) => c.id !== 'rest') });
    expect(again.categories.map((c) => c.id)).toEqual(['deep', 'study', 'admin']);
  });
});
