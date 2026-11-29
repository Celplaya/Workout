/// <reference path="../pb_data/types.d.ts" />

// Strengere journey (zie strict_lib.js). Elk uur op :07 de vorige UTC-dag
// controleren: opnieuw draaien is veilig (één straf per doel per dag), en zo
// wordt een gemiste nacht (server uit) alsnog ingehaald.

cronAdd("journey-strict", "7 * * * *", () => {
  const lib = require(`${__hooks}/strict_lib.js`);
  try {
    const n = lib.run($app);
    if (n) $app.logger().info("journey-strict", "penalties", n);
  } catch (err) {
    $app.logger().error("journey-strict", "error", String(err));
  }
});

// Handmatig draaien (alleen superuser), bijv. om te testen.
routerAdd(
  "POST",
  "/api/journey/strict-run",
  (e) => {
    const lib = require(`${__hooks}/strict_lib.js`);
    const body = e.requestInfo().body || {};
    return e.json(200, { penalties: lib.run($app, body.day || undefined) });
  },
  $apis.requireSuperuserAuth(),
);
