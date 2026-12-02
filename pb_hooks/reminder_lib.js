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
    const ex = (data.experiments || []).find((x) => x && x.status === "active");
    if (ex && ex.start <= local.date && !(ex.checks || {})[local.date]) {
      // alleen binnen de 7 dagen
      let d = local.date;
      let n = 0;
      while (d > ex.start && n < 8) {
        d = time.prevDate(d);
        n++;
      }
      if (n < 7) open.push(`Experiment: ${ex.text}`);
    }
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
    const data = jsonField(st, "data") || {};
    const entries = data.entries || [];
    const wrote = entries.some((e) => e && e.date === date && (String(e.content || "").trim() || String(e.title || "").trim()));
    // Op zondag telt ook de weekreflectie (weekReviews[maandag]).
    const time = require(`${__hooks}/time_lib.js`);
    if (!wrote && time.weekdayOf(date) === 7) {
      let monday = date;
      for (let i = 0; i < 6; i++) monday = time.prevDate(monday);
      const r = (data.weekReviews || {})[monday];
      return !!(r && String(r.focus || r.good || r.bad || "").trim());
    }
    return wrote;
  } catch (_) {
    return false;
  }
}

function composeJournal(date) {
  const time = require(`${__hooks}/time_lib.js`);
  if (time.weekdayOf(date) === 7) {
    return {
      title: "Zondag: sluit je week af",
      message: "Wat ging goed, wat niet, en wat is je ene focus voor volgende week? Drie vragen in je dagboek.",
    };
  }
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

// ---- maandrapport ----

function daysInMonth(ym) {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function prevMonth(ym) {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** Cijfers van maand `ym` (YYYY-MM). Voor de lopende maand t/m vandaag. */
function monthStats(app, userId, ym) {
  const time = require(`${__hooks}/time_lib.js`);
  const today = time.nl(0).date;
  const start = ym + "-01";
  const full = daysInMonth(ym);
  let end = ym + "-" + String(full).padStart(2, "0");
  if (today < start) return null;
  if (today <= end) end = today;
  const days = Number(end.slice(8, 10));
  const dates = [];
  for (let i = 1; i <= days; i++) dates.push(ym + "-" + String(i).padStart(2, "0"));
  const P = { u: userId, s: start, e: end };
  const q = (col, filter) => {
    try {
      return app.findRecordsByFilter(col, filter, "", 5000, 0, P);
    } catch (_) {
      return [];
    }
  };

  const comps = q("completions", "user = {:u} && date >= {:s} && date <= {:e} && type = 'dagelijks'");
  const pens = q("penalties", "user = {:u} && date >= {:s} && date <= {:e}");
  const missCount = {};
  for (const p of pens) missCount[p.getString("text")] = (missCount[p.getString("text")] || 0) + 1;
  const worst = Object.keys(missCount).sort((a, b) => missCount[b] - missCount[a])[0] || "";

  let journalDays = 0;
  const moods = {};
  try {
    const st = app.findFirstRecordByFilter("journey_state", "owner = {:u}", { u: userId });
    for (const e of (jsonField(st, "data") || {}).entries || []) {
      if (!e || e.date < start || e.date > end) continue;
      if (!(String(e.content || "").trim() || String(e.title || "").trim())) continue;
      journalDays++;
      moods[e.mood] = (moods[e.mood] || 0) + 1;
    }
  } catch (_) {}

  let germanDays = 0;
  try {
    const ws = app.findFirstRecordByFilter("words_state", "owner = {:u}", { u: userId });
    const data = jsonField(ws, "data") || {};
    for (const d of dates) if (germanOn(data, d) >= 10) germanDays++;
  } catch (_) {}

  let quranVerses = null;
  try {
    const qp = app.findFirstRecordByFilter("quran_progress", "user = {:u}", { u: userId });
    const log = jsonField(qp, "log") || {};
    const keys = Object.keys(log).sort();
    const before = keys.filter((k) => k < start).pop();
    const inMonth = keys.filter((k) => k >= start && k <= end);
    if (inMonth.length) {
      const base = before ? log[before] : log[inMonth[0]];
      quranVerses = Math.max(0, log[inMonth[inMonth.length - 1]] - base);
    }
  } catch (_) {}

  const goodMoods = (moods["🤩"] || 0) + (moods["😊"] || 0) + (moods["😌"] || 0);
  return {
    month: ym,
    days: days,
    complete: days === full,
    dailyDone: comps.length,
    missed: pens.length,
    pct: comps.length + pens.length ? Math.round((comps.length / (comps.length + pens.length)) * 100) : null,
    xpPlus: comps.reduce((s, c) => s + c.getInt("xp"), 0),
    xpMin: pens.reduce((s, p) => s + p.getInt("xp"), 0),
    worst: worst,
    worstCount: missCount[worst] || 0,
    journalDays: journalDays,
    goodMoodPct: journalDays ? Math.round((goodMoods / journalDays) * 100) : null,
    moods: moods,
    trainings: q("sessions", "user = {:u} && date >= {:s} && date <= {:e} && finished > 0").length,
    lessons: q("learn_log", "user = {:u} && date >= {:s} && date <= {:e} && read_at > 0").length,
    germanDays: germanDays,
    restDays: q("rest_days", "user = {:u} && date >= {:s} && date <= {:e}").length,
    quranVerses: quranVerses,
  };
}

const MONTHS_NL = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const monthName = (ym) => MONTHS_NL[Number(ym.slice(5, 7)) - 1] + " " + ym.slice(0, 4);

/**
 * Rapport van maand `ym` vergeleken met de maand ervoor. Alles per dag
 * omgerekend (maanden zijn niet even lang, de lopende maand is nog niet af).
 * Geeft wat beter ging, wat slechter, en één werkpunt.
 */
function monthReport(app, userId, ym) {
  const cur = monthStats(app, userId, ym);
  if (!cur) return null;
  const prev = monthStats(app, userId, prevMonth(ym));
  const perWeek = (n, d) => (d ? (n / d) * 7 : 0);
  const metrics = [
    { key: "pct", label: "Doelen gehaald", unit: "%", cur: cur.pct, prev: prev && prev.pct, scale: 1 },
    { key: "journal", label: "Dagboek", unit: " dagen/week", cur: perWeek(cur.journalDays, cur.days), prev: prev && perWeek(prev.journalDays, prev.days), scale: 14 },
    { key: "train", label: "Training", unit: "×/week", cur: perWeek(cur.trainings, cur.days), prev: prev && perWeek(prev.trainings, prev.days), scale: 25 },
    { key: "lessons", label: "Les gelezen", unit: " dagen/week", cur: perWeek(cur.lessons, cur.days), prev: prev && perWeek(prev.lessons, prev.days), scale: 14 },
    { key: "german", label: "Duits", unit: " dagen/week", cur: perWeek(cur.germanDays, cur.days), prev: prev && perWeek(prev.germanDays, prev.days), scale: 14 },
    { key: "mood", label: "Goede stemming", unit: "%", cur: cur.goodMoodPct, prev: prev && prev.goodMoodPct, scale: 1 },
  ];
  // Verandering in "punten": procenten 1:1, per-week-cijfers geschaald zodat
  // één dag per week ongeveer 14 punten is.
  // Pas vergelijken met genoeg gegevens: minstens 7 dagen in de maand,
  // 10 afgevinkte/gemiste doelen en 5 dagboekdagen per maand.
  const enough = (m) => {
    if (!prev || cur.days < 7) return false;
    if (m.key === "pct") return cur.dailyDone + cur.missed >= 10 && prev.dailyDone + prev.missed >= 10;
    if (m.key === "mood") return cur.journalDays >= 5 && prev.journalDays >= 5;
    return true;
  };
  const diffs = metrics
    .filter((m) => m.cur != null && m.prev != null && !(m.cur === 0 && m.prev === 0) && enough(m))
    .map((m) => ({ label: m.label, unit: m.unit, cur: m.cur, prev: m.prev, delta: (m.cur - m.prev) * m.scale }));
  const fmt = (v, unit) => (unit === "%" ? Math.round(v) + "%" : (Math.round(v * 10) / 10).toString().replace(".", ",") + unit);
  const better = diffs.filter((d) => d.delta >= 5).sort((a, b) => b.delta - a.delta)[0];
  const worse = diffs.filter((d) => d.delta <= -5).sort((a, b) => a.delta - b.delta)[0];
  const lines = [];
  if (better) lines.push(`Beter: ${better.label} ${fmt(better.prev, better.unit)} → ${fmt(better.cur, better.unit)}`);
  if (worse) lines.push(`Slechter: ${worse.label} ${fmt(worse.prev, worse.unit)} → ${fmt(worse.cur, worse.unit)}`);
  if (cur.days < 7) lines.push(`Te vroeg om te vergelijken: deze maand is pas ${cur.days} ${cur.days === 1 ? "dag" : "dagen"} oud.`);
  else if (!prev || !diffs.length) lines.push("Nog te weinig gegevens om met vorige maand te vergelijken.");
  else if (!better && !worse) lines.push("Ongeveer gelijk aan vorige maand.");
  if (cur.worst && cur.worstCount >= 3) lines.push(`Werkpunt: ${cur.worst} (${cur.worstCount}× gemist). Maak het kleiner of koppel het aan iets vasts.`);
  else if (worse) lines.push(`Werkpunt: ${worse.label.toLowerCase()} weer omhoog krijgen.`);
  return { month: ym, name: monthName(ym), cur: cur, prev: prev, metrics: metrics.map((m) => ({ label: m.label, unit: m.unit, cur: m.cur, prev: m.prev })), lines: lines };
}

function composeMonth(r) {
  const c = r.cur;
  const head = [];
  if (c.pct != null) head.push(`Doelen ${c.pct}%`);
  head.push(`dagboek ${c.journalDays}×`, `training ${c.trainings}×`, `les ${c.lessons}×`, `Duits ${c.germanDays} ${c.germanDays === 1 ? "dag" : "dagen"}`);
  if (c.quranVerses) head.push(`Koran ${c.quranVerses} verzen`);
  return { title: `Maandrapport ${r.name}`, message: head.join(" · ") + "\n" + r.lines.join("\n") };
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

module.exports = { amsterdamNow, openItems, send, compose, weekSummary, composeWeek, isRestDay, wroteJournal, composeJournal, monthReport, composeMonth, prevMonth };
