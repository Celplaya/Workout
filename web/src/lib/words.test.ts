import { describe, expect, it } from 'vitest';
import src from '../../../apps/wortschatz/data.js?raw';
import { catCounts, checkTyped, germanToday, grade, newIds, normalize, preview, type Word, type WordsData } from './words';

const data = new Function(`${src}\n;return { LANGS, DECKS, ART, LANG_ORDER, NEW_PER_SESSION };`)() as WordsData;

describe('woorden', () => {
  it('laadt de lijsten uit data.js', () => {
    expect(data.DECKS.de.length).toBe(746);
    expect(data.DECKS.tr.length).toBeGreaterThan(100);
    expect(data.LANGS.de.cats.huis).toBe('Wonen & huishouden');
  });
  it('rekent een kaart en de daglog precies als de oude app', () => {
    const now = new Date(2026, 11, 2, 10);
    let s = normalize({ lang: 'de', lastDay: '2026-12-01', streak: 3 });
    s = grade(s, 5, 3, now);
    expect(s.decks.de.cards[5]).toMatchObject({ iv: 2, reps: 1, ease: 2.6 });
    expect(s.log['2026-12-02']).toMatchObject({ rev: 1, de: 1 });
    expect(s.streak).toBe(4);
    s = grade(s, 5, 2, now);
    expect(s.decks.de.cards[5].iv).toBe(3);
    expect(germanToday(s, now)).toBe(2);
    expect(preview({ iv: 3, ease: 2.6, reps: 2, due: 0 }, 2)).toBe('8 d');
  });
  it('controleert getypte antwoorden met lidwoord en umlaut-vervanging', () => {
    const w: Word = ['eten', 'A1', 'r', 'Käse', 'kaas'];
    expect(checkTyped('Käse', w, data.ART)).toBe('perfect');
    expect(checkTyped('der Käse', w, data.ART)).toBe('perfect');
    expect(checkTyped('kaese', w, data.ART)).toBe('close');
    expect(checkTyped('Kase', w, data.ART)).toBe('wrong');
  });
  it('geeft nieuwe kaarten in volgorde en telt per categorie', () => {
    const W = data.DECKS.de;
    expect(newIds(W, {}, 'Alles', 15)).toHaveLength(15);
    expect(catCounts(W, {}, 'huis').total).toBe(26);
  });
});
