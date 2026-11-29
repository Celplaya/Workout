/// <reference path="../pb_data/types.d.ts" />

// Avondherinnering: elke 5 minuten kijken of het voor iemand tijd is. Eén
// melding per dag, en alleen als er nog iets open staat. Logica staat in
// reminder_lib.js (moet binnen elke callback geladen worden).

cronAdd("journey-reminder", "*/5 * * * *", () => {
  const lib = require(`${__hooks}/reminder_lib.js`);
  const now = lib.amsterdamNow();
  let list = [];
  try {
    list = $app.findRecordsByFilter("reminders", "enabled = true", "", 100, 0);
  } catch (_) {
    return; // collectie nog niet aangemaakt
  }
  for (const rec of list) {
    try {
      const time = rec.getString("time") || "20:00";
      if (now.hm < time || rec.getString("last_sent") === now.date) continue;
      const open = lib.openItems($app, rec.getString("user"));
      if (open.length) {
        const m = lib.compose(open);
        lib.send(rec, m.title, m.message);
      }
      rec.set("last_sent", now.date);
      $app.save(rec);
    } catch (err) {
      $app.logger().error("journey-reminder", "user", rec.getString("user"), "error", String(err));
    }
  }
});

// Testknop in Instellingen: stuurt meteen een melding met wat er nu open staat.
routerAdd(
  "POST",
  "/api/journey/reminder-test",
  (e) => {
    const lib = require(`${__hooks}/reminder_lib.js`);
    let rec;
    try {
      rec = $app.findFirstRecordByFilter("reminders", "user = {:u}", { u: e.auth.id });
    } catch (_) {
      throw new BadRequestError("Sla eerst je herinnering op.");
    }
    const open = lib.openItems($app, e.auth.id);
    const m = open.length ? lib.compose(open) : { title: "Alles af vandaag", message: "Niks meer open. Goed bezig." };
    try {
      lib.send(rec, "Test: " + m.title, m.message);
    } catch (err) {
      throw new BadRequestError(String(err.message || err));
    }
    return e.json(200, { open: open });
  },
  $apis.requireAuth("users"),
);
