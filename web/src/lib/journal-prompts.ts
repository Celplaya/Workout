// Dagvragen voor het dagboek. Los bestand, zodat de server (avondherinnering)
// precies dezelfde vraag van de dag stuurt: gebundeld naar pb_hooks/journal_lib.js.

export const PROMPTS = [
  'Waar moest je vandaag om glimlachen?',
  'Waar ben je nu dankbaar voor?',
  'Wat was vandaag lastig, en wat heb je ervan geleerd?',
  'Beschrijf één kleine overwinning van vandaag.',
  'Wat zou je vandaag anders doen?',
  'Waar kijk je morgen naar uit?',
  'Hoe voel je je nu echt?',
  'Wat heb je vandaag voor iemand anders gedaan?',
  'Wat bracht je vandaag dichter bij je grote doel?',
];

export function promptFor(date: string): string {
  let h = 0;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return PROMPTS[h % PROMPTS.length];
}
