import { describe, expect, it } from 'vitest';
import { dailyGoalsFor, isSample, realEntries, withEntry, writingStreak, type JournalEntry } from './journal';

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
