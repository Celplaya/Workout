// "Wat helpt jou echt": je eigen gegevens naast elkaar. Per dag: getraind?
// ≥ 7 uur geslapen? En hoe was je stemming (dagboek) en hoeveel van je doelen
// haalde je? Eerlijk: pas iets zeggen met genoeg dagen, en het is samenhang,
// geen bewijs dat het één het ander veroorzaakt.

export const MIN_PER_GROUP = 10;
export const MIN_DIFF = 15; // procentpunten

export interface DayFacts {
  trained?: boolean;
  slept7?: boolean;
  goodMood?: boolean;
  /** Deel van de dagelijkse doelen gehaald, 0–100. */
  goalsPct?: number;
}

export interface Insight {
  factor: string;
  outcome: string;
  withPct: number;
  withoutPct: number;
  nWith: number;
  nWithout: number;
  /** 'more' = beter met, 'less' = slechter met, 'same' = geen duidelijk verschil, 'few' = te weinig dagen. */
  verdict: 'more' | 'less' | 'same' | 'few';
  text: string;
}

const FACTORS: { key: 'trained' | 'slept7'; on: string; off: string }[] = [
  { key: 'trained', on: 'je traint', off: 'je niet traint' },
  { key: 'slept7', on: 'je 7 uur of meer slaapt', off: 'je korter slaapt' },
];
const OUTCOMES: { key: 'goodMood' | 'goalsPct'; label: string }[] = [
  { key: 'goodMood', label: 'goede stemming' },
  { key: 'goalsPct', label: 'doelen gehaald' },
];

export function insights(days: Record<string, DayFacts>): Insight[] {
  const out: Insight[] = [];
  for (const f of FACTORS) {
    for (const o of OUTCOMES) {
      const a: number[] = [];
      const b: number[] = [];
      for (const d of Object.values(days)) {
        const fv = d[f.key];
        const ov = o.key === 'goodMood' ? (d.goodMood == null ? undefined : d.goodMood ? 100 : 0) : d.goalsPct;
        if (fv == null || ov == null) continue;
        (fv ? a : b).push(ov);
      }
      const avg = (x: number[]) => (x.length ? Math.round(x.reduce((s, v) => s + v, 0) / x.length) : 0);
      const withPct = avg(a);
      const withoutPct = avg(b);
      let verdict: Insight['verdict'];
      let text: string;
      const what = o.key === 'goodMood' ? 'ben je vaker in een goede stemming' : 'haal je meer van je doelen';
      const whatLess = o.key === 'goodMood' ? 'ben je minder vaak in een goede stemming' : 'haal je minder van je doelen';
      if (a.length < MIN_PER_GROUP || b.length < MIN_PER_GROUP) {
        verdict = 'few';
        text = `Te weinig dagen om iets te zeggen over ${f.on} en ${o.label} (${a.length} met, ${b.length} zonder; minstens ${MIN_PER_GROUP} van elk nodig).`;
      } else if (withPct - withoutPct >= MIN_DIFF) {
        verdict = 'more';
        text = `Op dagen dat ${f.on}, ${what}: ${withPct}% tegen ${withoutPct}%.`;
      } else if (withoutPct - withPct >= MIN_DIFF) {
        verdict = 'less';
        text = `Op dagen dat ${f.on}, ${whatLess}: ${withPct}% tegen ${withoutPct}%.`;
      } else {
        verdict = 'same';
        text = `Geen duidelijk verschil in ${o.label} tussen dagen dat ${f.on} en dagen dat ${f.off} (${withPct}% tegen ${withoutPct}%).`;
      }
      out.push({ factor: f.key, outcome: o.key, withPct, withoutPct, nWith: a.length, nWithout: b.length, verdict, text });
    }
  }
  return out;
}

export const GOOD_MOODS = new Set(['🤩', '😊', '😌']);
