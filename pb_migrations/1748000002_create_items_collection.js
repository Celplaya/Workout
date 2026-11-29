/// <reference path="../pb_data/types.d.ts" />

// Unified collection for daily goals, end goals ("einddoelen") and trophies.
// xp_value is written only by the pb_hooks/xp.pb.js hook — never trust a
// client-supplied value for it.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  const categories = app.findCollectionByNameOrId("categories");

  const items = new Collection({
    type: "base",
    name: "items",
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
        name: "category",
        type: "relation",
        required: true,
        collectionId: categories.id,
        cascadeDelete: false,
        maxSelect: 1,
      },
      {
        name: "text",
        type: "text",
        required: true,
        max: 200,
      },
      {
        name: "type",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["dagelijks", "einddoel", "trofee"],
      },
      {
        name: "difficulty",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["makkelijk", "gemiddeld", "moeilijk"],
      },
      {
        name: "xp_value",
        type: "number",
        required: false,
      },
      {
        name: "completed",
        type: "bool",
      },
      {
        name: "completed_at",
        type: "date",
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

  app.save(items);
}, (app) => {
  const items = app.findCollectionByNameOrId("items");
  app.delete(items);
});
