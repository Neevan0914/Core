// Serve MediaPipe's WASM runtime from our own origin so the app has no CDN dependency.
import { cpSync, mkdirSync, readdirSync } from 'node:fs';

const from = new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url);
const to = new URL('../public/wasm/', import.meta.url);
mkdirSync(to, { recursive: true });
for (const file of readdirSync(from)) {
  if (file.startsWith('vision_wasm')) cpSync(new URL(file, from), new URL(file, to));
}
