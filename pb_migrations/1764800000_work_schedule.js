/// <reference path="../pb_data/types.d.ts" />

// Werkrooster, om gebeden die in een dienst vallen niet als gemist te tellen
// (zie web/src/lib/prayer-windows.ts en pb_hooks/days_lib.js).
// Eén record per gebruiker: shifts = [{ weekday: 1-7, start: "HH:MM", end: "HH:MM" }].

migrate(
  (app) => {
    const USER = "user = @request.auth.id";
    app.save(
      new Collection({
        type: "base",
        name: "work_schedule",
        listRule: USER,
        viewRule: USER,
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
        updateRule: USER + " && (@request.body.user:isset = false || @request.body.user = @request.auth.id)",
        deleteRule: USER,
        fields: [
          { name: "user", type: "relation", required: true, collectionId: "_pb_users_auth_", maxSelect: 1, cascadeDelete: true },
          { name: "shifts", type: "json", maxSize: 20000 },
          // Minuten die je minimaal vóór of na je dienst nodig hebt om te bidden.
          { name: "margin", type: "number", min: 0, max: 120 },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_work_schedule_user ON work_schedule (user)"],
      }),
    );
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId("work_schedule"));
    } catch (_) {}
  },
);
