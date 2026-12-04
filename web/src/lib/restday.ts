// Is een dag uit je trainingsschema een rustdag? Soort "Rust", of een naam die
// met "Rust" begint (bijv. "Rust · mobility optioneel" met optionele oefeningen).
// Zelfde regel op de server: pb_hooks/days_lib.js.

export const TRAINING_GOAL = 'Training';

export const isRestPlan = (d: { kind: string; name: string } | null | undefined): boolean =>
  !!d && (d.kind === 'rest' || /^\s*rust\b/i.test(d.name));
