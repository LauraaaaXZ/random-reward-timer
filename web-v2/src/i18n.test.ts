import { afterEach, describe, expect, it } from 'vitest';
import { categoryName, detectLang, dictionaries, setLang, copy } from './i18n';
import { BUILTIN_IDS } from './store/storage';

/** Every key path, recursing into nested groups; functions and strings are leaves. */
function keyPaths(o: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keyPaths(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

afterEach(() => setLang('zh'));

describe('dictionaries', () => {
  it('zh and en have exactly the same keys', () => {
    expect(keyPaths(dictionaries.en).sort()).toEqual(keyPaths(dictionaries.zh).sort());
  });
  it('every leaf has the same type in both, and no string is empty', () => {
    const get = (o: unknown, path: string) => path.split('.').reduce((a, k) => (a as Record<string, unknown>)[k], o);
    for (const p of keyPaths(dictionaries.zh)) {
      const zh = get(dictionaries.zh, p);
      const en = get(dictionaries.en, p);
      expect(typeof en, p).toBe(typeof zh);
      if (typeof en === 'string') expect(en.length, p).toBeGreaterThan(0);
    }
  });
  it('English strings contain no Chinese characters', () => {
    const han = /[一-鿿]/;
    const leaves = (o: unknown): unknown[] => (o && typeof o === 'object' ? Object.values(o).flatMap(leaves) : [o]);
    for (const v of leaves(dictionaries.en)) {
      if (typeof v === 'string') expect(han.test(v), v).toBe(false);
      if (typeof v === 'function') expect(han.test(String((v as (...a: unknown[]) => unknown)(3, '3', 3))), String(v)).toBe(false);
    }
  });
});

describe('built-in tags follow the language', () => {
  it('EN shows Deep / Study / Admin / Rest, even when the stored label is Chinese', () => {
    setLang('en');
    expect(BUILTIN_IDS.map((id) => categoryName(id, '深度'))).toEqual(['Deep', 'Study', 'Admin', 'Rest']);
    expect(copy.probeCta).toBe('Try 5 minutes');
  });
  it('中文 shows 深度 / 学习 / 杂事 / 休息', () => {
    setLang('zh');
    expect(BUILTIN_IDS.map((id) => categoryName(id))).toEqual(['深度', '学习', '杂事', '休息']);
  });
  it('custom tags stay as typed in any language', () => {
    setLang('en');
    expect(categoryName('c_12345678', '写作')).toBe('写作');
  });
});

describe('detectLang', () => {
  it.each([
    [['zh-CN'], 'zh'],
    [['zh-TW', 'en'], 'zh'],
    [['en-US', 'zh-CN'], 'en'],
    [['fr-FR', 'zh-CN'], 'zh'],
    [['ja-JP'], 'en'],
    [[], 'en'],
  ] as const)('%j → %s', (langs, out) => {
    expect(detectLang(langs)).toBe(out);
  });
});
