/// <reference path="../pb_data/types.d.ts" />

// PocketBase stuurt bij statische bestanden geen Cache-Control mee, waardoor
// browsers (ook Safari op de iPhone) index.html op eigen houtje een tijd
// bewaren en je na een update de oude app blijft zien. HTML-pagina's laten we
// daarom altijd opnieuw controleren ("no-cache" = wel bewaren, maar eerst
// vragen of hij nog klopt). De JS/CSS-bestanden hebben een hash in hun naam en
// mogen gewoon gecachet worden.

routerUse((e) => {
  const path = e.request.url.path;
  if (!path.startsWith("/api/") && !path.startsWith("/_/")) {
    if (path.endsWith("/") || path.endsWith(".html") || path.endsWith("sw.js") || path.endsWith(".webmanifest")) {
      e.response.header().set("Cache-Control", "no-cache");
    }
  }
  return e.next();
});
