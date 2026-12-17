// Bundles the functions. The shared code in ../src/lib imports date-fns and
// date-fns-tz, which are only installed in functions/node_modules, so we tell
// esbuild to look there too (otherwise the build fails on a fresh checkout).
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

await build({
  entryPoints: [fileURLToPath(new URL('./src/index.ts', import.meta.url))],
  outfile: fileURLToPath(new URL('./lib/index.js', import.meta.url)),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  external: ['firebase-admin', 'firebase-functions'],
  nodePaths: [fileURLToPath(new URL('./node_modules', import.meta.url))],
});
