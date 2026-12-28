import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './style.css';
import { EXERCISES } from './exercises';
import { Feedback } from './ui/feedback';
import { renderHome } from './ui/home';
import { renderWorkout } from './ui/workout';

const root = document.querySelector<HTMLElement>('#app')!;
const feedback = new Feedback();
let dispose: (() => void) | null = null;

/** The hash is the route, so the browser's back button leaves a workout. */
function route(): void {
  dispose?.();
  dispose = null;
  const exercise = EXERCISES.find((e) => `#${e.id}` === location.hash);
  if (exercise) {
    dispose = renderWorkout(root, exercise, feedback, () => { location.hash = ''; });
  } else {
    renderHome(root, (picked) => { location.hash = picked.id; });
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route();
