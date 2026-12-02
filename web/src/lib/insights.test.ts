import { describe, expect, it } from 'vitest';
import { insights, type DayFacts } from './insights';

describe('wat helpt jou echt', () => {
  it('zegt niets met te weinig dagen', () => {
    const days: Record<string, DayFacts> = { a: { trained: true, goodMood: true }, b: { trained: false, goodMood: false } };
    expect(insights(days).every((i) => i.verdict === 'few')).toBe(true);
  });
  it('ziet een duidelijk verschil, en geen verschil waar het er niet is', () => {
    const days: Record<string, DayFacts> = {};
    for (let i = 0; i < 40; i++) {
      const trained = i % 2 === 0;
      days[`d${i}`] = { trained, goodMood: trained ? i % 10 !== 0 : i % 3 === 0, slept7: i % 4 < 2, goalsPct: 70 };
    }
    const r = insights(days);
    const tm = r.find((x) => x.factor === 'trained' && x.outcome === 'goodMood')!;
    expect(tm.verdict).toBe('more');
    expect(tm.text).toContain('vaker in een goede stemming');
    expect(r.find((x) => x.factor === 'slept7' && x.outcome === 'goalsPct')!.verdict).toBe('same');
  });
});
