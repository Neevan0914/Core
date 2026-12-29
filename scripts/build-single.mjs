// Builds dist-single/core-workout.html: the whole app, model included, in one file.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

const ASSETS = ['wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm', 'models/pose_landmarker_full.task'];

const { output } = await build({
  logLevel: 'warn',
  build: { write: false, copyPublicDir: false, assetsInlineLimit: Infinity, modulePreload: false },
});
const js = output.find((o) => o.type === 'chunk').code.replaceAll('</script', '<\\/script');
const css = output.find((o) => o.fileName.endsWith('.css')).source;
const embedded = ASSETS.map((path) => {
  const data = gzipSync(readFileSync(new URL(`../public/${path}`, import.meta.url)), { level: 9 });
  return `<script type="text/plain" id="asset:${path}">${data.toString('base64')}</script>`;
});

// Function replacements, because the code contains `$` sequences.
const html = output
  .find((o) => o.fileName === 'index.html')
  .source.replace(/<script type="module".*?<\/script>/s, '')
  .replace(/<link rel="stylesheet".*?>/s, () => `<style>${css}</style>`)
  .replace('</body>', () => `${embedded.join('\n')}\n<script type="module">${js}</script>\n</body>`);

mkdirSync('dist-single', { recursive: true });
writeFileSync('dist-single/core-workout.html', html);
console.log(`dist-single/core-workout.html ${(html.length / 1e6).toFixed(1)} MB`);
