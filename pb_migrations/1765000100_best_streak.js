/// <reference path="../pb_data/types.d.ts" />

// Records: langste reeks ooit per dagelijks doel (pb_hooks/xp.pb.js houdt hem
// bij). De afvinkhistorie is te kort om terug te rekenen, dus we starten bij de
// huidige reeks. best_streak_prev = record van vóór vandaag (voor ongedaan maken).

migrate(
  (app) => {
    const c = app.findCollectionByNameOrId("items");
    c.fields.add(new NumberField({ name: "best_streak", min: 0 }));
    c.fields.add(new NumberField({ name: "best_streak_prev", min: 0 }));
    app.save(c);
    for (const r of app.findRecordsByFilter("items", "type = 'dagelijks'", "", 0, 0)) {
      r.set("best_streak", r.getInt("streak_count"));
      r.set("best_streak_prev", 0);
      app.unsafeWithoutHooks().save(r);
    }
  },
  (app) => {
    const c = app.findCollectionByNameOrId("items");
    c.fields.removeByName("best_streak");
    c.fields.removeByName("best_streak_prev");
    app.save(c);
  },
);
