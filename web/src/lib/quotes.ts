// Quote van de dag: uitspraken van wijze mensen die diep raken of wakker
// schudden. Alleen uitspraken waarvan de bron vaststaat (werk + plaats); veel
// "bekende" citaten op internet zijn verzonnen of aan de verkeerde persoon
// toegeschreven en staan hier bewust niet in. In het Engels (klinkt het
// sterkst; eigen weergave van de eeuwenoude, rechtenvrije originelen), Turkse
// spreekwoorden in het Turks.

import { parseDate } from './dates';

export interface Quote {
  text: string;
  lang: 'en' | 'tr';
  who: string;
  src: string;
}

export const QUOTES: Quote[] = [
  { text: 'You could leave life right now. Let that determine what you do and say and think.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 2.11' },
  { text: 'Do not act as if you had ten thousand years to live. Death hangs over you. While you live, while it is in your power, be good.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 4.17' },
  { text: 'Remember how long you have been putting this off. A limit has been set to your time. If you do not use it, it will be gone, and so will you, and it will never return.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 2.4' },
  { text: 'At dawn, when you have trouble getting out of bed, tell yourself: I am rising to do the work of a human being.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 5.1' },
  { text: 'No more talking about what a good man should be. Be one.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 10.16' },
  { text: 'Perfection of character: to live each day as if it were your last, without frenzy, without apathy, without pretence.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 7.69' },
  { text: 'If you are pained by anything external, it is not the thing itself that disturbs you, but your judgement of it. And it is in your power to wipe out that judgement now.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 8.47' },
  { text: 'Such as your habitual thoughts are, such will be the character of your mind. The soul is dyed by its thoughts.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 5.16' },
  { text: 'Do every act of your life as if it were your last.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 2.5' },
  { text: 'Do not let the picture of your whole life crush you. Ask yourself at every task: what is so unbearable here?', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 8.36' },
  { text: 'Nowhere can a man retreat into more quiet than into his own soul.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 4.3' },
  { text: 'The best revenge is not to be like the one who wronged you.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 6.6' },
  { text: 'We love ourselves more than anyone else, yet we care more about their opinion of us than our own.', lang: 'en', who: 'Marcus Aurelius', src: 'Meditations 12.4' },
  { text: 'It is not that we have a short time to live, but that we waste much of it.', lang: 'en', who: 'Seneca', src: 'On the Shortness of Life 1' },
  { text: 'You live as if you were destined to live forever. You squander time as if you had plenty, while that very day you give away may be your last.', lang: 'en', who: 'Seneca', src: 'On the Shortness of Life 3' },
  { text: 'The greatest obstacle to living is expectation, which hangs on tomorrow and loses today.', lang: 'en', who: 'Seneca', src: 'On the Shortness of Life 9' },
  { text: 'Everything else belongs to others. Time alone is ours.', lang: 'en', who: 'Seneca', src: 'Letters to Lucilius 1' },
  { text: 'While we postpone, life speeds by.', lang: 'en', who: 'Seneca', src: 'Letters to Lucilius 1' },
  { text: 'Who understands that he is dying every day? The greater part of death is already behind us.', lang: 'en', who: 'Seneca', src: 'Letters to Lucilius 1' },
  { text: 'We suffer more often in imagination than in reality.', lang: 'en', who: 'Seneca', src: 'Letters to Lucilius 13' },
  { text: 'Everywhere is nowhere.', lang: 'en', who: 'Seneca', src: 'Letters to Lucilius 2' },
  { text: 'Begin at once to live, and count each separate day as a separate life.', lang: 'en', who: 'Seneca', src: 'Letters to Lucilius 101' },
  { text: 'If a man does not know which harbour he is sailing for, no wind is the right wind.', lang: 'en', who: 'Seneca', src: 'Letters to Lucilius 71' },
  { text: 'It is not because things are difficult that we do not dare. It is because we do not dare that they are difficult.', lang: 'en', who: 'Seneca', src: 'Letters to Lucilius 104' },
  { text: 'You must change your soul, not the sky above you. Wherever you go, you take yourself with you.', lang: 'en', who: 'Seneca', src: 'Letters to Lucilius 28' },
  { text: 'Philosophy teaches us to act, not to talk.', lang: 'en', who: 'Seneca', src: 'Letters to Lucilius 20' },
  { text: 'How long will you wait before you demand the best of yourself?', lang: 'en', who: 'Epictetus', src: 'Enchiridion 51' },
  { text: 'First say to yourself what you would be, and then do what you have to do.', lang: 'en', who: 'Epictetus', src: 'Discourses 3.23' },
  { text: 'No great thing is created suddenly, not even a bunch of grapes or a fig.', lang: 'en', who: 'Epictetus', src: 'Discourses 1.15' },
  { text: 'Every habit grows stronger through its own actions: walking by walking, running by running. If you want to be good at something, do it.', lang: 'en', who: 'Epictetus', src: 'Discourses 2.18' },
  { text: 'Men are disturbed not by things, but by their judgements about things.', lang: 'en', who: 'Epictetus', src: 'Enchiridion 5' },
  { text: 'Son of Adam, you are nothing but a number of days. Whenever a day passes, a part of you is gone.', lang: 'en', who: 'Hasan al-Basri', src: 'Kitab az-Zuhd (Ahmad), Hilyat al-Awliya' },
  { text: 'Every day calls out: I am a new day, and tomorrow I will testify to what you did in me. So do good, for once I am gone you will never see me again.', lang: 'en', who: 'Hasan al-Basri', src: 'Hilyat al-Awliya (Abu Nu‘aym)' },
  { text: 'Wasting time is worse than death. Death cuts you off from the world and its people; wasting time cuts you off from Allah and the Hereafter.', lang: 'en', who: 'Ibn al-Qayyim', src: 'al-Fawa’id' },
  { text: 'The year is a tree, the months its branches, the days its twigs, the hours its leaves, and your breaths its fruit.', lang: 'en', who: 'Ibn al-Qayyim', src: 'al-Fawa’id' },
  { text: 'Time is a sword: if you do not cut it, it cuts you.', lang: 'en', who: 'Imam al-Shafi‘i', src: 'Reported by Ibn al-Qayyim, al-Jawab al-Kafi' },
  { text: 'Knowledge without action is madness, and action without knowledge does not exist.', lang: 'en', who: 'al-Ghazali', src: 'Ayyuha’l-Walad (O Son)' },
  { text: 'Hold yourselves to account before you are held to account.', lang: 'en', who: 'Umar ibn al-Khattab', src: 'Reported in at-Tirmidhi (at no. 2459)' },
  { text: 'I have known people who guarded their time more closely than you guard your money.', lang: 'en', who: 'Hasan al-Basri', src: 'Reported' },
  { text: 'To make a mistake and not correct it: that is the real mistake.', lang: 'en', who: 'Confucius', src: 'Analects 15.30' },
  { text: 'A journey of a thousand miles begins beneath your feet.', lang: 'en', who: 'Laozi', src: 'Tao Te Ching 64' },
  { text: 'We become just by doing just acts, and brave by doing brave acts.', lang: 'en', who: 'Aristoteles', src: 'Nicomachean Ethics, book II' },
  { text: 'The unexamined life is not worth living.', lang: 'en', who: 'Socrates', src: 'Plato, Apology 38a' },
  { text: 'Dost thou love life? Then do not squander time, for that\'s the stuff life is made of.', lang: 'en', who: 'Benjamin Franklin', src: 'Poor Richard’s Almanack, 1746' },
  { text: 'Lost time is never found again.', lang: 'en', who: 'Benjamin Franklin', src: 'Poor Richard’s Almanack, 1748' },
  { text: 'Damlaya damlaya göl olur.', lang: 'tr', who: 'Türk atasözü', src: '' },
  { text: 'Bugünün işini yarına bırakma.', lang: 'tr', who: 'Türk atasözü', src: '' },
  { text: 'İşleyen demir ışıldar.', lang: 'tr', who: 'Türk atasözü', src: '' },
  { text: 'Ağaç yaşken eğilir.', lang: 'tr', who: 'Türk atasözü', src: '' },
  { text: 'Sabır acıdır, meyvesi tatlıdır.', lang: 'tr', who: 'Türk atasözü', src: '' },
];

// Vaste volgorde (geschud met een vaste seed), zodat je alle quotes één keer
// ziet voordat er een terugkomt, en iedereen op dezelfde dag dezelfde krijgt.
function order(n: number): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  let seed = 20261202;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}
const ORDER = order(QUOTES.length);

export function quoteFor(date: string): Quote {
  const days = Math.floor(parseDate(date).getTime() / 86_400_000 + 0.5);
  return QUOTES[ORDER[((days % QUOTES.length) + QUOTES.length) % QUOTES.length]];
}
