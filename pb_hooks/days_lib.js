/// <reference path="../pb_data/types.d.ts" />

// Welke dagen tellen niet mee voor een doel: vrije dagen / vakantie
// (rest_days), voor het doel "Training" de rustdagen uit je trainingsschema,
// en voor gebedsdoelen ("Sabah namaz" enz.) de gebeden die helemaal in een
// werkdienst vallen (work_schedule, berekend door prayer_lib.js).
// Gebruikt door xp.pb.js (reeks loopt door over zulke dagen), strict_lib.js
// (geen straf) en de weekoverzicht-melding.
// Laden binnen een callback: require(`${__hooks}/days_lib.js`).

const TRAINING_GOAL = "Training";

/**
 * Geeft een functie (date, itemText) => true als die dag voor dat doel niet
 * meetelt. Leest de gegevens één keer per aanroep.
 */
function offDays(app, userId) {
  const time = require(`${__hooks}/time_lib.js`);
  const rest = new Set();
  try {
    const since = time.nl(-400).date;
    for (const r of app.findRecordsByFilter("rest_days", "user = {:u} && date >= {:d}", "", 1000, 0, { u: userId, d: since })) {
      rest.add(r.getString("date"));
    }
  } catch (_) {}
  const restWeekdays = new Set();
  try {
    // Rustdag: soort "rest", of een naam die met "Rust" begint ("Rust · mobility optioneel").
    for (const d of app.findRecordsByFilter("days", "user = {:u}", "", 20, 0, { u: userId })) {
      if (d.getString("kind") === "rest" || /^\s*rust\b/i.test(d.getString("name"))) restWeekdays.add(d.getInt("weekday"));
    }
  } catch (_) {}
  let shifts = [];
  let margin = 15;
  try {
    const ws = app.findFirstRecordByFilter("work_schedule", "user = {:u}", { u: userId });
    const raw = toString(ws.get("shifts"));
    shifts = raw ? JSON.parse(raw) || [] : [];
    margin = ws.getInt("margin");
  } catch (_) {}
  const prayer = shifts.length ? require(`${__hooks}/prayer_lib.js`) : null;
  return (date, itemText) =>
    rest.has(date) ||
    (itemText === TRAINING_GOAL && restWeekdays.has(time.weekdayOf(date))) ||
    (!!prayer && prayer.excusedByWork(date, itemText, shifts, margin));
}

module.exports = { offDays, TRAINING_GOAL };
