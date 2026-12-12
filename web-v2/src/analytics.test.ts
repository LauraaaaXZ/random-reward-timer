import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPayload, createAnalytics, createAppAnalytics, sanitizeCategory, type EventInput, type Transport } from './analytics';

const ANON = '3f2b8c1e-1111-4222-8333-444455556666';
const SID = '9a8b7c6d-aaaa-4bbb-8ccc-ddddeeeeffff';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('privacy red lines', () => {
  it('custom categories are reported as `custom`; built-ins and legacy read map to fixed ids', () => {
    expect(sanitizeCategory('c_1a2b3c4d')).toBe('custom');
    expect(sanitizeCategory('写作')).toBe('custom');
    expect(sanitizeCategory('read')).toBe('study');
    expect(sanitizeCategory('rest')).toBe('rest');
  });

  it('task names and custom labels never reach the payload, even if a caller passes them', () => {
    const sent: string[] = [];
    const transport: Transport = (_url, body) => sent.push(body);
    const a = createAnalytics({ key: 'phc_test', getAnonId: () => ANON, transport });
    const sneaky = {
      sessionId: SID,
      mode: 'probe_5m',
      category: 'c_secret01',
      endStatus: 'retreat',
      retreatReason: 'too_big',
      taskName: '给前任写信',
      categoryLabel: '私人标签',
      lang: 'zh',
    } as unknown as EventInput;
    a.track('session_start', sneaky);
    a.track('milestone_5m_passed', sneaky);
    a.track('session_end_status', sneaky);
    a.track('page_open', sneaky);
    expect(sent).toHaveLength(4);
    for (const body of sent) {
      expect(body).not.toContain('给前任写信');
      expect(body).not.toContain('私人标签');
      expect(body).not.toContain('c_secret01');
      expect(body).not.toMatch(/taskName|task_name|categoryLabel|label/i);
      const p = JSON.parse(body);
      expect(p.properties.category).toBe('custom');
      expect(Object.keys(p.properties).sort()).toEqual(
        ['$process_person_profile', 'category', 'end_status', 'lang', 'mode', 'retreat_reason', 'session_id'].sort(),
      );
    }
  });

  it('non-enum values are dropped, not forwarded', () => {
    const p = buildPayload('k', ANON, 'session_end_status', {
      sessionId: 'not a uuid, maybe text',
      mode: 'hack' as never,
      endStatus: 'free text' as never,
      retreatReason: 'because…' as never,
      lang: 'de',
    });
    expect(p.properties).toEqual({ $process_person_profile: false });
  });

  it('sends anonId as distinct_id and only the 4 allowed event names', () => {
    const p = buildPayload('k', ANON, 'session_end_status', { sessionId: SID, endStatus: 'done', category: 'deep' });
    expect(p).toMatchObject({ event: 'session_end_status', distinct_id: ANON, properties: { session_id: SID, end_status: 'done', category: 'deep' } });
  });
});

describe('disabled by default', () => {
  it('no key → no transport call and no throw', () => {
    const transport = vi.fn();
    const a = createAnalytics({ key: undefined, getAnonId: () => ANON, transport });
    expect(a.enabled).toBe(false);
    expect(() => a.track('page_open')).not.toThrow();
    expect(transport).not.toHaveBeenCalled();
    createAnalytics({ key: '   ', getAnonId: () => ANON, transport }).track('page_open');
    expect(transport).not.toHaveBeenCalled();
  });

  it('app instance without VITE_POSTHOG_KEY makes zero network requests and logs nothing', () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response()));
    vi.stubGlobal('fetch', fetchSpy);
    const err = vi.spyOn(console, 'error');
    const warn = vi.spyOn(console, 'warn');
    const a = createAppAnalytics(() => ANON);
    expect(a.enabled).toBe(false);
    a.track('page_open');
    a.track('session_start', { sessionId: SID, mode: 'estimate', category: 'deep' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('Do Not Track turns it off even with a key', () => {
    const transport = vi.fn();
    createAnalytics({ key: 'phc_test', getAnonId: () => ANON, transport, doNotTrack: true }).track('page_open');
    expect(transport).not.toHaveBeenCalled();
  });

  it('a throwing transport never breaks the app', () => {
    const a = createAnalytics({ key: 'phc_test', getAnonId: () => ANON, transport: () => { throw new Error('offline'); } });
    expect(() => a.track('page_open')).not.toThrow();
  });
});
