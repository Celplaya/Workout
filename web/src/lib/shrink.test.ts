import { describe, expect, it } from 'vitest';
import { shrinkCandidate, smaller, withMini, withSnooze } from './shrink';

const items = [
  { id: 'med', text: '10 min mediteren', type: 'dagelijks' },
  { id: 'de', text: 'Duits oefenen', type: 'dagelijks' },
  { id: 'sab', text: 'Sabah namaz', type: 'dagelijks' },
];
const miss = (item_id: string, ...dates: string[]) => dates.map((date) => ({ item_id, date, text: '' }));

describe('kleiner maken', () => {
  it('maakt getallen kleiner, anders een mini van 2 minuten', () => {
    expect(smaller('10 min mediteren')).toBe('3 min mediteren');
    expect(smaller('20 pagina’s lezen')).toBe('7 pagina’s lezen');
    expect(smaller('2 km lopen')).toBe('1 km lopen');
    expect(smaller('Duits oefenen')).toBe('Duits oefenen — 2 minuten');
  });
  it('vraagt pas bij 3× gemist in 7 dagen, en niet voor gebeden', () => {
    const today = '2026-12-10';
    expect(shrinkCandidate(miss('med', '2026-12-08', '2026-12-09'), items, {}, today)).toBeNull();
    expect(shrinkCandidate(miss('med', '2026-12-01', '2026-12-08', '2026-12-09'), items, {}, today)).toBeNull(); // 1 dec te oud
    expect(shrinkCandidate(miss('sab', '2026-12-05', '2026-12-08', '2026-12-09'), items, {}, today)).toBeNull();
    const c = shrinkCandidate(miss('med', '2026-12-05', '2026-12-08', '2026-12-09'), items, {}, today);
    expect(c).toMatchObject({ id: 'med', misses: 3, suggestion: '3 min mediteren' });
  });
  it('wacht na een keuze een week, en telt missers van vóór de mini niet', () => {
    const today = '2026-12-10';
    const m = miss('med', '2026-12-05', '2026-12-08', '2026-12-09');
    const snoozed = withSnooze({}, 'med', today);
    expect(shrinkCandidate(m, items, snoozed, today)).toBeNull();
    expect(shrinkCandidate(m, items, snoozed, '2026-12-17')).toBeNull(); // missers zijn dan oud
    const withM = withMini({}, 'med', '3 min mediteren', today, 'groot');
    expect(withM.mini).toEqual({ med: { text: '3 min mediteren', since: today, reason: 'groot' } });
    const later = miss('med', '2026-12-12', '2026-12-13', '2026-12-16');
    // na de snooze en met 3 nieuwe missers: nog kleiner
    expect(shrinkCandidate([...m, ...later], items, withM, '2026-12-17')?.suggestion).toBe('1 min mediteren');
  });
});
