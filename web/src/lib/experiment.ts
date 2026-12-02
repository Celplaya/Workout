// 7-dagen-experiment: één ding een week testen ("geen telefoon na 22:00").
// Elke dag afvinken; na 7 dagen kies je: houden (wordt een vast dagelijks doel),
// aanpassen (nieuw experiment met andere tekst) of stoppen.
// Opslag: journey_state.data.experiments (geschiedenis blijft bewaard).

import { addDays, isoDate, parseDate } from './dates';
import type { JourneyData } from './journal';

export const EXPERIMENT_DAYS = 7;

export interface Experiment {
  id: string;
  text: string;
  start: string;
  checks: Record<string, boolean>;
  status: 'active' | 'kept' | 'adjusted' | 'stopped';
  end?: string;
}
export interface ExperimentData {
  experiments?: Experiment[];
}

export const activeExperiment = (d: ExperimentData | null | undefined) => d?.experiments?.find((e) => e.status === 'active') ?? null;

/** Dag 1–7 van het experiment (8+ = voorbij, tijd om te kiezen). */
export function dayOf(e: Experiment, today: string): number {
  return Math.round((parseDate(today).getTime() - parseDate(e.start).getTime()) / 86_400_000) + 1;
}

/** De 7 dagen met of je het gedaan hebt (null = nog niet aan de beurt). */
export function week(e: Experiment, today: string): { date: string; done: boolean | null }[] {
  return Array.from({ length: EXPERIMENT_DAYS }, (_, i) => {
    const date = isoDate(addDays(parseDate(e.start), i));
    return { date, done: date > today ? null : !!e.checks[date] };
  });
}

export const score = (e: Experiment) => week(e, '9999-12-31').filter((d) => d.done).length;

/** Kiezen mag op dag 7 (na afvinken) of later. */
export const verdictDue = (e: Experiment, today: string) => dayOf(e, today) > EXPERIMENT_DAYS || (dayOf(e, today) === EXPERIMENT_DAYS && !!e.checks[today]);

const list = (d: JourneyData) => ((d as JourneyData & ExperimentData).experiments ?? []).slice(-30);

export function startExperiment(d: JourneyData, text: string, today: string, id: string): JourneyData & ExperimentData {
  const rest = list(d).map((e) => (e.status === 'active' ? { ...e, status: 'stopped' as const, end: today } : e));
  return { ...d, experiments: [...rest, { id, text: text.trim(), start: today, checks: {}, status: 'active' }] };
}

export function toggleToday(d: JourneyData, id: string, today: string): JourneyData & ExperimentData {
  return {
    ...d,
    experiments: list(d).map((e) => (e.id === id ? { ...e, checks: { ...e.checks, [today]: !e.checks[today] } } : e)),
  };
}

export function finish(d: JourneyData, id: string, status: 'kept' | 'adjusted' | 'stopped', today: string): JourneyData & ExperimentData {
  return { ...d, experiments: list(d).map((e) => (e.id === id ? { ...e, status, end: today } : e)) };
}
