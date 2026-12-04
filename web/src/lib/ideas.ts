// Ideeën voor je dag: kleine gewoontes die je als vast dagelijks doel kunt
// toevoegen of eerst 7 dagen kunt proberen (lib/experiment.ts). Bewust kort en
// eerlijk: wat het doet zonder grote beloftes, en hoe je klein begint.

export interface Idea {
  id: string;
  text: string;
  why: string;
  start: string;
  /** Herkent een bestaand doel dat hetzelfde is (dan "al een doel"). */
  match: RegExp;
}
export interface IdeaGroup {
  key: string;
  label: string;
  icon: string;
  /** Woorden om de passende categorie te vinden; anders de eerste. */
  category: RegExp;
  ideas: Idea[];
}

export const IDEA_GROUPS: IdeaGroup[] = [
  {
    key: 'ochtend',
    label: 'Ochtend',
    icon: '🌅',
    category: /ochtend|routine|gezond/i,
    ideas: [
      { id: 'water', text: 'Glas water bij het opstaan', why: 'Je hebt de hele nacht niets gedronken. Een makkelijk eerste succes van de dag.', start: 'Zet het glas ’s avonds al klaar naast je bed.', match: /water/i },
      { id: 'licht', text: '10 min daglicht in de ochtend', why: 'Ochtendlicht zet je biologische klok, waardoor je ’s avonds makkelijker in slaap valt.', start: 'Even naar buiten, of koffie bij het raam.', match: /daglicht|licht/i },
      { id: 'nophone', text: 'Eerste 30 min geen telefoon', why: 'Je dag begint met jouw plan in plaats van met andermans meldingen.', start: 'Laad je telefoon buiten de slaapkamer.', match: /telefoon|phone/i },
      { id: 'top3', text: 'Top 3 van vandaag opschrijven', why: 'Drie dingen die vandaag echt moeten. De rest is bonus.', start: 'In de dagvraag op Vandaag of op een briefje.', match: /top ?3|drie dingen/i },
      { id: 'bed', text: 'Bed opmaken', why: 'Klein, maar je begint de dag met iets afgemaakt.', start: 'Direct na het opstaan, voor je iets anders doet.', match: /bed opmaken/i },
    ],
  },
  {
    key: 'lichaam',
    label: 'Lichaam',
    icon: '💪',
    category: /gezond|lichaam|sport|fit/i,
    ideas: [
      { id: 'steps', text: '8.000 stappen', why: 'Beweging naast je trainingen. Je Garmin telt al mee.', start: 'Een wandeling na het eten haalt er al zo’n 2.000.', match: /stappen/i },
      { id: 'mobility', text: '5 min mobiliteit', why: 'Houdt heupen, rug en schouders soepel voor de gym en het tillen bij AH.', start: 'Na het opstaan of na je douche, 5 minuten is genoeg.', match: /mobili|stretch|rek/i },
      { id: 'protein', text: 'Eiwit bij elke maaltijd', why: 'Helpt herstel en spieropbouw na je trainingen.', start: 'Begin bij het ontbijt: eieren, kwark of skyr.', match: /eiwit|prote/i },
      { id: 'water2', text: '2 liter water', why: 'Te weinig drinken merk je aan energie en focus.', start: 'Een fles van 1 liter: twee keer leeg.', match: /2 ?l|liter/i },
      { id: 'cold', text: '30 sec koud afdouchen', why: 'Vooral een oefening in doorzetten: iets doen wat je niet wilt. Het maakt je goed wakker.', start: 'Alleen de laatste 10 seconden koud, en bouw op.', match: /koud|cold/i },
    ],
  },
  {
    key: 'geest',
    label: 'Hoofd',
    icon: '🧠',
    category: /geest|mind|mentaal|persoonlijk/i,
    ideas: [
      { id: 'read', text: '10 pagina’s lezen', why: 'Tien pagina’s per dag is ruim tien boeken per jaar.', start: 'Leg het boek op je kussen; lees voor het slapen.', match: /boek|pagina|^\s*lezen\s*$/i },
      { id: 'grateful', text: '3 dingen waar je dankbaar voor bent', why: 'Je let meer op wat goed gaat, niet alleen op wat mis gaat.', start: 'Drie korte regels in je dagboek.', match: /dankbaar/i },
      { id: 'nosocial', text: 'Geen social media voor 12:00', why: 'Je beste uren gaan naar je eigen werk, niet naar scrollen.', start: 'Zet de apps uit je beginscherm.', match: /social|instagram|tiktok/i },
      { id: 'walk', text: 'Wandelen zonder telefoon', why: 'Tijd om na te denken zonder input. Daar komen vaak de beste ideeën.', start: '15 minuten, telefoon thuis of in je zak op stil.', match: /wandel/i },
    ],
  },
  {
    key: 'geloof',
    label: 'Geloof',
    icon: '🤲',
    category: /geloof|deen|islam|namaz|gebed|spirit/i,
    ideas: [
      { id: 'adhkar', text: 'Ochtend- en avonddhikr', why: 'Een vast moment van gedenken, vóór de drukte van de dag en erna.', start: 'Na Sabah en na Akşam, een paar minuten.', match: /dhikr|zikir|adhkar|ezkar/i },
      { id: 'sadaka', text: 'Eén kleine goede daad', why: 'Een glimlach, iemand helpen of iets geven. Klein en elke dag.', start: 'Bedenk ’s ochtends voor wie je iets doet.', match: /goede daad|sadaka|sadaqa/i },
      { id: 'memorize', text: 'Eén vers of dua onthouden', why: 'Wat je uit je hoofd kent, neem je overal mee.', start: 'Pak er één uit de les van vandaag en herhaal hem 3×.', match: /onthouden|ezber/i },
      { id: 'mosque', text: 'Eén gebed in de moskee', why: 'Gemeenschap en vaste momenten. Ook goed voor je ritme.', start: 'Begin met één keer per week, bijvoorbeeld Cuma.', match: /moskee|cami/i },
    ],
  },
  {
    key: 'bedrijf',
    label: 'Bedrijf',
    icon: '🚗',
    category: /bedrijf|werk|business|detail|geld/i,
    ideas: [
      { id: 'acq', text: '1 acquisitie-actie', why: 'Elke dag één stap richting nieuwe klanten: flyer, DM, offerte of om een review vragen.', start: 'Kies ’s ochtends welke ene actie het wordt.', match: /acquisitie|klant(en)? werven/i },
      { id: 'followup', text: '1 klant opvolgen of bedanken', why: 'Bestaande klanten komen terug en brengen anderen mee.', start: 'Eén appje: “Hoe bevalt de auto?”', match: /opvolg|bedank/i },
      { id: 'biz15', text: '15 min aan je bedrijf', why: 'Website, foto’s, social, prijzen: elke dag een beetje beter.', start: 'Zet een timer op 15 minuten en stop daarna.', match: /aan (je|mijn) bedrijf/i },
      { id: 'agenda', text: 'Agenda van morgen checken', why: 'Geen verrassingen: weet wat er morgen komt, op werk en voor klanten.', start: 'Na het eten, 2 minuten.', match: /agenda/i },
    ],
  },
  {
    key: 'avond',
    label: 'Avond',
    icon: '🌙',
    category: /avond|routine|slaap|gezond/i,
    ideas: [
      { id: 'braindump', text: 'Brain-dump om 21:30', why: 'Alles uit je hoofd op papier, zodat je rustiger slaapt.', start: 'Twee minuten: alles wat nog door je hoofd gaat.', match: /brain|dump/i },
      { id: 'clothes', text: 'Kleren klaarleggen voor morgen', why: 'Eén beslissing minder in de ochtend.', start: 'Direct na het douchen.', match: /kleren klaar/i },
      { id: 'screens', text: 'Schermen uit om 22:00', why: 'Minder fel licht en prikkels voor je slaap.', start: 'Telefoon op de oplader buiten de slaapkamer.', match: /scherm/i },
      { id: 'bedtime', text: 'Om 22:30 in bed', why: 'Elke dag hetzelfde slaapmoment is een van de beste dingen voor je herstel.', start: 'Een wekker om 22:15 als seintje.', match: /in bed|slapen|22:30/i },
    ],
  },
];

/** Bestaat er al een doel dat bij dit idee past? */
export const hasGoal = (idea: Idea, itemTexts: string[]) => itemTexts.some((t) => idea.match.test(t) || t.trim().toLowerCase() === idea.text.toLowerCase());
