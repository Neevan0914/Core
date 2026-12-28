import type { Exercise } from '../engine/types';
import { gluteBridge } from './gluteBridge';
import { jumpingJack } from './jumpingJack';
import { plank } from './plank';
import { pushUp } from './pushUp';
import { sidePlank } from './sidePlank';
import { jumpSquat, squat } from './squat';

export const EXERCISES: readonly Exercise[] = [
  pushUp, jumpingJack, squat, jumpSquat, plank, sidePlank, gluteBridge,
];
