/// <reference path="../pb_data/types.d.ts" />

// Nederlandse tijd voor alle hooks (de server draait in UTC). Zonder
// tijdzone-database: zomertijd loopt van de laatste zondag van maart 01:00 UTC
// tot de laatste zondag van oktober 01:00 UTC.
// Laden binnen een callback: require(`${__hooks}/time_lib.js`).

function offsetHours(t) {
  const y = new Date(t).getUTCFullYear();
  const lastSunday = (month) => {
    const d = new Date(Date.UTC(y, month + 1, 0, 1, 0, 0)); // laatste dag, 01:00 UTC
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d.getTime();
  };
  return t >= lastSunday(2) && t < lastSunday(9) ? 2 : 1;
}

const pad = (n) => String(n).padStart(2, "0");

/**
 * Nederlandse datum en tijd. offsetDays verschuift in kalenderdagen
 * (-1 = gisteren), los van zomer-/wintertijd.
 */
function nl(offsetDays, now) {
  const t = (now || new Date()).getTime();
  const local = new Date(t + offsetHours(t) * 3600 * 1000);
  if (offsetDays) local.setUTCDate(local.getUTCDate() + offsetDays);
  return {
    date: `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`,
    hm: `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`,
    // 1 = maandag … 7 = zondag (zoals de trainingsapp)
    weekday: ((local.getUTCDay() + 6) % 7) + 1,
  };
}

/** Kalenderdag vóór `date` ("YYYY-MM-DD"). */
function prevDate(date) {
  const [y, m, d] = date.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d - 1));
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
}

/** Weekdag (1 = ma … 7 = zo) van een "YYYY-MM-DD". */
function weekdayOf(date) {
  const [y, m, d] = date.split("-").map(Number);
  return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1;
}

module.exports = { nl, prevDate, weekdayOf };
