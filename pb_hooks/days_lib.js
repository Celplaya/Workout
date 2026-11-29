/// <reference path="../pb_data/types.d.ts" />

// Welke dagen tellen niet mee voor een doel: vrije dagen / vakantie
// (rest_days) en, voor het doel "Training", de rustdagen uit je trainingsschema.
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
    for (const d of app.findRecordsByFilter("days", "user = {:u} && kind = 'rest'", "", 20, 0, { u: userId })) {
      restWeekdays.add(d.getInt("weekday"));
    }
  } catch (_) {}
  return (date, itemText) =>
    rest.has(date) || (itemText === TRAINING_GOAL && restWeekdays.has(time.weekdayOf(date)));
}

module.exports = { offDays, TRAINING_GOAL };
