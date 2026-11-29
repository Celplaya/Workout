/// <reference path="../pb_data/types.d.ts" />

// - rest_days:   vrije dagen en vakantie (geen straf, reeks loopt door)
// - completions: historie van afgevinkte doelen, voor het weekoverzicht
// - reminders.last_weekly: datum van het laatst verstuurde weekoverzicht
// - automatische PocketBase-backups: elke nacht 03:00 (servertijd, UTC), 14 bewaren

migrate(
  (app) => {
    const USER = "user = @request.auth.id";
    const userField = { name: "user", type: "relation", required: true, collectionId: "_pb_users_auth_", maxSelect: 1, cascadeDelete: true };

    app.save(
      new Collection({
        type: "base",
        name: "rest_days",
        listRule: USER,
        viewRule: USER,
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
        updateRule: USER + " && (@request.body.user:isset = false || @request.body.user = @request.auth.id)",
        deleteRule: USER,
        fields: [
          userField,
          { name: "date", type: "text", max: 10, pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
          { name: "reason", type: "text", max: 100 },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_rest_days_user_date ON rest_days (user, date)"],
      }),
    );

    app.save(
      new Collection({
        type: "base",
        name: "completions",
        listRule: USER,
        viewRule: USER,
        createRule: null, // alleen de server (xp.pb.js)
        updateRule: null,
        deleteRule: null,
        fields: [
          userField,
          { name: "item_id", type: "text", max: 15 },
          { name: "text", type: "text", max: 300 },
          { name: "type", type: "text", max: 20 },
          { name: "date", type: "text", max: 10 },
          { name: "xp", type: "number" },
          { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        ],
        indexes: [
          "CREATE INDEX idx_completions_user_date ON completions (user, date)",
          "CREATE INDEX idx_completions_item ON completions (item_id)",
        ],
      }),
    );

    const reminders = app.findCollectionByNameOrId("reminders");
    reminders.fields.add(new TextField({ name: "last_weekly", max: 10 }));
    app.save(reminders);

    const settings = app.settings();
    if (!settings.backups.cron) {
      settings.backups.cron = "0 3 * * *";
      settings.backups.cronMaxKeep = 14;
      app.save(settings);
    }
  },
  (app) => {
    for (const name of ["rest_days", "completions"]) {
      try {
        app.delete(app.findCollectionByNameOrId(name));
      } catch (_) {}
    }
    try {
      const reminders = app.findCollectionByNameOrId("reminders");
      reminders.fields.removeByName("last_weekly");
      app.save(reminders);
    } catch (_) {}
  },
);
