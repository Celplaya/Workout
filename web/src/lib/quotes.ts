// Quote van de dag: uitspraken van wijze mensen die diep raken of wakker
// schudden. Alleen uitspraken waarvan de bron vaststaat (werk + plaats); veel
// "bekende" citaten op internet zijn verzonnen of aan de verkeerde persoon
// toegeschreven en staan hier bewust niet in. Vertalingen NL/TR: eigen
// vertaling (de originelen zijn eeuwen oud en vrij van rechten).

import { parseDate } from './dates';

export interface Quote {
  nl: string;
  tr: string;
  who: string;
  src: string;
}

export const QUOTES: Quote[] = [
  // ---- Marcus Aurelius, Overpeinzingen ----
  {
    nl: 'Je zou nu meteen uit het leven kunnen stappen. Laat dat bepalen wat je doet, zegt en denkt.',
    tr: 'Şu an hayattan ayrılabilirsin. Ne yaptığını, ne söylediğini ve ne düşündüğünü buna göre belirle.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 2.11',
  },
  {
    nl: 'Leef niet alsof je nog tienduizend jaar hebt. De dood hangt boven je. Zolang je leeft, zolang het kan: wees goed.',
    tr: 'On bin yıl yaşayacakmış gibi yaşama. Ölüm tepende duruyor. Yaşadığın sürece, elindeyken: iyi ol.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 4.17',
  },
  {
    nl: 'Bedenk hoe lang je dit al uitstelt. Er is een grens aan je tijd gesteld. Gebruik je hem niet, dan is hij weg, en jij ook, en hij komt nooit terug.',
    tr: 'Bunu ne zamandır ertelediğini düşün. Zamanına bir sınır konmuş. Onu kullanmazsan geçip gider, sen de gidersin, ve bir daha geri gelmez.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 2.4',
  },
  {
    nl: 'Heb je ’s ochtends moeite om op te staan, zeg dan tegen jezelf: ik sta op om het werk van een mens te doen.',
    tr: 'Sabah kalkmakta zorlanıyorsan kendine şunu söyle: bir insanın işini yapmak için kalkıyorum.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 5.1',
  },
  {
    nl: 'Praat niet langer over wat een goed mens is. Wees er een.',
    tr: 'İyi bir insanın nasıl olması gerektiğini tartışmayı bırak. Öyle biri ol.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 10.16',
  },
  {
    nl: 'Volmaakt karakter: elke dag leven alsof het je laatste is. Zonder onrust, zonder je te verdoven, zonder toneel.',
    tr: 'Kusursuz karakter: her günü son günün gibi yaşamak. Telaşsız, uyuşmadan, rol yapmadan.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 7.69',
  },
  {
    nl: 'Zit iets van buitenaf je dwars, dan is het niet dat ding zelf, maar jouw oordeel erover. En dat oordeel kun je nu meteen loslaten.',
    tr: 'Dışarıdan bir şey canını sıkıyorsa, seni üzen o şeyin kendisi değil, onun hakkındaki yargındır. Ve o yargıyı şimdi bırakabilirsin.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 8.47',
  },
  {
    nl: 'Zoals je gewoonlijk denkt, zo wordt je geest. De ziel neemt de kleur aan van haar gedachten.',
    tr: 'Alışkanlık hâline gelen düşüncelerin neyse, zihnin de o olur. Ruh, düşüncelerinin rengine boyanır.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 5.16',
  },
  {
    nl: 'Doe elke handeling alsof het de laatste van je leven is.',
    tr: 'Her işi, hayatının son işiymiş gibi yap.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 2.5',
  },
  {
    nl: 'Laat je niet verpletteren door het beeld van je hele leven. Vraag bij elke taak: wat is hier eigenlijk zo ondraaglijk?',
    tr: 'Bütün hayatının resmi seni ezmesin. Her işte kendine sor: burada dayanılmaz olan ne?',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 8.36',
  },
  {
    nl: 'Nergens trekt een mens zich rustiger terug dan in zijn eigen ziel.',
    tr: 'İnsan hiçbir yere kendi ruhundan daha huzurlu çekilemez.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 4.3',
  },
  {
    nl: 'De beste wraak is niet worden zoals degene die je onrecht deed.',
    tr: 'En iyi intikam, sana kötülük edene benzememektir.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 6.6',
  },
  {
    nl: 'We houden meer van onszelf dan van anderen, maar we geven meer om hun mening over ons dan om die van onszelf.',
    tr: 'Kendimizi başkalarından çok severiz ama onların hakkımızdaki fikrini kendi fikrimizden daha çok önemseriz.',
    who: 'Marcus Aurelius',
    src: 'Overpeinzingen 12.4',
  },

  // ---- Seneca ----
  {
    nl: 'Het is niet zo dat we weinig tijd hebben. We verspillen er veel van.',
    tr: 'Az zamanımız olduğu doğru değil. Zamanın çoğunu boşa harcıyoruz.',
    who: 'Seneca',
    src: 'Over de kortheid van het leven 1',
  },
  {
    nl: 'Je leeft alsof je eeuwig leeft. Je verspilt tijd alsof er genoeg is, terwijl misschien juist de dag die je weggooit je laatste is.',
    tr: 'Sonsuza dek yaşayacakmış gibi yaşıyorsun. Zamanı bolmuş gibi harcıyorsun; oysa belki de boşa geçirdiğin gün son günün.',
    who: 'Seneca',
    src: 'Over de kortheid van het leven 3',
  },
  {
    nl: 'Het grootste obstakel voor het leven is verwachting: die hangt aan morgen en verliest vandaag.',
    tr: 'Yaşamanın en büyük engeli beklentidir: yarına bağlanır ve bugünü kaybeder.',
    who: 'Seneca',
    src: 'Over de kortheid van het leven 9',
  },
  {
    nl: 'Alles is van een ander. Alleen je tijd is echt van jou.',
    tr: 'Her şey başkasınındır. Yalnızca zaman gerçekten senindir.',
    who: 'Seneca',
    src: 'Brieven aan Lucilius 1',
  },
  {
    nl: 'Terwijl we uitstellen, rent het leven voorbij.',
    tr: 'Biz erteledikçe hayat koşarak geçip gidiyor.',
    who: 'Seneca',
    src: 'Brieven aan Lucilius 1',
  },
  {
    nl: 'Wie beseft dat hij elke dag een beetje sterft? Het grootste deel van de dood ligt al achter ons.',
    tr: 'Her gün biraz öldüğünü kim fark ediyor? Ölümün büyük kısmı zaten geride kaldı.',
    who: 'Seneca',
    src: 'Brieven aan Lucilius 1',
  },
  {
    nl: 'We lijden vaker in onze verbeelding dan in werkelijkheid.',
    tr: 'Gerçekte olduğundan daha sık hayalimizde acı çekeriz.',
    who: 'Seneca',
    src: 'Brieven aan Lucilius 13',
  },
  {
    nl: 'Wie overal is, is nergens.',
    tr: 'Her yerde olan, hiçbir yerde değildir.',
    who: 'Seneca',
    src: 'Brieven aan Lucilius 2',
  },
  {
    nl: 'Begin meteen te leven, en tel elke dag als een leven op zich.',
    tr: 'Hemen yaşamaya başla ve her günü ayrı bir hayat say.',
    who: 'Seneca',
    src: 'Brieven aan Lucilius 101',
  },
  {
    nl: 'Wie niet weet naar welke haven hij vaart, heeft aan geen enkele wind iets.',
    tr: 'Hangi limana gittiğini bilmeyene hiçbir rüzgâr yardım etmez.',
    who: 'Seneca',
    src: 'Brieven aan Lucilius 71',
  },
  {
    nl: 'We durven niet omdat het moeilijk is? Nee: het is moeilijk omdat we niet durven.',
    tr: 'Zor olduğu için mi cesaret edemiyoruz? Hayır: cesaret etmediğimiz için zor.',
    who: 'Seneca',
    src: 'Brieven aan Lucilius 104',
  },
  {
    nl: 'Je moet je ziel veranderen, niet de lucht boven je. Waar je ook heen reist, je neemt jezelf mee.',
    tr: 'Değiştirmen gereken gökyüzü değil, ruhun. Nereye gidersen git, kendini de götürürsün.',
    who: 'Seneca',
    src: 'Brieven aan Lucilius 28',
  },
  {
    nl: 'Wijsheid leert je te doen, niet te praten.',
    tr: 'Hikmet sana konuşmayı değil, yapmayı öğretir.',
    who: 'Seneca',
    src: 'Brieven aan Lucilius 20',
  },

  // ---- Epictetus ----
  {
    nl: 'Hoe lang wacht je nog voordat je het beste van jezelf eist?',
    tr: 'Kendinden en iyisini istemek için daha ne kadar bekleyeceksin?',
    who: 'Epictetus',
    src: 'Handboekje 51',
  },
  {
    nl: 'Zeg eerst tegen jezelf wie je wilt zijn. Doe dan wat je moet doen.',
    tr: 'Önce kendine kim olmak istediğini söyle. Sonra yapman gerekeni yap.',
    who: 'Epictetus',
    src: 'Gesprekken 3.23',
  },
  {
    nl: 'Niets groots ontstaat in één keer. Ook een druiventros of een vijg niet.',
    tr: 'Büyük hiçbir şey bir anda oluşmaz. Bir salkım üzüm ya da bir incir bile.',
    who: 'Epictetus',
    src: 'Gesprekken 1.15',
  },
  {
    nl: 'Elke gewoonte groeit door de daden die erbij horen: lopen door te lopen, rennen door te rennen. Wil je ergens goed in worden, doe het dan.',
    tr: 'Her alışkanlık ona uygun davranışlarla güçlenir: yürüyerek yürümek, koşarak koşmak. Bir şeyde iyi olmak istiyorsan, onu yap.',
    who: 'Epictetus',
    src: 'Gesprekken 2.18',
  },
  {
    nl: 'Niet de dingen zelf maken mensen onrustig, maar hun oordeel over de dingen.',
    tr: 'İnsanları huzursuz eden şeylerin kendisi değil, onlar hakkındaki yargılarıdır.',
    who: 'Epictetus',
    src: 'Handboekje 5',
  },

  // ---- Islamitische geleerden ----
  {
    nl: 'Mens, je bent niets anders dan een aantal dagen. Elke dag die voorbijgaat, neemt een deel van jou mee.',
    tr: 'Ey Âdemoğlu, sen ancak birkaç günden ibaretsin. Her geçen gün, senden bir parça da gider.',
    who: 'Hasan al-Basri',
    src: 'Overgeleverd in Kitab az-Zuhd (Ahmad) en Hilyat al-Awliya',
  },
  {
    nl: 'Elke dag roept: ik ben een nieuwe dag en morgen getuig ik over wat je in mij deed. Doe dus goed, want als ik voorbij ben, zie je me nooit meer terug.',
    tr: 'Her gün şöyle seslenir: Ben yeni bir günüm ve yarın bende yaptıklarına şahitlik edeceğim. O hâlde iyilik yap; çünkü gittiğimde beni bir daha asla göremeyeceksin.',
    who: 'Hasan al-Basri',
    src: 'Overgeleverd in Hilyat al-Awliya (Abu Nu‘aym)',
  },
  {
    nl: 'Tijd verspillen is erger dan de dood. De dood scheidt je van de wereld en haar mensen; tijdverspilling scheidt je van Allah en het hiernamaals.',
    tr: 'Vakti boşa harcamak ölümden daha ağırdır. Ölüm seni dünyadan ve insanlardan ayırır; vakti boşa harcamak ise seni Allah’tan ve ahiretten ayırır.',
    who: 'Ibn al-Qayyim',
    src: 'al-Fawa’id',
  },
  {
    nl: 'Het jaar is een boom, de maanden zijn de takken, de dagen de twijgen, de uren de bladeren en je ademhalingen de vruchten.',
    tr: 'Yıl bir ağaçtır; aylar dalları, günler filizleri, saatler yaprakları, nefesler ise meyveleridir.',
    who: 'Ibn al-Qayyim',
    src: 'al-Fawa’id',
  },
  {
    nl: 'Tijd is een zwaard: snijd jij er niet mee, dan snijdt het jou.',
    tr: 'Vakit bir kılıçtır: sen onu kesmezsen o seni keser.',
    who: 'Imam al-Shafi‘i',
    src: 'Overgeleverd door Ibn al-Qayyim, al-Jawab al-Kafi',
  },
  {
    nl: 'Kennis zonder daden is waanzin, en daden zonder kennis bestaan niet.',
    tr: 'Amelsiz ilim deliliktir; ilimsiz amel ise olmaz.',
    who: 'al-Ghazali',
    src: 'Ayyuha’l-Walad (O jongen)',
  },
  {
    nl: 'Reken jezelf af voordat je wordt afgerekend.',
    tr: 'Hesaba çekilmeden önce kendinizi hesaba çekin.',
    who: 'Umar ibn al-Khattab',
    src: 'Overgeleverd bij at-Tirmidhi (bij nr. 2459)',
  },
  {
    nl: 'Ik heb mensen gekend die zuiniger waren op hun tijd dan jullie op je geld.',
    tr: 'Ben öyle insanlar gördüm ki vakitlerine, sizin paranıza düşkün olduğunuzdan daha düşkündüler.',
    who: 'Hasan al-Basri',
    src: 'Overgeleverd',
  },

  // ---- Andere wijzen ----
  {
    nl: 'Een fout maken en hem niet verbeteren: dát is pas een fout.',
    tr: 'Hata yapıp onu düzeltmemek: asıl hata budur.',
    who: 'Confucius',
    src: 'Gesprekken (Analecten) 15.30',
  },
  {
    nl: 'Een reis van duizend mijl begint bij de plek onder je voeten.',
    tr: 'Bin millik yolculuk, ayağının altındaki yerden başlar.',
    who: 'Laozi',
    src: 'Tao Te Ching 64',
  },
  {
    nl: 'We worden rechtvaardig door rechtvaardig te handelen, en moedig door moedig te handelen.',
    tr: 'Adil davranarak adil, cesur davranarak cesur oluruz.',
    who: 'Aristoteles',
    src: 'Ethica Nicomachea, boek II',
  },
  {
    nl: 'Een leven zonder onderzoek is het niet waard geleefd te worden.',
    tr: 'Sorgulanmamış bir hayat yaşanmaya değmez.',
    who: 'Socrates',
    src: 'Plato, Apologie 38a',
  },
  {
    nl: 'Hou je van het leven? Verspil dan geen tijd, want daar is het leven van gemaakt.',
    tr: 'Hayatı seviyor musun? O zaman zamanı boşa harcama; çünkü hayat ondan yapılmıştır.',
    who: 'Benjamin Franklin',
    src: 'Poor Richard’s Almanack, 1746',
  },
  {
    nl: 'Verloren tijd wordt nooit teruggevonden.',
    tr: 'Kaybedilen zaman asla geri bulunmaz.',
    who: 'Benjamin Franklin',
    src: 'Poor Richard’s Almanack, 1748',
  },

  // ---- Turkse spreekwoorden ----
  {
    nl: 'Druppel voor druppel wordt het een meer.',
    tr: 'Damlaya damlaya göl olur.',
    who: 'Turks spreekwoord',
    src: 'Atasözü',
  },
  {
    nl: 'Schuif het werk van vandaag niet door naar morgen.',
    tr: 'Bugünün işini yarına bırakma.',
    who: 'Turks spreekwoord',
    src: 'Atasözü',
  },
  {
    nl: 'IJzer dat gebruikt wordt, glanst.',
    tr: 'İşleyen demir ışıldar.',
    who: 'Turks spreekwoord',
    src: 'Atasözü',
  },
  {
    nl: 'Een boom buig je zolang hij jong is.',
    tr: 'Ağaç yaşken eğilir.',
    who: 'Turks spreekwoord',
    src: 'Atasözü',
  },
  {
    nl: 'Geduld is bitter, maar de vrucht ervan is zoet.',
    tr: 'Sabır acıdır, meyvesi tatlıdır.',
    who: 'Turks spreekwoord',
    src: 'Atasözü',
  },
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
