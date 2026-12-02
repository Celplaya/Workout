// Bundelt app-code die de server ook nodig heeft tot CommonJS-bestanden voor
// de PocketBase-hooks, zodat app en server precies hetzelfde rekenen:
//   web/src/lib/prayer-windows.ts  → pb_hooks/prayer_lib.js  (gebedstijden, werkrooster)
//   web/src/lib/journal-prompts.ts → pb_hooks/journal_lib.js (dagvraag in de dagboek-herinnering)
// Draait automatisch vóór de build (scripts/embed.sh).
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const libs = [
  ['prayer-windows', 'prayer_lib'],
  ['journal-prompts', 'journal_lib'],
];
for (const [src, out] of libs) {
  await build({
    entryPoints: [`${root}web/src/lib/${src}.ts`],
    outfile: `${root}pb_hooks/${out}.js`,
    bundle: true,
    format: 'cjs',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    target: 'es2017',
    nodePaths: [root + 'web/node_modules'],
    banner: { js: `// GEGENEREERD door web/scripts/build-hook-libs.mjs uit web/src/lib/${src}.ts — niet met de hand aanpassen.` },
    logLevel: 'warning',
  });
  console.log(`pb_hooks/${out}.js gebouwd`);
}
