/// <reference path="../pb_data/types.d.ts" />

// Tracking "is this dagelijks item done today" by parsing completed_at (a
// PocketBase DateTime value) with JS `new Date(...)` turned out to throw
// ("RangeError: Invalid time value at toISOString") in production — the
// DateTime value doesn't coerce cleanly that way. last_completed_date sides
// steps that entirely: it's a plain "YYYY-MM-DD" string the hook writes and
// compares directly, no Date parsing involved.
migrate((app) => {
  const items = app.findCollectionByNameOrId("items");
  items.fields.add(new Field({
    name: "last_completed_date",
    type: "text",
    required: false,
    max: 10,
  }));
  app.save(items);
}, (app) => {
  const items = app.findCollectionByNameOrId("items");
  items.fields.removeByName("last_completed_date");
  app.save(items);
});
