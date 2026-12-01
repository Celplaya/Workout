import { describe, expect, it } from 'vitest';
import { excusedByWork, excusedPrayers, prayerKeyForText, prayerWindows, type Shift } from './prayer-windows';

const shifts: Shift[] = [
  { weekday: 1, start: '14:00', end: '18:00' },
  { weekday: 2, start: '11:30', end: '16:30' },
  { weekday: 7, start: '15:30', end: '22:00' },
];

describe('gebedsvensters en werk', () => {
  it('rekent Nederlandse tijd, ook op een UTC-server', () => {
    const w = prayerWindows('2026-12-01');
    expect(w.dhuhr[0]).toBeGreaterThan(12 * 60);
    expect(w.dhuhr[0]).toBeLessThan(13 * 60);
    expect(w.isha[1]).toBeGreaterThan(24 * 60); // Yatsı loopt door tot Sabah
  });
  it('herkent de gebedsdoelen', () => {
    expect(prayerKeyForText('Öğle namaz')).toBe('dhuhr');
    expect(prayerKeyForText('Ikindi')).toBe('asr');
    expect(prayerKeyForText('Duits oefenen')).toBeNull();
  });
  it('excuseert alleen wat je echt niet kon halen', () => {
    // dinsdag 1 dec, dienst 11:30–16:30: Öğle zit erin, İkindi laat maar ±7 min over
    expect([...excusedPrayers('2026-12-01', shifts)].sort()).toEqual(['asr', 'dhuhr']);
    // zonder marge telt alleen een volledig bedekt venster
    expect([...excusedPrayers('2026-12-01', shifts, 0)]).toEqual(['dhuhr']);
    // zondag 6 dec, 15:30–22:00: İkindi kan ervoor, Yatsı erna; Akşam niet
    expect([...excusedPrayers('2026-12-06', shifts)]).toEqual(['maghrib']);
    // woensdag: geen dienst
    expect(excusedPrayers('2026-12-02', shifts).size).toBe(0);
    expect(excusedByWork('2026-12-01', 'Öğle namaz', shifts)).toBe(true);
    expect(excusedByWork('2026-12-01', 'Duits oefenen', shifts)).toBe(false);
  });
});
