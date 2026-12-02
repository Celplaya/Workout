import { describe, expect, it } from 'vitest';
import { juzOf, pace, withLog } from './quran-pace';

describe('Koran-voortgang', () => {
  it('vindt de juiste cüz', () => {
    expect(juzOf(1, 1)).toBe(1);
    expect(juzOf(2, 141)).toBe(1);
    expect(juzOf(2, 142)).toBe(2);
    expect(juzOf(18, 74)).toBe(15);
    expect(juzOf(18, 75)).toBe(16);
    expect(juzOf(114, 6)).toBe(30);
  });
  it('rekent tempo en einddatum, pas na 3 dagen', () => {
    expect(pace({ '2026-12-01': 10 }, '2026-12-02', 20, 6236)).toBeNull();
    const p = pace({ '2026-11-22': 100, '2026-11-30': 180 }, '2026-12-02', 200, 6236);
    expect(p?.perDay).toBe(10);
    expect(p?.finish).toBe('2028-07-28'); // 6036 verzen / 10 per dag = 604 dagen
    expect(pace({ '2026-11-22': 300 }, '2026-12-02', 200, 6236)).toBeNull(); // terug gesprongen
  });
  it('houdt het logboek kort', () => {
    const log: Record<string, number> = {};
    for (let i = 0; i < 130; i++) log[`2026-${String(Math.floor(i / 28) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`] = i;
    expect(Object.keys(withLog(log, '2026-12-02', 999)).length).toBe(120);
  });
});
