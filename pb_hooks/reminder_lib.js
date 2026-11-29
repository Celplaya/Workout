/// <reference path="../pb_data/types.d.ts" />

// Gedeelde logica voor de avondherinnering (geen .pb.js, dus geen hook op
// zichzelf). Laden binnen een callback met:
//   const lib = require(`${__hooks}/reminder_lib.js`)

// Nederlandse tijd zonder tijdzone-database: zomertijd loopt van de laatste
// zondag van maart 01:00 UTC tot de laatste zondag van oktober 01:00 UTC.
function amsterdamNow(now) {
  now = now || new Date();
  const y = now.getUTCFullYear();
  const lastSunday = (month) => {
    const d = new Date(Date.UTC(y, month + 1, 0, 1, 0, 0)); // laatste dag, 01:00 UTC
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d.getTime();
  };
  const t = now.getTime();
  const offset = t >= lastSunday(2) && t < lastSunday(9) ? 2 : 1;
  const local = new Date(t + offset * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return {
    date: `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`,
    hm: `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`,
  };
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

// Wat staat er vandaag nog open voor deze gebruiker?
function openItems(app, userId) {
  const local = amsterdamNow();
  // journey en Wortschatz tellen per UTC-dag (zie web/src/lib/hub.ts).
  const utcToday = new Date().toISOString().slice(0, 10);
  const open = [];

  const goals = app.findRecordsByFilter("items", "owner = {:u} && type = 'dagelijks'", "created", 200, 0, { u: userId });
  for (const g of goals) {
    const done = g.getBool("completed") && g.getString("last_completed_date") === utcToday;
    if (!done) open.push(g.getString("text"));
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
    const data = jsonField(ws, "data") || {};
    const l = (data.log || {})[utcToday] || {};
    const de = l.de != null ? l.de : data.lang === "de" ? l.rev || 0 : 0;
    // Alleen noemen als er geen journey-doel voor is (anders dubbel).
    const hasGoal = goals.some((g) => g.getString("text") === "Duits oefenen");
    if (de < 10 && !hasGoal) open.push(`Duits: ${de}/10 kaarten`);
  } catch (_) {}

  return open;
}

// Verstuurt via ntfy (JSON-publicatie, zodat Nederlandse tekens goed gaan).
function send(rec, title, message) {
  const base = String(rec.getString("ntfy_url") || "").replace(/\/+$/, "");
  const topic = rec.getString("topic");
  if (!base || !topic) throw new Error("ntfy-adres of topic ontbreekt");
  const headers = { "content-type": "application/json" };
  const token = rec.getString("token");
  if (token) headers.Authorization = "Bearer " + token;
  const body = { topic: topic, title: title, message: message, tags: ["dart"], priority: 4 };
  const click = rec.getString("app_url");
  if (click) body.click = click;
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

module.exports = { amsterdamNow, openItems, send, compose };
