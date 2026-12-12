import { describe, expect, it } from 'vitest';
import { classifyEnd, editedDurationSeconds, elapsedSeconds, formatClock, isLongAbsence } from './session';

describe('session rules', () => {
  it('elapsed comes from startedAt, never negative', () => {
    expect(elapsedSeconds(1_000, 61_999)).toBe(60);
    expect(elapsedSeconds(5_000, 1_000)).toBe(0);
  });
  it('misclick < 60 s, anomaly > 3 h or away > 2 h', () => {
    expect(classifyEnd(59)).toBe('misclick');
    expect(classifyEnd(60)).toBe('normal');
    expect(classifyEnd(3 * 3600 + 1)).toBe('anomaly');
    expect(classifyEnd(600, 2 * 3600_000 + 1)).toBe('anomaly');
    expect(isLongAbsence(0, 2 * 3600_000 + 1)).toBe(true);
  });
  it('edited minutes are clamped to what the clock ran', () => {
    expect(editedDurationSeconds(0, 9999)).toBeNull();
    expect(editedDurationSeconds(30, 4 * 3600)).toBe(1800);
    expect(editedDurationSeconds(500, 3600)).toBe(3600);
  });
  it('clock format', () => {
    expect(formatClock(65)).toBe('01:05');
    expect(formatClock(3725)).toBe('1:02:05');
  });
});
