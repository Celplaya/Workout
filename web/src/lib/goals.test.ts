import { describe, expect, it } from 'vitest';
import { countedLocally, effectiveStreak, isDoneToday, isTrophyUnlocked, levelFromXp, stageFromLevel, toggledLocally, trackFor, xpForLevel } from './goals';
import type { Item } from './types';

const now = new Date(2026, 11, 2, 10); // 2 dec 2026
let n = 0;
const item = (p: Partial<Item>): Item => ({
  id: `i${++n}`, owner: 'u', category: 'c', text: 't', type: 'dagelijks', difficulty: 'makkelijk', xp_value: 5,
  completed: false, completed_at: '', total_xp_earned: 0, last_completed_date: '', repeatable: false, completion_count: 0,
  streak_count: 0, linked_trophy: '', step_order: 0, track_label: '', ...p,
});

describe('vandaag en reeks', () => {
  it('telt een dagelijks doel alleen als vandaag gedaan', () => {
    expect(isDoneToday(item({ completed: true, last_completed_date: '2026-12-02' }), now)).toBe(true);
    expect(isDoneToday(item({ completed: true, last_completed_date: '2026-12-01' }), now)).toBe(false);
    expect(isDoneToday(item({ type: 'einddoel', completed: true }), now)).toBe(true);
    expect(isDoneToday(item({ type: 'einddoel', repeatable: true }), now)).toBe(true);
  });
  it('toont een reeks zolang gisteren of vandaag gedaan', () => {
    expect(effectiveStreak(item({ streak_count: 4, last_completed_date: '2026-12-01' }), now)).toBe(4);
    expect(effectiveStreak(item({ streak_count: 4, last_completed_date: '2026-11-30' }), now)).toBe(0);
  });
});

describe('level', () => {
  it('volgt dezelfde curve als de oude app', () => {
    expect(xpForLevel(1)).toBe(100);
    expect(levelFromXp(0)).toEqual({ level: 0, xpIntoLevel: 0, xpForNext: 100 });
    expect(levelFromXp(1435).level).toBe(5);
    expect(stageFromLevel(5)).toBe(1);
    expect(stageFromLevel(99)).toBe(4);
  });
});

describe('lokaal afvinken (de server rekent het later echt uit)', () => {
  it('geeft XP en verlengt de reeks na gisteren', () => {
    const a = toggledLocally(item({ last_completed_date: '2026-12-01', streak_count: 3, total_xp_earned: 20 }), true, now);
    expect(a).toMatchObject({ completed: true, last_completed_date: '2026-12-02', streak_count: 4, total_xp_earned: 25 });
    const b = toggledLocally(a, false, now);
    expect(b).toMatchObject({ completed: false, streak_count: 3, total_xp_earned: 20 });
  });
  it('telt herhaalbare doelen op en af', () => {
    const r = countedLocally(item({ type: 'einddoel', repeatable: true, xp_value: 200 }), 1);
    expect(r).toMatchObject({ completion_count: 1, completed: true, total_xp_earned: 200 });
    expect(countedLocally(r, -1)).toMatchObject({ completion_count: 0, completed: false, total_xp_earned: 0 });
  });
});

describe('tracks', () => {
  it('groepeert treden onder hun trofee, op volgorde', () => {
    const t = item({ id: 'T', type: 'trofee', xp_value: 1200 });
    const s1 = item({ type: 'einddoel', linked_trophy: 'T', step_order: 2, completed: true });
    const s0 = item({ type: 'einddoel', linked_trophy: 'T', step_order: 1, completed: true });
    const loose = item({ type: 'einddoel' });
    const tr = trackFor([t, s1, s0, loose]);
    expect(tr.backbones[0].steps.map((s) => s.step_order)).toEqual([1, 2]);
    expect(tr.backbones[0].unlocked).toBe(true);
    expect(tr.loose).toEqual([loose]);
    expect(tr).toMatchObject({ done: 3, total: 3, unit: 'treden', trophiesUnlocked: 1 });
    expect(isTrophyUnlocked(t, [t, s1, s0])).toBe(true);
  });
});
