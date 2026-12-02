/// <reference path="../pb_data/types.d.ts" />

// Gedeelde logica voor de avondherinnering en het weekoverzicht (geen .pb.js,
// dus geen hook op zichzelf). Laden binnen een callback met:
//   const lib = require(`${__hooks}/reminder_lib.js`)
// Alle dagen in Nederlandse tijd (time_lib.js).

function amsterdamNow(now) {
  return require(`${__hooks}/time_lib.js`).nl(0, now);
}

function jsonField(rec, name) {
  try {
    const raw = rec.get(name);
    if (raw == null) return null;
    const s = toString(raw);
    return s ? JSON.parse(s) : null;
  } catch (_) {
    return null;
  }
}

// Duitse kaarten op een dag. Wortschatz telt sinds dec 2026 per lokale dag;
// daarvoor per UTC-dag, dus voor de zekerheid het hoogste van beide.
function germanOn(data, date, utcDate) {
  const log = (data && data.log) || {};
  const count = (d) => {
    const l = log[d] || {};
    return l.de != null ? l.de : data.lang === "de" ? l.rev || 0 : 0;
  };
  return Math.max(count(date), utcDate ? count(utcDate) : 0);
}

function isRestDay(app, userId, date) {
  try {
    app.findFirstRecordByFilter("rest_days", "user = {:u} && date = {:d}", { u: userId, d: date });
    return true;
  } catch (_) {
    return false;
  }
}

// Wat staat er vandaag nog open voor deze gebruiker?
function openItems(app, userId) {
  const time = require(`${__hooks}/time_lib.js`);
  const days = require(`${__hooks}/days_lib.js`);
  const local = time.nl(0);
  const isOff = days.offDays(app, userId);
  const open = [];

  // Mini-versies ("Kleiner maken?" in de app) noemen we erbij.
  let mini = {};
  try {
    const st = app.findFirstRecordByFilter("journey_state", "owner = {:u}", { u: userId });
    mini = (jsonField(st, "data") || {}).mini || {};
  } catch (_) {}

  const goals = app.findRecordsByFilter("items", "owner = {:u} && type = 'dagelijks'", "created", 200, 0, { u: userId });
  for (const g of goals) {
    if (isOff(local.date, g.getString("text"))) continue;
    const done = g.getBool("completed") && g.getString("last_completed_date") === local.date;
    const m = mini[g.id] && mini[g.id].text;
    if (!done) open.push(g.getString("text") + (m ? ` (of mini: ${m})` : ""));
  }

  try {
    const st = app.findFirstRecordByFilter("journey_state", "owner = {:u}", { u: userId });
    const data = jsonField(st, "data") || {};
    const f = data.dailyFocus;
    if (!(f && f.date === local.date && String(f.text || "").trim())) open.push("Dagvraag: wat doe je vandaag voor je doel?");
  } catch (_) {}

  try {
    app.findFirstRecordByFilter("learn_log", "user = {:u} && date = {:d} && read_at > 0", { u: userId, d: local.date });
  } catch (_) {
    open.push("Les van vandaag");
  }

  try {
    const ws = app.findFirstRecordByFilter("words_state", "owner = {:u}", { u: userId });
    const de = germanOn(jsonField(ws, "data") || {}, local.date, new Date().toISOString().slice(0, 10));
    // Alleen noemen als er geen journey-doel voor is (anders dubbel).
    const hasGoal = goals.some((g) => g.getString("text") === "Duits oefenen");
    if (de < 10 && !hasGoal) open.push(`Duits: ${de}/10 kaarten`);
  } catch (_) {}

  return open;
}

// ---- dagboek ----

// Heeft deze gebruiker op `date` al iets in zijn dagboek geschreven?
function wroteJournal(app, userId, date) {
  try {
    const st = app.findFirstRecordByFilter("journey_state", "owner = {:u}", { u: userId });
    const entries = (jsonField(st, "data") || {}).entries || [];
    return entries.some((e) => e && e.date === date && (String(e.content || "").trim() || String(e.title || "").trim()));
  } catch (_) {
    return false;
  }
}

function composeJournal(date) {
  const prompt = require(`${__hooks}/journal_lib.js`).promptFor(date);
  return { title: "Dagboek: nog niets geschreven vandaag", message: prompt + "\nEven 5 minuten, meer hoeft niet." };
}

// ---- weekoverzicht ----

/**
 * Overzicht van de 7 dagen t/m `endDate` (standaard vandaag): gehaald vs.
 * gemist, XP erbij/eraf, meest gemiste doel, les, Duits, training, trofee.
 */
function weekSummary(app, userId, endDate) {
  const time = require(`${__hooks}/time_lib.js`);
  const end = endDate || time.nl(0).date;
  const dates = [end];
  for (let i = 0; i < 6; i++) dates.unshift(time.prevDate(dates[0]));
  const start = dates[0];
  const q = (col, filter, params) => {
    try {
      return app.findRecordsByFilter(col, filter, "", 2000, 0, params);
    } catch (_) {
      return [];
    }
  };
  const P = { u: userId, s: start, e: end };

  const comps = q("completions", "user = {:u} && date >= {:s} && date <= {:e}", P);
  const pens = q("penalties", "user = {:u} && date >= {:s} && date <= {:e}", P);
  const dailyDone = comps.filter((c) => c.getString("type") === "dagelijks").length;
  const missed = pens.length;
  const xpPlus = comps.reduce((s, c) => s + c.getInt("xp"), 0);
  const xpMin = pens.reduce((s, p) => s + p.getInt("xp"), 0);

  const missCount = {};
  for (const p of pens) missCount[p.getString("text")] = (missCount[p.getString("text")] || 0) + 1;
  const worst = Object.keys(missCount).sort((a, b) => missCount[b] - missCount[a])[0] || "";

  const lessons = q("learn_log", "user = {:u} && date >= {:s} && date <= {:e} && read_at > 0", P).length;
  const trainings = q("sessions", "user = {:u} && date >= {:s} && date <= {:e} && finished > 0", P).length;

  let germanDays = 0;
  try {
    const ws = app.findFirstRecordByFilter("words_state", "owner = {:u}", { u: userId });
    const data = jsonField(ws, "data") || {};
    for (const d of dates) if (germanOn(data, d) >= 10) germanDays++;
  } catch (_) {}

  const restDays = dates.filter((d) => isRestDay(app, userId, d)).length;

  const trophies = [];
  try {
    const items = app.findRecordsByFilter("items", "owner = {:u}", "", 2000, 0, { u: userId });
    for (const t of items) {
      if (t.getString("type") !== "trofee" || t.getBool("completed")) continue;
      const steps = items.filter((i) => i.getString("linked_trophy") === t.id);
      if (steps.length) trophies.push(`${t.getString("text")}: ${steps.filter((s) => s.getBool("completed")).length}/${steps.length}`);
    }
  } catch (_) {}

  return { start, end, dailyDone, missed, xpPlus, xpMin, worst, worstCount: missCount[worst] || 0, lessons, trainings, germanDays, restDays, trophies };
}

function composeWeek(w) {
  const total = w.dailyDone + w.missed;
  const pct = total ? Math.round((w.dailyDone / total) * 100) : 0;
  const lines = [];
  lines.push(total ? `Doelen: ${pct}% gehaald (${w.dailyDone}/${total})` : "Doelen: nog geen gegevens deze week");
  lines.push(`XP: +${w.xpPlus}${w.xpMin ? ` / −${w.xpMin}` : ""}`);
  if (w.worst) lines.push(`Meest gemist: ${w.worst} (${w.worstCount}×)`);
  lines.push(`Les: ${w.lessons}/7 · Duits: ${w.germanDays}/7 dagen · Training: ${w.trainings}×`);
  if (w.restDays) lines.push(`Vrije dagen: ${w.restDays}`);
  for (const t of w.trophies.slice(0, 2)) lines.push(`🏆 ${t}`);
  const title = !total ? "Weekoverzicht" : pct >= 90 ? `Weekoverzicht: ${pct}% — sterk` : pct >= 70 ? `Weekoverzicht: ${pct}%` : `Weekoverzicht: ${pct}% — dit kan beter`;
  return { title, message: lines.join("\n") };
}

// Verstuurt via ntfy (JSON-publicatie, zodat Nederlandse tekens goed gaan).
function send(rec, title, message, tags, path) {
  const base = String(rec.getString("ntfy_url") || "").replace(/\/+$/, "");
  const topic = rec.getString("topic");
  if (!base || !topic) throw new Error("ntfy-adres of topic ontbreekt");
  const headers = { "content-type": "application/json" };
  const token = rec.getString("token");
  if (token) headers.Authorization = "Bearer " + token;
  const body = { topic: topic, title: title, message: message, tags: tags || ["dart"], priority: 4 };
  const click = rec.getString("app_url");
  if (click) body.click = click.replace(/\/+$/, "") + "/" + (path || "");
  const res = $http.send({ url: base, method: "POST", body: JSON.stringify(body), headers: headers, timeout: 15 });
  if (res.statusCode < 200 || res.statusCode >= 300) {
    throw new Error("ntfy gaf " + res.statusCode + ": " + toString(res.body).slice(0, 200));
  }
}

function compose(open) {
  return {
    title: open.length === 1 ? "Nog 1 ding open vandaag" : `Nog ${open.length} dingen open vandaag`,
    message: open.map((o) => "• " + o).join("\n"),
  };
}

module.exports = { amsterdamNow, openItems, send, compose, weekSummary, composeWeek, isRestDay, wroteJournal, composeJournal };
