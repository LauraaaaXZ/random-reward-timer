import { describe, expect, it } from 'vitest';
import { parseLaunchParams, stripLaunchParams } from './launch';

describe('URL launch parameters', () => {
  it('parses a full request; 5 is a probe, 15/30/60 are estimates', () => {
    expect(parseLaunchParams('?start=5&cat=deep&task=%E6%94%B9%E7%AE%80%E5%8E%86')).toEqual({
      mode: 'probe_5m',
      plannedMinutes: 5,
      category: 'deep',
      taskName: '改简历',
    });
    expect(parseLaunchParams('?start=30&cat=STUDY')).toMatchObject({ mode: 'estimate', plannedMinutes: 30, category: 'study' });
    expect(parseLaunchParams('?start=60&cat=rest')).toMatchObject({ plannedMinutes: 60, category: 'rest' });
  });

  it('no start → null; other params alone never start a timer', () => {
    expect(parseLaunchParams('')).toBeNull();
    expect(parseLaunchParams('?cat=deep&task=x')).toBeNull();
  });

  it.each([
    ['?start', 5],
    ['?start=', 5],
    ['?start=7', 5],
    ['?start=-15', 5],
    ['?start=abc', 5],
    ['?start=15.5', 5],
    ['?start=15', 15],
  ])('bad or missing minutes fall back to 5: %s', (q, minutes) => {
    expect(parseLaunchParams(q)!.plannedMinutes).toBe(minutes);
  });

  it('bad category falls back to the default tag; legacy read → study', () => {
    expect(parseLaunchParams('?start=5&cat=hack')!.category).toBeUndefined();
    expect(parseLaunchParams('?start=5&cat=c_12345678')!.category).toBeUndefined();
    expect(parseLaunchParams('?start=5')!.category).toBeUndefined();
    expect(parseLaunchParams('?start=5&cat=read')!.category).toBe('study');
  });

  it('task is trimmed, cleaned and cut to 40 characters', () => {
    expect(parseLaunchParams('?start=5&task=%20%20')!.taskName).toBeUndefined();
    expect(parseLaunchParams('?start=5&task=a%0Ab%09%20c')!.taskName).toBe('a b c');
    const long = '字'.repeat(80);
    expect(parseLaunchParams(`?start=5&task=${encodeURIComponent(long)}`)!.taskName).toBe('字'.repeat(40));
    const emoji = '🙂'.repeat(50);
    expect(Array.from(parseLaunchParams(`?start=5&task=${encodeURIComponent(emoji)}`)!.taskName!)).toHaveLength(40);
  });

  it('stripping removes only launch params', () => {
    expect(stripLaunchParams('https://x.app/?start=5&cat=deep&task=a&utm=1#h')).toBe('/?utm=1#h');
    expect(stripLaunchParams('https://x.app/?start=5')).toBe('/');
  });
});
