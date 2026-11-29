import { describe, expect, it } from 'vitest';
import versesFile from '../../public/learn/verses.json';
import hadithFile from '../../public/learn/hadith.json';
import { dayIndex, learnStreak, lessonFor, quizFor, quizLang, verseRef, type Hadith, type Verse } from './learn';

const verses = versesFile.verses as Verse[];
const hadith = hadithFile.hadith as Hadith[];

describe('lessenreeks', () => {
  it('begint op dag 0 en telt lokale dagen, ook over de wintertijd heen', () => {
    expect(dayIndex('2026-11-29')).toBe(0);
    expect(dayIndex('2026-11-30')).toBe(1);
    expect(dayIndex('2027-03-29')).toBe(120);
    expect(dayIndex('2026-11-28')).toBe(-1);
  });
  it('geeft elke dag een vers en een hadith, ook vóór de start', () => {
    const first = lessonFor('2026-11-29', { verses, hadith });
    expect(first.verse.id).toBe('1:1-7');
    expect(first.hadith.id).toBe('nawawi:1');
    expect(lessonFor('2026-11-28', { verses, hadith }).verse).toBe(verses[verses.length - 1]);
    expect(lessonFor('2026-11-30', { verses, hadith }).verse).not.toBe(first.verse);
  });
  it('heeft voor elk vers Arabisch, Nederlands en Turks', () => {
    for (const v of verses) {
      const n = v.to - v.from + 1;
      expect(v.ar.length, v.id).toBe(n);
      expect(v.nl.length, v.id).toBe(n);
      expect(v.tr.length, v.id).toBe(n);
      expect(v.nl.every((t) => t.trim().length > 0), v.id).toBe(true);
    }
  });
  it('heeft voor elke hadith Turks en Engels', () => {
    for (const h of hadith) expect(h.tr && h.en, h.id).toBeTruthy();
  });
  it('maakt een leesbare verwijzing', () => {
    expect(verseRef(verses.find((v) => v.id === '2:153')!)).toBe('Al-Baqara 2:153');
    expect(verseRef(verses.find((v) => v.id === '94:1-8')!)).toBe('Ash-Sharh 94:1–8');
  });
});

describe('herhaalvraag', () => {
  it('haalt één woord uit de brontekst, met het juiste antwoord tussen drie opties', () => {
    for (const v of verses) {
      for (const lang of ['nl', 'tr'] as const) {
        const q = quizFor(v, verses, lang, '2026-12-01')!;
        expect(q, v.id + lang).not.toBeNull();
        expect(q.before + q.answer + q.after).toBe(v[lang].join(' '));
        expect(q.options).toHaveLength(3);
        expect(q.options.filter((o) => o === q.answer)).toHaveLength(1);
        expect(new Set(q.options.map((o) => o.toLocaleLowerCase(lang))).size).toBe(3);
      }
    }
  });
  it('is gelijk bij herladen', () => {
    expect(quizFor(verses[3], verses, 'nl', 'x')).toEqual(quizFor(verses[3], verses, 'nl', 'x'));
  });
  it('wisselt bij "beide" om de dag van taal', () => {
    expect(quizLang('both', '2026-11-29')).toBe('nl');
    expect(quizLang('both', '2026-11-30')).toBe('tr');
    expect(quizLang('tr', '2026-11-29')).toBe('tr');
  });
});

describe('reeks', () => {
  const prev = (d: string) => {
    const [y, m, dd] = d.split('-').map(Number);
    const x = new Date(y, m - 1, dd - 1);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  };
  it('telt door tot gisteren als vandaag nog open is', () => {
    expect(learnStreak(new Set(['2026-12-01', '2026-11-30']), '2026-12-02', prev)).toBe(2);
    expect(learnStreak(new Set(['2026-12-02', '2026-12-01']), '2026-12-02', prev)).toBe(2);
    expect(learnStreak(new Set(['2026-11-29']), '2026-12-02', prev)).toBe(0);
  });
});

describe('Koran lezen', () => {
  const index = { surahs: [{ n: 1, count: 7 }, { n: 2, count: 286 }, ...Array.from({ length: 112 }, (_, i) => ({ n: i + 3, count: 5 }))] } as never;
  it('telt de verzen vóór de leeswijzer', async () => {
    const { versesBefore } = await import('./learn');
    expect(versesBefore(index, 1, 1)).toBe(0);
    expect(versesBefore(index, 2, 1)).toBe(7);
    expect(versesBefore(index, 2, 11)).toBe(17);
  });
  it('schuift door naar de volgende soera en begint na 114 opnieuw', async () => {
    const { advance } = await import('./learn');
    expect(advance(index, 2, 1, 5)).toEqual({ surah: 2, ayah: 6, done: false });
    expect(advance(index, 1, 6, 5)).toEqual({ surah: 2, ayah: 1, done: false });
    expect(advance(index, 114, 1, 5)).toEqual({ surah: 1, ayah: 1, done: true });
  });
});
