/// <reference path="../pb_data/types.d.ts" />

// Avondherinnering, dagboek-herinnering en weekoverzicht: elke 5 minuten kijken
// of het voor iemand tijd is. Herinnering: één melding per dag, alleen als er
// nog iets open staat en het geen vrije dag is. Dagboek: één melding (standaard
// 21:30) als je die dag nog niets schreef. Weekoverzicht: zondag, zelfde tijd
// als de herinnering.
// Logica staat in reminder_lib.js (moet binnen elke callback geladen worden).

cronAdd("journey-reminder", "*/5 * * * *", () => {
  const lib = require(`${__hooks}/reminder_lib.js`);
  const time = require(`${__hooks}/time_lib.js`);
  const now = time.nl(0);
  let list = [];
  try {
    list = $app.findRecordsByFilter("reminders", "enabled = true || journal_enabled = true", "", 100, 0);
  } catch (_) {
    return; // collectie nog niet aangemaakt
  }
  for (const rec of list) {
    const user = rec.getString("user");
    try {
      const jAt = rec.getString("journal_time") || "21:30";
      if (rec.getBool("journal_enabled") && now.hm >= jAt && rec.getString("last_journal") !== now.date) {
        if (!lib.wroteJournal($app, user, now.date)) {
          const m = lib.composeJournal(now.date);
          lib.send(rec, m.title, m.message, ["notebook"], "#/journal");
        }
        rec.set("last_journal", now.date);
        $app.save(rec);
      }
    } catch (err) {
      $app.logger().error("journey-reminder journal", "user", user, "error", String(err));
    }
    if (!rec.getBool("enabled")) continue;
    const at = rec.getString("time") || "20:00";
    if (now.hm < at) continue;
    try {
      if (rec.getString("last_sent") !== now.date) {
        if (!lib.isRestDay($app, user, now.date)) {
          const open = lib.openItems($app, user);
          if (open.length) {
            const m = lib.compose(open);
            lib.send(rec, m.title, m.message);
          }
        }
        rec.set("last_sent", now.date);
        $app.save(rec);
      }
      // Maandrapport: op de 1e, over de maand ervoor.
      if (now.date.slice(8, 10) === "01" && rec.getString("last_monthly") !== now.date) {
        const r = lib.monthReport($app, user, lib.prevMonth(now.date.slice(0, 7)));
        if (r) {
          const m = lib.composeMonth(r);
          lib.send(rec, m.title, m.message, ["calendar"], "#/month/" + r.month);
        }
        rec.set("last_monthly", now.date);
        $app.save(rec);
      }
      if (now.weekday === 7 && rec.getString("last_weekly") !== now.date) {
        const m = lib.composeWeek(lib.weekSummary($app, user, now.date));
        lib.send(rec, m.title, m.message, ["bar_chart"]);
        rec.set("last_weekly", now.date);
        $app.save(rec);
      }
    } catch (err) {
      $app.logger().error("journey-reminder", "user", user, "error", String(err));
    }
  }
});

// Testknop in Instellingen: stuurt meteen een melding met wat er nu open staat,
// (body.week = true) het weekoverzicht van de afgelopen 7 dagen, of
// (body.journal = true) de dagboek-herinnering.
routerAdd(
  "POST",
  "/api/journey/reminder-test",
  (e) => {
    const lib = require(`${__hooks}/reminder_lib.js`);
    const body = e.requestInfo().body || {};
    let rec;
    try {
      rec = $app.findFirstRecordByFilter("reminders", "user = {:u}", { u: e.auth.id });
    } catch (_) {
      throw new BadRequestError("Sla eerst je herinnering op.");
    }
    try {
      if (body.journal) {
        const time = require(`${__hooks}/time_lib.js`);
        const m = lib.composeJournal(time.nl(0).date);
        lib.send(rec, "Test: " + m.title, m.message, ["notebook"], "#/journal");
        return e.json(200, { journal: true });
      }
      if (body.week) {
        const w = lib.weekSummary($app, e.auth.id);
        const m = lib.composeWeek(w);
        lib.send(rec, "Test: " + m.title, m.message, ["bar_chart"]);
        return e.json(200, { week: w });
      }
      const open = lib.openItems($app, e.auth.id);
      const m = open.length ? lib.compose(open) : { title: "Alles af vandaag", message: "Niks meer open. Goed bezig." };
      lib.send(rec, "Test: " + m.title, m.message);
      return e.json(200, { open: open });
    } catch (err) {
      throw new BadRequestError(String(err.message || err));
    }
  },
  $apis.requireAuth("users"),
);

// Maandrapport voor de app: GET /api/journey/month?m=YYYY-MM (standaard deze maand).
routerAdd(
  "GET",
  "/api/journey/month",
  (e) => {
    const lib = require(`${__hooks}/reminder_lib.js`);
    const time = require(`${__hooks}/time_lib.js`);
    let m = String(e.request.url.query().get("m") || "");
    if (!/^\d{4}-\d{2}$/.test(m)) m = time.nl(0).date.slice(0, 7);
    const r = lib.monthReport($app, e.auth.id, m);
    if (!r) throw new BadRequestError("Die maand is nog niet begonnen.");
    return e.json(200, r);
  },
  $apis.requireAuth("users"),
);

// Testknop: maandrapport van vorige maand nu sturen.
routerAdd(
  "POST",
  "/api/journey/month-test",
  (e) => {
    const lib = require(`${__hooks}/reminder_lib.js`);
    const time = require(`${__hooks}/time_lib.js`);
    let rec;
    try {
      rec = $app.findFirstRecordByFilter("reminders", "user = {:u}", { u: e.auth.id });
    } catch (_) {
      throw new BadRequestError("Sla eerst je herinnering op.");
    }
    const r = lib.monthReport($app, e.auth.id, lib.prevMonth(time.nl(0).date.slice(0, 7)));
    const msg = lib.composeMonth(r);
    try {
      lib.send(rec, "Test: " + msg.title, msg.message, ["calendar"], "#/month/" + r.month);
    } catch (err) {
      throw new BadRequestError(String(err.message || err));
    }
    return e.json(200, r);
  },
  $apis.requireAuth("users"),
);
