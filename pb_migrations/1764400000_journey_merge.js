/// <reference path="../pb_data/types.d.ts" />

// Eén app: journey en Wortschatz draaien nu op deze PocketBase.
//   journey_state  journey's dagboek/stemming-blob (was `user_state` op :8091)
//   words_state    Wortschatz' voortgang-blob    (was `user_state` op :8090)
//   learn_log      de dagelijkse les in de tab Leren (één record per dag)
// `categories` en `items` (doelen, XP) komen uit journey's eigen migraties.

migrate(
  (app) => {
    const OWNER = "owner = @request.auth.id";
    const blob = (name) =>
      new Collection({
        type: "base",
        name,
        listRule: OWNER,
        viewRule: OWNER,
        createRule: '@request.auth.id != "" && @request.body.owner = @request.auth.id',
        updateRule: OWNER + " && (@request.body.owner:isset = false || @request.body.owner = @request.auth.id)",
        deleteRule: OWNER,
        fields: [
          { name: "owner", type: "relation", required: true, collectionId: "_pb_users_auth_", maxSelect: 1, cascadeDelete: true },
          { name: "data", type: "json", maxSize: 20 * 1024 * 1024 },
          { name: "created", type: "autodate", onCreate: true, onUpdate: false },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: [`CREATE UNIQUE INDEX idx_${name}_owner ON ${name} (owner)`],
      });
    app.save(blob("journey_state"));
    app.save(blob("words_state"));

    const USER = "user = @request.auth.id";
    app.save(
      new Collection({
        type: "base",
        name: "learn_log",
        listRule: USER,
        viewRule: USER,
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
        updateRule: USER + " && (@request.body.user:isset = false || @request.body.user = @request.auth.id)",
        deleteRule: USER,
        fields: [
          { name: "user", type: "relation", required: true, collectionId: "_pb_users_auth_", maxSelect: 1, cascadeDelete: true },
          { name: "date", type: "text", max: 10 },
          { name: "verse", type: "text", max: 20 },
          { name: "hadith", type: "text", max: 40 },
          { name: "read_at", type: "number" },
          { name: "quiz_date", type: "text", max: 10 },
          { name: "quiz_ok", type: "bool" },
        ],
        indexes: ["CREATE INDEX idx_learn_log_user_date ON learn_log (user, date)"],
      }),
    );
  },
  (app) => {
    for (const name of ["journey_state", "words_state", "learn_log"]) {
      try {
        app.delete(app.findCollectionByNameOrId(name));
      } catch (_) {}
    }
  },
);
