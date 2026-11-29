/// <reference path="../pb_data/types.d.ts" />

// Daily goals ("dagelijks") reset every day so they can be checked off again,
// but xp_value alone can't represent XP earned over time since it's
// recomputed from type+difficulty rather than accumulated. total_xp_earned
// is the running total the pb_hooks/xp.pb.js hook adds to on every fresh
// completion (and subtracts from on an undo) — it's what the frontend now
// sums for a user's total XP, instead of summing xp_value of `completed`
// items (which only ever reflected the latest completion, not history).
migrate((app) => {
  const items = app.findCollectionByNameOrId("items");
  items.fields.add(new Field({
    name: "total_xp_earned",
    type: "number",
    required: false,
  }));
  app.save(items);

  // Best-effort backfill so upgrading doesn't zero out XP already earned by
  // items that were completed before this migration ran. A failure here
  // must not block the field migration above from applying.
  try {
    const records = app.findRecordsByFilter("items", "completed = true", "", 500, 0);
    for (const record of records) {
      record.set("total_xp_earned", record.get("xp_value") || 0);
      app.save(record);
    }
  } catch (_err) {
    // Ignore — worst case a handful of already-completed items show 0 XP
    // until they're toggled again.
  }
}, (app) => {
  const items = app.findCollectionByNameOrId("items");
  items.fields.removeByName("total_xp_earned");
  app.save(items);
});
