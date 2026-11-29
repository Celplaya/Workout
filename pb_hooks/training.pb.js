/// <reference path="../pb_data/types.d.ts" />

// Een afgeronde training vinkt het dagelijkse journey-doel "Training" af
// (als dat bestaat), zodat ook dit vanzelf meetelt. Alleen voor een training
// van vandaag: een sessie die pas dagen later synchroniseert vinkt niets af.
// Op rustdagen uit het schema kost een gemiste "Training" niets (days_lib.js).

onRecordUpdate((e) => {
  const wasOpen = !e.record.original().getInt("finished");
  e.next();
  if (wasOpen && e.record.getInt("finished") > 0) {
    try {
      // Callbacks zien top-level functies niet (zie xp.pb.js), dus via require.
      require(`${__hooks}/training_lib.js`).tickTraining(e.app, e.record);
    } catch (err) {
      e.app.logger().warn("training-tick", "error", String(err));
    }
  }
}, "sessions");

onRecordCreate((e) => {
  e.next();
  if (e.record.getInt("finished") > 0) {
    try {
      require(`${__hooks}/training_lib.js`).tickTraining(e.app, e.record);
    } catch (err) {
      e.app.logger().warn("training-tick", "error", String(err));
    }
  }
}, "sessions");
