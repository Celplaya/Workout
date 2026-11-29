/// <reference path="../pb_data/types.d.ts" />

// Some einddoel/trofee items can be done more than once (e.g. "iemand
// spreken") and should be checkable off again every time, each time
// awarding xp_value again — unlike a normal one-time einddoel/trofee, and
// unlike a "dagelijks" item they aren't gated to once per calendar day.
// repeatable opts an item into that behavior; completion_count tracks how
// many times it's been logged. See pb_hooks/xp.pb.js for the award logic.
migrate((app) => {
  const items = app.findCollectionByNameOrId("items");
  items.fields.add(new Field({
    name: "repeatable",
    type: "bool",
  }));
  items.fields.add(new Field({
    name: "completion_count",
    type: "number",
    required: false,
  }));
  app.save(items);
}, (app) => {
  const items = app.findCollectionByNameOrId("items");
  items.fields.removeByName("repeatable");
  items.fields.removeByName("completion_count");
  app.save(items);
});
