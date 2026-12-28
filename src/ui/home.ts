import type { Exercise } from '../engine/types';
import { EXERCISES } from '../exercises';
import { loadHistory, type SetRecord } from '../history';
import { formatTime, h } from './dom';
import { pictogram } from './pictogram';

const isToday = (at: number) => new Date(at).toDateString() === new Date().toDateString();

function todaysTotal(exercise: Exercise, sets: SetRecord[]): string | null {
  const mine = sets.filter((s) => s.exercise === exercise.id);
  if (!mine.length) return null;
  return exercise.kind === 'reps'
    ? `${mine.reduce((n, s) => n + s.reps, 0)} today`
    : `${formatTime(Math.max(...mine.map((s) => s.heldMs)))} best today`;
}

export function renderHome(root: HTMLElement, onPick: (exercise: Exercise) => void): void {
  const today = loadHistory().filter((s) => isToday(s.at));

  const card = (exercise: Exercise) => {
    const total = todaysTotal(exercise, today);
    const picture = h('span', { class: 'card-picture' });
    picture.innerHTML = pictogram(exercise.id);
    return h(
      'li', {},
      h(
        'button', { class: 'card', type: 'button', onclick: () => onPick(exercise) },
        picture,
        h('span', { class: 'card-name' }, exercise.name),
        total && h('span', { class: 'card-total' }, total),
      ),
    );
  };

  const group = (title: string, note: string, kind: Exercise['kind']) =>
    h(
      'section', { class: 'group' },
      h('div', { class: 'group-head' }, h('h2', {}, title), h('p', {}, note)),
      h('ul', { class: `cards cards-${kind}` }, ...EXERCISES.filter((e) => e.kind === kind).map(card)),
    );

  root.replaceChildren(
    h(
      'main', { class: 'home' },
      h(
        'header', { class: 'home-head' },
        h('h1', {}, 'Only good reps count.'),
        h('p', {}, 'Pick an exercise and prop up your camera. Video stays on this device.'),
      ),
      group('Counted', 'A rep with bad form is skipped. Fix it and carry on.', 'reps'),
      group('Timed', 'The clock runs while your form holds, and stops when it breaks.', 'hold'),
    ),
  );
}
