/// <reference path="../pb_data/types.d.ts" />

// Maandrapport: datum waarop het laatst verstuurd is (pb_hooks/reminder.pb.js).

migrate(
  (app) => {
    const c = app.findCollectionByNameOrId("reminders");
    c.fields.add(new TextField({ name: "last_monthly", max: 10 }));
    app.save(c);
  },
  (app) => {
    const c = app.findCollectionByNameOrId("reminders");
    c.fields.removeByName("last_monthly");
    app.save(c);
  },
);
