import type { Tone } from '../engine/types';
import type { Landmark } from '../pose/body';

const BONES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
  [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32],
];
const JOINTS = [...new Set(BONES.flat())];

const COLOR: Record<Tone, string> = { neutral: '#ffffff', good: '#2fd37a', bad: '#ff4b3e' };

export function drawSkeleton(canvas: HTMLCanvasElement, landmarks: readonly Landmark[] | null, tone: Tone): void {
  const ctx = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  if (!landmarks) return;

  const seen = (i: number) => (landmarks[i].visibility ?? 1) >= 0.2;
  const unit = Math.max(w, h) / 200;
  ctx.lineCap = 'round';

  // A dark casing under the line keeps it readable on any background.
  for (const [color, width] of [['rgba(0,0,0,.45)', 2.4], [COLOR[tone], 1.4]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = unit * width;
    ctx.beginPath();
    for (const [a, b] of BONES) {
      if (!seen(a) || !seen(b)) continue;
      ctx.moveTo(landmarks[a].x * w, landmarks[a].y * h);
      ctx.lineTo(landmarks[b].x * w, landmarks[b].y * h);
    }
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  for (const i of JOINTS) {
    if (!seen(i)) continue;
    ctx.beginPath();
    ctx.arc(landmarks[i].x * w, landmarks[i].y * h, unit * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
}
