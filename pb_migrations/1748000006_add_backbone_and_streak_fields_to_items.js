/// <reference path="../pb_data/types.d.ts" />

// Supports the "Doelen" page's backbone/track view (see App.tsx TracksSection):
//   - streak_count: how many consecutive days a "dagelijks" item has been
//     completed. Bumped/reset by pb_hooks/xp.pb.js on each fresh daily
//     completion — never trust a client-supplied value for it.
//   - linked_trophy: an einddoel "trede" (step) can point at a "trofee"
//     item it's a step toward. All tredes sharing the same linked_trophy,
//     ordered by step_order, form that trophy's backbone. A trede with no
//     linked_trophy sits in the category's "los" (unordered) block instead.
//   - step_order: this trede's position within its backbone (ascending).
//   - track_label: optional left-hand row label for a trofee that anchors
//     a backbone (e.g. "Nederlands" for a language-learning trofee), used
//     when a category has several parallel backbones side by side.
// A trofee's own `completed`/`total_xp_earned` are set automatically by
// the hook once every trede linked to it is done — never toggled by the
// user directly (see the cascade logic in pb_hooks/xp.pb.js).
migrate((app) => {
  const items = app.findCollectionByNameOrId("items");
  items.fields.add(new Field({
    name: "streak_count",
    type: "number",
    required: false,
  }));
  items.fields.add(new Field({
    name: "linked_trophy",
    type: "relation",
    required: false,
    collectionId: items.id,
    cascadeDelete: false,
    maxSelect: 1,
  }));
  items.fields.add(new Field({
    name: "step_order",
    type: "number",
    required: false,
  }));
  items.fields.add(new Field({
    name: "track_label",
    type: "text",
    required: false,
    max: 40,
  }));
  app.save(items);
}, (app) => {
  const items = app.findCollectionByNameOrId("items");
  items.fields.removeByName("streak_count");
  items.fields.removeByName("linked_trophy");
  items.fields.removeByName("step_order");
  items.fields.removeByName("track_label");
  app.save(items);
});
