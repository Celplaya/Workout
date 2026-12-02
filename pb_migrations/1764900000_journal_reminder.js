/// <reference path="../pb_data/types.d.ts" />

// Dagboek-herinnering: 's avonds één melding als je die dag nog niets in je
// dagboek hebt geschreven (pb_hooks/reminder.pb.js).

migrate(
  (app) => {
    const c = app.findCollectionByNameOrId("reminders");
    c.fields.add(new BoolField({ name: "journal_enabled" }));
    c.fields.add(new TextField({ name: "journal_time", max: 5 }));
    c.fields.add(new TextField({ name: "last_journal", max: 10 }));
    app.save(c);
    // Bestaande herinneringen: dagboek-herinnering meteen aan, om 21:30.
    for (const r of app.findAllRecords("reminders")) {
      r.set("journal_enabled", true);
      r.set("journal_time", "21:30");
      app.unsafeWithoutHooks().save(r);
    }
  },
  (app) => {
    const c = app.findCollectionByNameOrId("reminders");
    for (const n of ["journal_enabled", "journal_time", "last_journal"]) c.fields.removeByName(n);
    app.save(c);
  },
);
