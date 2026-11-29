/// <reference path="../pb_data/types.d.ts" />

// Zie training.pb.js. Laden binnen een callback: require(`${__hooks}/training_lib.js`).

function tickTraining(app, session) {
  const time = require(`${__hooks}/time_lib.js`);
  const days = require(`${__hooks}/days_lib.js`);
  const today = time.nl(0).date;
  if (session.getString("date") !== today) return;
  let item;
  try {
    item = app.findFirstRecordByFilter("items", "owner = {:u} && type = 'dagelijks' && text = {:t}", {
      u: session.getString("user"),
      t: days.TRAINING_GOAL,
    });
  } catch (_) {
    return; // geen doel "Training"
  }
  if (item.getBool("completed") && item.getString("last_completed_date") === today) return;
  item.set("completed", true);
  app.save(item); // via de gewone hooks, dus xp.pb.js rekent XP en reeks
}

module.exports = { tickTraining };
