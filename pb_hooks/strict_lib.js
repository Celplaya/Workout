/// <reference path="../pb_data/types.d.ts" />

// Strengere journey: wie een dagelijks doel een dag laat liggen, verliest de
// XP die het had opgeleverd (nooit onder 0 per doel) en zijn reeks.
// Laden binnen een callback: require(`${__hooks}/strict_lib.js`).
//
// Journey telt dagen in UTC (zie xp.pb.js), dus wij ook. Een doel dat pas op
// of na de gemiste dag is aangemaakt, telt niet mee.

// Eerste dag die meetelt: dagen vóór de invoering worden niet bestraft.
const START = "2026-11-30";

function utcDate(offsetDays) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + (offsetDays || 0));
  return d.toISOString().slice(0, 10);
}

function newId() {
  return $security.randomStringWithAlphabet(15, "abcdefghijklmnopqrstuvwxyz0123456789");
}

/** Controleert de dag `day` (standaard gisteren). Geeft het aantal nieuwe straffen terug. */
function run(app, day) {
  day = day || utcDate(-1);
  if (day < START) return 0;
  const today = utcDate(0);
  const db = app.unsafeWithoutHooks(); // anders rekent xp.pb.js alles opnieuw uit
  const items = app.findRecordsByFilter("items", "type = 'dagelijks'", "", 2000, 0);
  const penalties = db.findCollectionByNameOrId("penalties");
  let count = 0;

  for (const it of items) {
    const created = toString(it.get("created")).slice(0, 10);
    if (!created || created >= day) continue; // bestond die dag nog niet (helemaal)
    const last = it.getString("last_completed_date");
    if (last === day || last === today) continue; // gedaan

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
    p.set("user", it.getString("owner"));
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

module.exports = { run, utcDate };
