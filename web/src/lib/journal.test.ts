import { describe, expect, it } from 'vitest';
import { byMonth, dailyGoalsFor, isSample, onThisDay, realEntries, searchEntries, snippet, withEntry, writingStreak, type JournalEntry } from './journal';

const e = (date: string, content = 'x', p: Partial<JournalEntry> = {}): JournalEntry => ({ id: date, date, title: 't', content, mood: '😊', wordCount: 1, ...p });

describe('dagboek', () => {
  it('verbergt de Engelse voorbeeldstukjes van de oude app', () => {
    const sample = e('2026-09-02', 'x', { id: '1', title: 'A quieter Tuesday' });
    expect(isSample(sample)).toBe(true);
    expect(realEntries({ entries: [sample, e('2026-11-29')] }).map((x) => x.date)).toEqual(['2026-11-29']);
  });
  it('slaat één stuk per dag op en houdt de rest van de data', () => {
    const d = withEntry({ northStar: 'Huis', entries: [e('2026-11-28')] }, { date: '2026-11-29', title: '', content: 'een twee drie', mood: '😌' });
    expect(d.northStar).toBe('Huis');
    expect(d.entries).toHaveLength(2);
    expect(d.entries![0]).toMatchObject({ id: '2026-11-29', wordCount: 3, mood: '😌' });
    expect(d.entries![0].title).toContain('29');
    const again = withEntry(d, { date: '2026-11-29', title: 'Nieuw', content: 'vier', mood: '😊' });
    expect(again.entries).toHaveLength(2);
    expect(again.entries![0].title).toBe('Nieuw');
  });
  it('telt de schrijfreeks tot gisteren als vandaag nog leeg is', () => {
    const list = [e('2026-11-28'), e('2026-11-27'), e('2026-11-25')];
    expect(writingStreak(list, '2026-11-29')).toBe(2);
    expect(writingStreak([e('2026-11-29'), ...list], '2026-11-29')).toBe(3);
  });
  it('begint elke dag met een lege doelenlijst', () => {
    const data = { dailyGoalsDate: '2026-11-28', dailyGoals: [{ id: 'a', text: 'x', done: true }] };
    expect(dailyGoalsFor(data, '2026-11-28')).toHaveLength(1);
    expect(dailyGoalsFor(data, '2026-11-29')).toHaveLength(0);
  });
});

describe('terugkijken', () => {
  const e = (date: string, title: string, content: string) => ({ id: date, date, title, content, mood: '😊' as const, wordCount: content.split(' ').length });
  const list = [
    e('2026-12-01', 'Werk', 'Lange dag bij AH, daarna een klant in Baarn.'),
    e('2026-11-24', 'Rust', 'Rustige dag. Café gedronken.'),
    e('2026-11-01', 'Begin', 'Eerste klant voor het bedrijf!'),
    e('2025-12-01', 'Vorig jaar', 'Toen begon het idee.'),
  ];
  it('groepeert per maand, nieuwste eerst', () => {
    const g = byMonth(list);
    expect(g.map((x) => x.key)).toEqual(['2026-12', '2026-11', '2025-12']);
    expect(g[1].entries.map((x) => x.date)).toEqual(['2026-11-24', '2026-11-01']);
    expect(g[0].label).toBe('december 2026');
  });
  it('zoekt zonder op hoofdletters of accenten te letten', () => {
    expect(searchEntries(list, 'klant').map((x) => x.date)).toEqual(['2026-12-01', '2026-11-01']);
    expect(searchEntries(list, 'cafe').map((x) => x.date)).toEqual(['2026-11-24']);
    expect(searchEntries(list, 'klant baarn').map((x) => x.date)).toEqual(['2026-12-01']);
    expect(searchEntries(list, '  ')).toEqual([]);
    const s = snippet('Lange dag bij AH, daarna een klant in Baarn.', 'KLANT');
    expect(s.hit).toBe('klant');
  });
  it('op deze dag: week, maand en jaar terug', () => {
    expect(onThisDay(list, '2026-12-01').map((x) => x.label)).toEqual(['Een week geleden', 'Een maand geleden', 'Een jaar geleden']);
    expect(onThisDay(list, '2026-12-02')).toEqual([]);
  });
});
