/// <reference path="../pb_data/types.d.ts" />

// Strengere journey: wie een dagelijks doel een dag laat liggen, verliest de
// XP die het had opgeleverd (nooit onder 0 per doel) en zijn reeks.
// Laden binnen een callback: require(`${__hooks}/strict_lib.js`).
//
// Dagen in Nederlandse tijd (time_lib.js). Een doel dat pas op of na de
// gemiste dag is aangemaakt telt niet mee, en vrije dagen / schema-rustdagen
// (voor "Training") ook niet (days_lib.js).

// Eerste dag die meetelt: dagen vóór de invoering worden niet bestraft.
const START = "2026-11-30";

function localDate(offsetDays) {
  return require(`${__hooks}/time_lib.js`).nl(offsetDays || 0).date;
}

function newId() {
  return $security.randomStringWithAlphabet(15, "abcdefghijklmnopqrstuvwxyz0123456789");
}

/** Controleert de dag `day` (standaard gisteren). Geeft het aantal nieuwe straffen terug. */
function run(app, day) {
  day = day || localDate(-1);
  if (day < START) return 0;
  const today = localDate(0);
  const days = require(`${__hooks}/days_lib.js`);
  const offByUser = {};
  const db = app.unsafeWithoutHooks(); // anders rekent xp.pb.js alles opnieuw uit
  const items = app.findRecordsByFilter("items", "type = 'dagelijks'", "", 2000, 0);
  const penalties = db.findCollectionByNameOrId("penalties");
  let count = 0;

  for (const it of items) {
    const created = toString(it.get("created")).slice(0, 10);
    if (!created || created >= day) continue; // bestond die dag nog niet (helemaal)
    const last = it.getString("last_completed_date");
    if (last === day || last === today) continue; // gedaan
    const owner = it.getString("owner");
    offByUser[owner] = offByUser[owner] || days.offDays(app, owner);
    if (offByUser[owner](day, it.getString("text"))) continue; // vrije dag of rustdag

    try {
      app.findFirstRecordByFilter("penalties", "item_id = {:i} && date = {:d}", { i: it.id, d: day });
      continue; // al bestraft
    } catch (_) {}

    const xpValue = it.getInt("xp_value");
    const total = it.getInt("total_xp_earned");
    const lost = Math.min(xpValue, Math.max(0, total));
    const streak = it.getInt("streak_count");

    it.set("total_xp_earned", total - lost);
    it.set("streak_count", 0);
    db.save(it);

    const p = new Record(penalties);
    p.set("id", newId());
    p.set("user", owner);
    p.set("date", day);
    p.set("item_id", it.id);
    p.set("text", it.getString("text"));
    p.set("xp", lost);
    p.set("streak_lost", streak);
    p.setRaw("created", new DateTime().string());
    db.save(p);
    count++;
  }
  return count;
}

module.exports = { run, localDate };
