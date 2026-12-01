// Werkrooster: welke gebeden kon je door je dienst niet bidden?
// Eén record per gebruiker in `work_schedule`. Een kopie staat in localStorage,
// zodat de app het ook offline weet. De server rekent met dezelfde code
// (prayer-windows.ts → pb_hooks/prayer_lib.js) voor straffen en reeksen.

import { pb, userId } from './pb';
import { DEFAULT_MARGIN, excusedByWork, excusedPrayers, type PrayerKey, type Shift } from './prayer-windows';

interface WorkRec {
  id: string;
  user: string;
  shifts: Shift[] | null;
  margin: number;
}

const KEY = 'work_schedule';

function cached(): { id: string; shifts: Shift[]; margin: number } {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (c && Array.isArray(c.shifts)) return c;
  } catch {}
  return { id: '', shifts: [], margin: DEFAULT_MARGIN };
}

export const work = $state(cached());

let loading: Promise<void> | null = null;

export function loadWork(): Promise<void> {
  loading ??= pb
    .collection('work_schedule')
    .getFullList<WorkRec>({ filter: pb.filter('user = {:u}', { u: userId() }) })
    .then((list) => {
      const r = list[0];
      work.id = r?.id ?? '';
      work.shifts = r?.shifts ?? [];
      work.margin = r ? r.margin : DEFAULT_MARGIN;
      localStorage.setItem(KEY, JSON.stringify(work));
    })
    .catch(() => {
      loading = null; // offline of nog geen migratie: cache houden, later opnieuw
    });
  return loading;
}

export async function saveWork(shifts: Shift[], margin: number): Promise<void> {
  const body = { user: userId(), shifts, margin };
  const rec = work.id
    ? await pb.collection('work_schedule').update<WorkRec>(work.id, body)
    : await pb.collection('work_schedule').create<WorkRec>(body);
  work.id = rec.id;
  work.shifts = rec.shifts ?? [];
  work.margin = rec.margin;
  localStorage.setItem(KEY, JSON.stringify(work));
}

/** Telt dit doel vandaag (`date`) niet mee omdat het gebed in je dienst valt? */
export const excusedItem = (date: string, text: string) => excusedByWork(date, text, work.shifts, work.margin);

export const excusedOn = (date: string): Set<PrayerKey> => excusedPrayers(date, work.shifts, work.margin);
