import type { ExerciseId } from '../engine/types';

interface Figure {
  head: [number, number];
  /** Limbs as SVG point lists, in a 120 x 80 box with the floor at y = 70. */
  limbs: string[];
}

const FIGURES: Record<ExerciseId, Figure> = {
  'push-up': { head: [17, 33], limbs: ['28,40 62,51 102,66', '28,40 29,54 29,68'] },
  'jumping-jack': {
    head: [60, 16],
    limbs: ['60,27 60,46', '40,8 48,20 60,27 72,20 80,8', '38,69 49,58 60,46 71,58 82,69'],
  },
  squat: { head: [66, 18], limbs: ['61,29 46,49 68,50 62,68 71,68', '61,29 74,34 88,32'] },
  'jump-squat': { head: [62, 9], limbs: ['60,19 58,38 61,49 56,60 62,63', '60,19 52,29 44,37'] },
  plank: { head: [17, 41], limbs: ['28,46 62,55 102,66', '28,46 28,68 14,68'] },
  'side-plank': { head: [18, 25], limbs: ['29,34 62,50 104,67', '29,34 30,68 18,68', '29,34 33,8'] },
  'glute-bridge': { head: [15, 64], limbs: ['26,66 56,50 82,38 86,68 95,68', '26,66 52,68'] },
};

export function pictogram(id: ExerciseId): string {
  const { head, limbs } = FIGURES[id];
  return `<svg viewBox="0 0 120 80" aria-hidden="true" class="pictogram">
    <line x1="4" x2="116" y1="74" y2="74" class="floor"/>
    ${limbs.map((points) => `<polyline points="${points}"/>`).join('')}
    <circle cx="${head[0]}" cy="${head[1]}" r="6"/>
  </svg>`;
}
