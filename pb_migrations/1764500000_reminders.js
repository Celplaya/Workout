/// <reference path="../pb_data/types.d.ts" />

// Avondherinnering via ntfy: één record per gebruiker met tijd en ntfy-adres.
// pb_hooks/reminder.pb.js kijkt elke 5 minuten of het tijd is.

migrate(
  (app) => {
    const USER = "user = @request.auth.id";
    app.save(
      new Collection({
        type: "base",
        name: "reminders",
        listRule: USER,
        viewRule: USER,
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
        updateRule: USER + " && (@request.body.user:isset = false || @request.body.user = @request.auth.id)",
        deleteRule: USER,
        fields: [
          { name: "user", type: "relation", required: true, collectionId: "_pb_users_auth_", maxSelect: 1, cascadeDelete: true },
          { name: "enabled", type: "bool" },
          // Lokale tijd in Nederland, "HH:MM".
          { name: "time", type: "text", max: 5, pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$" },
          // Bijv. http://192.168.1.3:8080 (zoals de PocketBase-container hem bereikt).
          { name: "ntfy_url", type: "url" },
          { name: "topic", type: "text", max: 64, pattern: "^[A-Za-z0-9_-]*$" },
          // Alleen nodig als ntfy toegangsbeheer heeft (tk_…).
          { name: "token", type: "text", max: 100 },
          // Adres van de app, voor de knop in de melding.
          { name: "app_url", type: "url" },
          // Lokale datum van de laatst verstuurde herinnering.
          { name: "last_sent", type: "text", max: 10 },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_reminders_user ON reminders (user)"],
      }),
    );
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId("reminders"));
    } catch (_) {}
  },
);
