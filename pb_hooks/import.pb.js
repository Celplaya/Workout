/// <reference path="../pb_data/types.d.ts" />

// Eenmalige overstap: haalt je data op uit de oude losse apps (journey op
// :8091, Wortschatz op :8090) en zet die onder jouw account op deze server.
// Aangeroepen vanuit Instellingen → "Data uit oude apps overzetten".
//
// - Alleen voor een ingelogde gebruiker, en alleen naar zijn eigen account.
// - Opnieuw uitvoeren is veilig: records houden hun id en worden bijgewerkt.
// - Opslaan gebeurt zonder hooks, zodat xp.pb.js de XP, streaks en tellers
//   uit de oude app niet opnieuw uitrekent (en dus niet op 0 zet).
// - Wachtwoorden gaan alleen mee in dit ene verzoek en worden nergens bewaard.
//
// Elke callback is volledig zelfstandig (zie de notitie in xp.pb.js: de
// JSVM houdt top-level helpers niet in scope voor callbacks).

routerAdd(
  "POST",
  "/api/journey/import",
  (e) => {
    const me = e.auth;
    const body = e.requestInfo().body || {};

    const clean = (url) => {
      const u = String(url || "").trim().replace(/\/+$/, "");
      if (!/^https?:\/\/[^\s/]+/.test(u)) throw new BadRequestError("Ongeldig adres: " + u);
      return u;
    };

    const call = (base, method, path, token, payload) => {
      const res = $http.send({
        url: base + path,
        method: method,
        body: payload ? JSON.stringify(payload) : "",
        headers: Object.assign({ "content-type": "application/json" }, token ? { Authorization: token } : {}),
        timeout: 30,
      });
      if (res.statusCode < 200 || res.statusCode >= 300) {
        throw new BadRequestError(base + path + " gaf " + res.statusCode + ": " + toString(res.body).slice(0, 200));
      }
      return res.json;
    };

    const login = (base, email, password) =>
      call(base, "POST", "/api/collections/users/auth-with-password", "", { identity: email, password: password });

    const listAll = (base, token, collection, filter) => {
      const out = [];
      for (let page = 1; page < 100; page++) {
        const q = "?perPage=500&page=" + page + (filter ? "&filter=" + encodeURIComponent(filter) : "");
        const res = call(base, "GET", "/api/collections/" + collection + "/records" + q, token);
        for (const r of res.items || []) out.push(r);
        if (page >= (res.totalPages || 1)) break;
      }
      return out;
    };

    const db = $app.unsafeWithoutHooks();

    const upsert = (collectionName, id, fields) => {
      let rec;
      try {
        rec = db.findRecordById(collectionName, id);
      } catch (_) {
        rec = new Record(db.findCollectionByNameOrId(collectionName));
        rec.set("id", id);
      }
      for (const k of Object.keys(fields)) rec.set(k, fields[k]);
      // Zonder hooks vult PocketBase ook created/updated niet zelf in.
      const now = new DateTime();
      if (!toString(rec.get("created"))) rec.setRaw("created", fields.created || now.string());
      rec.setRaw("updated", now.string());
      db.save(rec);
      return rec;
    };

    // Eén state-record per gebruiker (unieke index op owner).
    const putState = (collectionName, data) => {
      let rec;
      try {
        rec = db.findFirstRecordByFilter(collectionName, "owner = {:o}", { o: me.id });
      } catch (_) {
        rec = new Record(db.findCollectionByNameOrId(collectionName));
        // Zonder hooks maakt PocketBase zelf geen id aan.
        rec.set("id", $security.randomStringWithAlphabet(15, "abcdefghijklmnopqrstuvwxyz0123456789"));
        rec.set("owner", me.id);
      }
      rec.set("data", data);
      const now = new DateTime();
      if (!toString(rec.get("created"))) rec.setRaw("created", now.string());
      rec.setRaw("updated", now.string());
      db.save(rec);
    };

    const result = {};

    if (body.journey && body.journey.url) {
      const base = clean(body.journey.url);
      const auth = login(base, body.journey.email, body.journey.password);
      const token = auth.token;
      const oldId = auth.record.id;

      const cats = listAll(base, token, "categories", "owner = '" + oldId + "'");
      const items = listAll(base, token, "items", "owner = '" + oldId + "'");
      const states = listAll(base, token, "user_state", "owner = '" + oldId + "'");

      for (const c of cats) upsert("categories", c.id, { owner: me.id, name: c.name, icon: c.icon || "", created: c.created });

      const itemFields = (it, withLink) => ({
        owner: me.id,
        category: it.category,
        text: it.text,
        type: it.type,
        difficulty: it.difficulty,
        xp_value: it.xp_value || 0,
        completed: !!it.completed,
        completed_at: it.completed_at || "",
        total_xp_earned: it.total_xp_earned || 0,
        last_completed_date: it.last_completed_date || "",
        repeatable: !!it.repeatable,
        completion_count: it.completion_count || 0,
        streak_count: it.streak_count || 0,
        linked_trophy: withLink ? it.linked_trophy || "" : "",
        step_order: it.step_order || 0,
        track_label: it.track_label || "",
        created: it.created,
      });
      // Eerst zonder koppelingen (een trede kan naar een trofee wijzen die nog
      // niet bestaat), daarna de koppelingen erbij.
      for (const it of items) upsert("items", it.id, itemFields(it, false));
      for (const it of items) if (it.linked_trophy) upsert("items", it.id, itemFields(it, true));

      if (states[0]) putState("journey_state", states[0].data);

      result.journey = { categories: cats.length, items: items.length, state: states.length > 0 };
    }

    if (body.words && body.words.url) {
      const base = clean(body.words.url);
      const auth = login(base, body.words.email, body.words.password);
      const states = listAll(base, auth.token, "user_state", "owner = '" + auth.record.id + "'");
      if (states[0]) putState("words_state", states[0].data);
      result.words = { state: states.length > 0 };
    }

    return e.json(200, result);
  },
  $apis.requireAuth("users"),
);
