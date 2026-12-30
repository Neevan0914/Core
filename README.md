# Core

A workout tracker that watches you through your camera and only counts what you do with correct form. Pose estimation (MediaPipe Pose Landmarker) runs entirely in the browser; no video is uploaded or stored.

| Counted in reps | Timed |
| --- | --- |
| Push-ups, jumping jacks, squats, jump squats | Plank, side plank, glute bridge |

- **Reps:** a rep with a form fault is skipped and you're told why. The total stays put, and the next good rep adds to it.
- **Timed holds:** the clock starts after one second of correct form and ends for good when form breaks. Only correctly held time is credited.

## Run it

```bash
npm install
npm run dev
```

Open the printed URL and allow the camera. You can also pick a video file instead.

Browsers only allow camera access on `localhost` or over HTTPS. To use it on a phone, run `npm run build` and put `dist/` on any static HTTPS host.

For a single file you can open directly or send to someone, run `npm run build:single` and use `dist-single/core-workout.html`. Open it in desktop Chrome or Edge.

## Camera setup

Get your whole body in frame and keep the camera still. The angle is flexible: joint positions are estimated in 3D, so side-on, diagonal and front-on views all work.

- **Best from the side or diagonally:** push-ups, squats, jump squats, plank, glute bridge
- **Best with your chest roughly facing the camera:** jumping jacks, side plank

## What counts as correct

| Exercise | Requirements | Tuning |
| --- | --- | --- |
| Push-up | Elbows to about 90°, arms close to straight at the top, no sagging or piked hips, straight legs | `pushUp.ts`, `horizontal.ts` |
| Jumping jack | Both arms overhead while feet are wide, then arms down and feet together | `jumpingJack.ts` |
| Squat | Thighs close to level with the floor, torso not folded forward, heels down, stand tall | `squat.ts` |
| Jump squat | Squat depth and torso as above, then both feet leave the floor | `squat.ts` |
| Plank | Shoulders, hips and ankles in line, shoulders over elbows or hands, straight legs | `plank.ts`, `horizontal.ts` |
| Side plank | Hips up in line, shoulders stacked over the arm, straight legs | `sidePlank.ts` |
| Glute bridge | Hips in line with shoulders and knees, knees bent 40 to 130° | `gluteBridge.ts` |

Thresholds live in `src/exercises/`. A fault must persist (250 ms for reps, 450 ms for holds) before it counts, so estimator jitter isn't mistaken for bad form.

## Code layout

- `src/pose/`: model wrapper, joints and angle maths
- `src/engine/`: `RepCounter` and `HoldTimer`, which know nothing about specific exercises
- `src/exercises/`: one definition per exercise, as rules over joint measurements
- `src/ui/`: screens, skeleton overlay, voice and sound feedback
- `tests/`: synthetic poses played through every exercise (`npm test`)

This is a training aid, not medical or coaching advice. A single camera can't see everything.
