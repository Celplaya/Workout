/// <reference path="../pb_data/types.d.ts" />

// Per-user, manageable categories for goals and trophies (e.g. Gezondheid,
// Werk, Leren, Financieel) — replaces the old hardcoded category list.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");

  const categories = new Collection({
    type: "base",
    name: "categories",
    fields: [
      {
        name: "owner",
        type: "relation",
        required: true,
        collectionId: users.id,
        cascadeDelete: true,
        maxSelect: 1,
      },
      {
        name: "name",
        type: "text",
        required: true,
        max: 60,
      },
      {
        name: "icon",
        type: "text",
        max: 8,
      },
      {
        name: "created",
        type: "autodate",
        onCreate: true,
      },
      {
        name: "updated",
        type: "autodate",
        onCreate: true,
        onUpdate: true,
      },
    ],
    listRule: "owner = @request.auth.id",
    viewRule: "owner = @request.auth.id",
    createRule: "owner = @request.auth.id",
    updateRule: "owner = @request.auth.id",
    deleteRule: "owner = @request.auth.id",
  });

  app.save(categories);
}, (app) => {
  const categories = app.findCollectionByNameOrId("categories");
  app.delete(categories);
});
