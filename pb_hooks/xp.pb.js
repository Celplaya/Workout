/// <reference path="../pb_data/types.d.ts" />

// Server-side XP calculation for the "items" collection (daily goals, end
// goals, trophies). xp_value is ALWAYS recomputed here from type+difficulty
// and overwrites whatever the client sent, so the frontend can't cheat.
//
// "dagelijks" (daily) items are meant to be checked off again every day, so
// `completed`/`completed_at` alone can't carry a permanent "done" state for
// them the way they do for one-time "einddoel"/"trofee" items. Instead:
//   - completed_at just tracks the most recent completion timestamp.
//   - last_completed_date is a plain "YYYY-MM-DD" string the frontend and
//     this hook compare directly to today — no reset job/cron needed, a
//     daily item simply reads as "not done today" once that string isn't
//     today's date, and checking it again just starts a new day's award.
//   - total_xp_earned is a running total this hook adds to every time a
//     daily item is freshly completed for a new calendar day, and subtracts
//     from if that same day's completion is undone.
// total_xp_earned is what the frontend sums for a user's total XP, not
// xp_value of `completed` items — xp_value only ever reflects the latest
// completion's weight, not history.
//
// NOTE: PocketBase's JSVM does not keep top-level function/const
// declarations in scope for hook callbacks (confirmed in production via a
// "ReferenceError: computeXp is not defined" once a callback tried to call
// a top-level helper). Each callback below is fully self-contained — no
// shared helper function or outer lookup table — to avoid that.
//
// Also confirmed in production: `new Date(record.get("completed_at"))` can
// throw "RangeError: Invalid time value" when converting a PocketBase
// DateTime field value — it doesn't coerce cleanly through JS Date parsing.
// last_completed_date avoids that class of bug by never parsing a date at
// all, only comparing plain strings this hook itself wrote.
//
// A "repeatable" item (typically an einddoel/trofee that can genuinely be
// done more than once, e.g. "iemand spreken") ignores both of the above:
// it isn't gated to once-ever or once-per-day. completion_count is a plain
// counter the client bumps (or decrements, to undo a misclick) — this hook
// never trusts the client's XP math, it always derives total_xp_earned
// fresh from completion_count * xpValue, so an edit to difficulty also
// rescales all of that item's past completions consistently.
//
// The Doelen page's "backbone" tracks (see App.tsx) add two more pieces,
// both computed here so the frontend never has to trust itself:
//   - streak_count: consecutive-day counter for a "dagelijks" item. Bumped
//     on a fresh completion whose last_completed_date was yesterday,
//     reset to 1 on any other fresh completion (a gap breaks the streak).
//     There's no cron to zero it out the moment a day is missed — like
//     "done today", a broken streak is derived lazily on the client by
//     comparing last_completed_date to today/yesterday (see
//     src/App.tsx's effectiveStreak) rather than written here.
//   - linked_trophy/step_order: an einddoel "trede" can point at a trofee
//     it's a step toward. Once every trede sharing a given linked_trophy
//     is completed, that trofee is auto-completed here (never by the
//     user directly) and earns its own XP; un-completing any trede
//     un-completes the trofee again. This cascade runs after e.next() so
//     it reads this record's just-saved state, not its pre-save state.

// Dagen in Nederlandse tijd (time_lib.js), niet meer in UTC. Een reeks loopt
// door over vrije dagen en, voor "Training", over rustdagen uit het schema
// (days_lib.js). Elke afvinkactie komt ook in `completions` (historie voor het
// weekoverzicht); terugdraaien haalt hem daar weer weg.

onRecordCreate((e) => {
  const baseXp = { dagelijks: 5, einddoel: 200, trofee: 400 }[e.record.get("type")] || 0;
  const multiplier = { makkelijk: 1, gemiddeld: 2, moeilijk: 3 }[e.record.get("difficulty")] || 1;
  const xpValue = baseXp * multiplier;
  e.record.set("xp_value", xpValue);
  e.record.set("completion_count", 0);
  e.record.set("streak_count", 0);

  if (e.record.get("completed")) {
    e.record.set("completed_at", new DateTime());
    e.record.set("total_xp_earned", xpValue);
    if (e.record.get("type") === "dagelijks") {
      e.record.set("last_completed_date", require(`${__hooks}/time_lib.js`).nl(0).date);
      e.record.set("streak_count", 1);
    }
  } else {
    e.record.set("total_xp_earned", 0);
  }

  e.next();
}, "items");

onRecordUpdate((e) => {
  const baseXp = { dagelijks: 5, einddoel: 200, trofee: 400 }[e.record.get("type")] || 0;
  const multiplier = { makkelijk: 1, gemiddeld: 2, moeilijk: 3 }[e.record.get("difficulty")] || 1;
  const xpValue = baseXp * multiplier;
  e.record.set("xp_value", xpValue);

  const original = e.record.original();
  const isCompleted = e.record.get("completed");
  const originalTotalXpEarned = original.get("total_xp_earned") || 0;
  const time = require(`${__hooks}/time_lib.js`);
  // Wat er na het opslaan in `completions` moet: { add: xp } of { remove: true }.
  let log = null;
  // Nieuw record (langste reeks ooit) → melding na het opslaan.
  let record = null;

  if (e.record.get("repeatable")) {
    const originalCount = original.get("completion_count") || 0;
    const count = Math.max(0, e.record.get("completion_count") || 0);
    e.record.set("completion_count", count);
    e.record.set("total_xp_earned", xpValue * count);
    e.record.set("completed", count > 0);
    if (count > originalCount) {
      e.record.set("completed_at", new DateTime());
    } else if (count === 0) {
      e.record.set("completed_at", null);
    }
  } else if (e.record.get("type") === "dagelijks") {
    const todayStr = time.nl(0).date;
    // "Gisteren" voor de reeks = de laatste dag die meetelt (vrije dagen en,
    // voor Training, schema-rustdagen worden overgeslagen; max. 60 dagen terug).
    const isOff = require(`${__hooks}/days_lib.js`).offDays(e.app, e.record.get("owner"));
    let yesterdayStr = time.prevDate(todayStr);
    for (let i = 0; i < 60 && isOff(yesterdayStr, e.record.get("text")); i++) yesterdayStr = time.prevDate(yesterdayStr);
    const originalLastCompleted = original.get("last_completed_date") || "";
    const alreadyCompletedToday = originalLastCompleted === todayStr;
    const originalStreak = original.get("streak_count") || 0;

    if (isCompleted && !alreadyCompletedToday) {
      // Fresh completion for a new calendar day — award again even if the
      // stored `completed` flag never left true from a previous day.
      // The streak continues only if the last completion was yesterday;
      // any bigger gap (or no prior completion) starts a fresh streak.
      e.record.set("completed_at", new DateTime());
      e.record.set("last_completed_date", todayStr);
      e.record.set("total_xp_earned", originalTotalXpEarned + xpValue);
      const streak = originalLastCompleted === yesterdayStr ? originalStreak + 1 : 1;
      e.record.set("streak_count", streak);
      const best = original.getInt("best_streak");
      e.record.set("best_streak_prev", best);
      if (streak > best) {
        e.record.set("best_streak", streak);
        // Alleen melden als er een echt record te breken viel (≥ 3 dagen).
        if (best >= 3 && streak === best + 1) record = { streak: streak, best: best };
      }
      log = { add: xpValue, date: todayStr };
    } else if (!isCompleted && alreadyCompletedToday) {
      // Undoing today's own completion — refund only today's award and
      // restore the streak to what it was before today's completion.
      e.record.set("completed_at", null);
      e.record.set("last_completed_date", "");
      e.record.set("total_xp_earned", Math.max(0, originalTotalXpEarned - xpValue));
      e.record.set("streak_count", Math.max(0, originalStreak - 1));
      // Was het record vandaag gezet, dan terug naar het oude record.
      if (original.getInt("best_streak") === originalStreak && original.getInt("best_streak_prev") < originalStreak) {
        e.record.set("best_streak", original.getInt("best_streak_prev"));
      }
      log = { remove: true, date: todayStr };
    }
    // else: no-op resave (e.g. editing text) for a day already settled —
    // leave completed_at/last_completed_date/total_xp_earned/streak_count
    // untouched.
  } else {
    const wasCompleted = original.get("completed");
    if (isCompleted && !wasCompleted) {
      e.record.set("completed_at", new DateTime());
      e.record.set("total_xp_earned", xpValue);
      log = { add: xpValue, date: time.nl(0).date };
    } else if (!isCompleted && wasCompleted) {
      e.record.set("completed_at", null);
      e.record.set("total_xp_earned", 0);
      log = { remove: true, any: true };
    } else if (isCompleted) {
      // Stays completed but e.g. difficulty changed — keep the one-time
      // award in sync with the new xp_value.
      e.record.set("total_xp_earned", xpValue);
    }
  }

  e.next();

  // Historie voor het weekoverzicht (best effort: mag het opslaan niet breken).
  if (log) {
    try {
      if (log.add) {
        const c = new Record(e.app.findCollectionByNameOrId("completions"));
        c.set("user", e.record.get("owner"));
        c.set("item_id", e.record.id);
        c.set("text", e.record.get("text"));
        c.set("type", e.record.get("type"));
        c.set("date", log.date);
        c.set("xp", log.add);
        e.app.save(c);
      } else {
        const filter = log.any ? "item_id = {:i}" : "item_id = {:i} && date = {:d}";
        for (const c of e.app.findRecordsByFilter("completions", filter, "-created", log.any ? 1 : 10, 0, { i: e.record.id, d: log.date || "" })) {
          e.app.delete(c);
        }
      }
    } catch (err) {
      e.app.logger().warn("completions", "error", String(err));
    }
  }

  if (record) {
    try {
      const lib = require(`${__hooks}/reminder_lib.js`);
      const rec = e.app.findFirstRecordByFilter("reminders", "user = {:u} && ntfy_url != '' && topic != ''", { u: e.record.get("owner") });
      lib.send(rec, `🏅 Nieuw record: ${e.record.get("text")}`, `${record.streak} dagen op rij. Je vorige record was ${record.best}. Morgen weer.`, ["trophy"], "#/journey");
    } catch (err) {
      e.app.logger().warn("record-melding", "error", String(err));
    }
  }

  // Backbone cascade: if this record is a "trede" linked to a trofee,
  // re-evaluate that trofee now that this trede's own change is saved.
  // The trofee is never toggled by the user — its completed/XP state is
  // entirely derived from whether every trede linked to it is done.
  const linkedTrophyId = e.record.get("linked_trophy");
  if (linkedTrophyId && linkedTrophyId !== e.record.id) {
    try {
      const trophy = e.app.findRecordById("items", linkedTrophyId);
      if (trophy && trophy.get("type") === "trofee") {
        const siblings = e.app.findRecordsByFilter(
          "items",
          "linked_trophy = {:tid} && owner = {:oid}",
          "",
          500,
          0,
          { tid: linkedTrophyId, oid: e.record.get("owner") },
        );
        const allDone = siblings.length > 0 && siblings.every((r) => r.get("completed"));
        const trophyBaseXp = { dagelijks: 5, einddoel: 200, trofee: 400 }[trophy.get("type")] || 0;
        const trophyMultiplier = { makkelijk: 1, gemiddeld: 2, moeilijk: 3 }[trophy.get("difficulty")] || 1;
        const trophyXp = trophyBaseXp * trophyMultiplier;

        if (allDone && !trophy.get("completed")) {
          trophy.set("completed", true);
          trophy.set("completed_at", new DateTime());
          trophy.set("total_xp_earned", trophyXp);
          e.app.save(trophy);
        } else if (!allDone && trophy.get("completed")) {
          trophy.set("completed", false);
          trophy.set("completed_at", null);
          trophy.set("total_xp_earned", 0);
          e.app.save(trophy);
        }
      }
    } catch (_err) {
      // Linked trophy missing/deleted — nothing to cascade to.
    }
  }
}, "items");
