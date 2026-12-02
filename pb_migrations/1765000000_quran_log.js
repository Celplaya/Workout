/// <reference path="../pb_data/types.d.ts" />

// Koran-voortgang: per dag hoeveel verzen je in totaal gelezen had, om je
// leestempo en een verwachte einddatum uit te rekenen (QuranReader).

migrate(
  (app) => {
    const c = app.findCollectionByNameOrId("quran_progress");
    c.fields.add(new JSONField({ name: "log", maxSize: 200000 }));
    app.save(c);
  },
  (app) => {
    const c = app.findCollectionByNameOrId("quran_progress");
    c.fields.removeByName("log");
    app.save(c);
  },
);
