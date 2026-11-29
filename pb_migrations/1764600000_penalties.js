/// <reference path="../pb_data/types.d.ts" />

// Strengere journey: per gemist dagelijks doel één record met de XP die het
// kostte. pb_hooks/strict.pb.js maakt ze aan; de app toont ze op Vandaag.

migrate(
  (app) => {
    const USER = "user = @request.auth.id";
    app.save(
      new Collection({
        type: "base",
        name: "penalties",
        listRule: USER,
        viewRule: USER,
        // Alleen de server maakt ze aan.
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "relation", required: true, collectionId: "_pb_users_auth_", maxSelect: 1, cascadeDelete: true },
          // De gemiste dag, YYYY-MM-DD in UTC (zoals journey zijn dagen telt).
          { name: "date", type: "text", max: 10 },
          { name: "item_id", type: "text", max: 15 },
          { name: "text", type: "text", max: 300 },
          // XP die echt is afgetrokken (nooit onder 0 per doel).
          { name: "xp", type: "number" },
          // Reeks die verloren ging.
          { name: "streak_lost", type: "number" },
          { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_penalties_item_date ON penalties (item_id, date)",
          "CREATE INDEX idx_penalties_user_date ON penalties (user, date)",
        ],
      }),
    );
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId("penalties"));
    } catch (_) {}
  },
);
