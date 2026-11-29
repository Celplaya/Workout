/// <reference path="../pb_data/types.d.ts" />

// Leeswijzer voor "Koran lezen" in de tab Leren: waar je gebleven bent.

migrate(
  (app) => {
    const USER = "user = @request.auth.id";
    app.save(
      new Collection({
        type: "base",
        name: "quran_progress",
        listRule: USER,
        viewRule: USER,
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
        updateRule: USER + " && (@request.body.user:isset = false || @request.body.user = @request.auth.id)",
        deleteRule: USER,
        fields: [
          { name: "user", type: "relation", required: true, collectionId: "_pb_users_auth_", maxSelect: 1, cascadeDelete: true },
          // Eerstvolgende vers dat je nog moet lezen.
          { name: "surah", type: "number", min: 1, max: 114 },
          { name: "ayah", type: "number", min: 1 },
          { name: "updated_at", type: "number" },
        ],
      }),
    );
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId("quran_progress"));
    } catch (_) {}
  },
);
