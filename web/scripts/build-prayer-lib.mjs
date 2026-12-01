// Bundelt web/src/lib/prayer-windows.ts (met adhan) tot één CommonJS-bestand
// voor de PocketBase-hooks: pb_hooks/prayer_lib.js. Zo rekenen app en server
// met precies dezelfde code. Draait automatisch vóór de build (scripts/embed.sh).
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
await build({
  entryPoints: [root + 'web/src/lib/prayer-windows.ts'],
  outfile: root + 'pb_hooks/prayer_lib.js',
  bundle: true,
  format: 'cjs',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  target: 'es2017',
  nodePaths: [root + 'web/node_modules'],
  banner: { js: '// GEGENEREERD door scripts/build-prayer-lib.mjs uit web/src/lib/prayer-windows.ts — niet met de hand aanpassen.' },
  logLevel: 'warning',
});
console.log('pb_hooks/prayer_lib.js gebouwd');
