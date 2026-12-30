import type { Exercise, Snapshot, Tone, Tracker } from '../engine/types';
import { saveSet } from '../history';
import { Body, type Landmark, type Pose } from '../pose/body';
import { createDetector, type PoseDetector } from '../pose/detector';
import { formatTime, h } from './dom';
import type { Feedback } from './feedback';
import { pictogram } from './pictogram';
import { drawSkeleton } from './skeleton';

/** How long the reason for a skipped rep stays up before live cues resume. */
const REJECT_NOTICE_MS = 2200;
const TIME_CALL_MS = 15_000;

// Loading the model takes seconds, so keep one for the life of the page.
let detectorPromise: Promise<PoseDetector> | null = null;
/** MediaPipe rejects timestamps that go backwards, across all videos it sees. */
let lastDetectorT = 0;

function getDetector(): Promise<PoseDetector> {
  detectorPromise ??= createDetector().catch((error) => {
    detectorPromise = null;
    throw error;
  });
  return detectorPromise;
}

function cameraError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (!navigator.mediaDevices) return 'The camera only works over HTTPS or on localhost.';
  if (name === 'NotAllowedError') return 'Camera access is blocked. Allow it in your browser’s site settings, then try again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera found. Connect one, or use a video file.';
  if (name === 'NotReadableError') return 'Another app is using the camera. Close it, then try again.';
  return 'The camera couldn’t start. Try again, or use a video file.';
}

/** Mounts the workout screen. Returns a function that tears it down. */
export function renderWorkout(root: HTMLElement, exercise: Exercise, feedback: Feedback, onExit: () => void): () => void {
  const isReps = exercise.kind === 'reps';
  let tracker: Tracker = exercise.createTracker();
  let latest: Snapshot | null = null;
  let detector: PoseDetector | null = null;
  let stream: MediaStream | null = null;
  let fileUrl: string | null = null;
  let facing: 'user' | 'environment' = 'user';
  let frameHandle = 0;
  let lastVideoTime = -1;
  let running = false;
  let disposed = false;
  let notice: { cue: string; until: number } | null = null;
  let nextTimeCall = TIME_CALL_MS;
  let wakeLock: WakeLockSentinel | null = null;
  /** Bumped whenever the source changes, so slow async starts can tell they're stale. */
  let sourceId = 0;

  const video = h('video', { playsinline: true, muted: true });
  video.muted = true;
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const cue = h('p', { class: 'cue', role: 'status' });
  const count = h('div', { class: 'count' }, isReps ? '0' : formatTime(0));
  const unit = h('div', { class: 'unit' }, isReps ? 'good reps' : 'held');
  const skipped = h('div', { class: 'skipped' });
  const panel = h('div', { class: 'panel' });
  const fileInput = h('input', {
    type: 'file', accept: 'video/*', hidden: true,
    onchange: () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (file) void startFile(file);
    },
  });

  const muteButton = h('button', { type: 'button', class: 'tool', onclick: () => { feedback.toggle(); syncMute(); } });
  const syncMute = () => {
    muteButton.textContent = feedback.muted ? 'Sound off' : 'Sound on';
    muteButton.setAttribute('aria-pressed', String(!feedback.muted));
  };
  syncMute();
  const flipButton = h('button', {
    type: 'button', class: 'tool',
    onclick: () => { facing = facing === 'user' ? 'environment' : 'user'; void startCamera(); },
  }, 'Flip camera');
  const finishButton = h('button', { type: 'button', class: 'button finish', onclick: () => finish() }, 'Finish set');

  const screen = h(
    'main', { class: 'workout', 'data-kind': exercise.kind, 'data-tone': 'neutral' },
    h('div', { class: 'stage' }, video, canvas, panel),
    h(
      'aside', { class: 'board' },
      h(
        'div', { class: 'board-top' },
        h('button', { type: 'button', class: 'tool', onclick: () => { save(); onExit(); } }, '← Exercises'),
        flipButton, muteButton,
      ),
      h('h1', {}, exercise.name),
      h('div', { class: 'score' }, count, unit, skipped),
      cue,
      finishButton,
    ),
    fileInput,
  );
  root.replaceChildren(screen);

  const setTone = (tone: Tone) => { screen.dataset.tone = tone; };

  function showPanel(...content: (Node | string)[]): void {
    panel.replaceChildren(...content);
    panel.hidden = false;
    finishButton.hidden = true;
    cue.textContent = '';
  }

  function hidePanel(): void {
    panel.hidden = true;
    finishButton.hidden = false;
  }

  const fileButton = () =>
    h('button', { type: 'button', class: 'button quiet', onclick: () => fileInput.click() }, 'Use a video file');

  function showIntro(): void {
    const picture = h('div', { class: 'panel-picture' });
    picture.innerHTML = pictogram(exercise.id);
    showPanel(
      picture,
      h('p', { class: 'panel-camera' }, exercise.camera),
      h('ul', { class: 'rules' }, ...exercise.rules.map((r) => h('li', {}, r))),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'button', onclick: () => void startCamera() }, 'Start camera'),
        fileButton()),
    );
  }

  function showError(message: string, retry: () => void): void {
    stopSource();
    setTone('neutral');
    showPanel(
      h('p', { class: 'panel-title', role: 'alert' }, message),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'button', onclick: retry }, 'Try again'), fileButton()),
    );
  }

  function resetSet(): void {
    tracker = exercise.createTracker();
    latest = null;
    notice = null;
    nextTimeCall = TIME_CALL_MS;
    count.textContent = isReps ? '0' : formatTime(0);
    skipped.textContent = '';
    setTone('neutral');
  }

  function stopSource(): void {
    sourceId++;
    running = false;
    cancelAnimationFrame(frameHandle);
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    video.pause();
    video.srcObject = null;
    video.removeAttribute('src');
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl = null;
    canvas.width = canvas.width; // clears the last skeleton
    void wakeLock?.release().catch(() => {});
    wakeLock = null;
  }

  /** Shared start-up: loads the model, attaches a source, then begins tracking. */
  async function start(attach: () => Promise<void>, describe: (e: unknown) => string, retry: () => void): Promise<void> {
    feedback.unlock();
    save();
    stopSource();
    resetSet();
    const id = sourceId;
    showPanel(h('p', { class: 'panel-title', role: 'status' }, 'Getting ready…'));
    try {
      await attach();
    } catch (error) {
      if (id === sourceId) showError(describe(error), retry);
      return;
    }
    if (id !== sourceId) return;
    try {
      detector = await getDetector();
    } catch {
      if (id === sourceId) showError('The pose model couldn’t load. Check your connection, then try again.', retry);
      return;
    }
    if (id !== sourceId) return;
    try {
      await video.play();
    } catch (error) {
      if (id === sourceId) showError(describe(error), retry);
      return;
    }
    if (id !== sourceId) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    hidePanel();
    lastVideoTime = -1;
    running = true;
    void keepAwake();
    frameHandle = requestAnimationFrame(onFrame);
  }

  function startCamera(): Promise<void> {
    return start(async () => {
      const id = sourceId;
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (id !== sourceId || disposed) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = media;
      const actual = media.getVideoTracks()[0]?.getSettings().facingMode;
      screen.classList.toggle('mirrored', (actual ?? facing) !== 'environment');
      flipButton.hidden = false;
      video.srcObject = media;
    }, cameraError, () => void startCamera());
  }

  function startFile(file: File): Promise<void> {
    return start(async () => {
      screen.classList.remove('mirrored');
      flipButton.hidden = true;
      fileUrl = URL.createObjectURL(file);
      video.src = fileUrl;
    }, () => 'This video can’t be played here. Try an MP4 or WebM file.', () => void startFile(file));
  }

  async function keepAwake(): Promise<void> {
    try {
      wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
      if (!running) void wakeLock?.release();
    } catch {
      // Not supported or refused (e.g. low battery): the workout still works.
    }
  }

  function onFrame(now: number): void {
    if (!running || !detector) return;
    if (video.currentTime !== lastVideoTime && video.videoWidth) {
      lastVideoTime = video.currentTime;
      // Rotating a phone changes the stream's shape mid-set.
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
      lastDetectorT = Math.max(lastDetectorT + 1, Math.round(now));
      let pose: Pose | null;
      try {
        pose = detector.detect(video, lastDetectorT);
      } catch (error) {
        console.error(error);
        detector.close();
        detector = null;
        detectorPromise = null;
        save();
        showError('Tracking stopped unexpectedly.', () => void startCamera());
        return;
      }
      const body = pose && new Body(pose, video.videoWidth / video.videoHeight, exercise.plane);
      // A file is timed by its own clock, so slow devices still measure it right.
      const t = fileUrl ? video.currentTime * 1000 : now;
      show(tracker.update(body, t), pose?.image ?? null, now);
    }
    if (running && fileUrl && video.ended) finish();
    if (running) frameHandle = requestAnimationFrame(onFrame);
  }

  function show(s: Snapshot, landmarks: readonly Landmark[] | null, now: number): void {
    latest = s;
    for (const event of s.events) {
      feedback.handle(event);
      if (event.type === 'reject') notice = { cue: `Not counted. ${event.cue}`, until: now + REJECT_NOTICE_MS };
      if (event.type === 'rep') {
        notice = null;
        count.animate?.([{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
      }
    }
    if (notice && now > notice.until) notice = null;

    const tone = notice ? 'bad' : s.tone;
    setTone(tone);
    drawSkeleton(canvas, landmarks, tone);
    const text = notice?.cue ?? s.cue;
    if (cue.textContent !== text) cue.textContent = text;
    count.textContent = isReps ? String(s.reps) : formatTime(s.heldMs);
    skipped.textContent = s.rejected ? `${s.rejected} not counted` : '';

    if (!isReps && s.heldMs >= nextTimeCall) {
      feedback.say(`${nextTimeCall / 1000} seconds`);
      nextTimeCall += TIME_CALL_MS;
    }
    if (s.ended) finish();
  }

  /** Records the set once; safe to call from every exit path. */
  function save(): void {
    const s = latest;
    latest = null;
    if (!s || !(s.reps || s.rejected || s.heldMs)) return;
    saveSet({ exercise: exercise.id, at: Date.now(), reps: s.reps, rejected: s.rejected, heldMs: Math.round(s.heldMs) });
  }

  function finish(): void {
    const s = latest;
    const wasFile = fileUrl !== null;
    save();
    stopSource();
    let title: string;
    let detail: string;
    if (isReps) {
      const reps = s?.reps ?? 0;
      title = `${reps} good ${reps === 1 ? 'rep' : 'reps'}`;
      detail = s?.rejected ? `${s.rejected} not counted because of form.` : reps ? 'Every rep counted.' : 'No reps tracked this time.';
    } else {
      title = `${formatTime(s?.heldMs ?? 0)} held`;
      detail = s?.ended ? `Timer stopped: ${s.cue}` : s?.heldMs ? 'Your form held to the end.' : 'The timer never started. It needs correct form for one second first.';
    }
    setTone(s?.ended ? 'bad' : 'neutral');
    showPanel(
      h('p', { class: 'panel-title', role: 'status' }, title),
      h('p', { class: 'panel-camera' }, detail),
      h('div', { class: 'actions' },
        wasFile
          ? h('button', { type: 'button', class: 'button', onclick: () => fileInput.click() }, 'Choose another video')
          : h('button', { type: 'button', class: 'button', onclick: () => void startCamera() }, 'Go again'),
        h('button', { type: 'button', class: 'button quiet', onclick: onExit }, 'Done')),
    );
  }

  // Browsers drop the wake lock when the page is hidden.
  const onVisible = () => { if (document.visibilityState === 'visible' && running) void keepAwake(); };
  document.addEventListener('visibilitychange', onVisible);

  flipButton.hidden = true;
  showIntro();
  // Warm the model while the user reads the instructions; start() reports failures.
  getDetector().catch(() => {});

  return () => {
    disposed = true;
    save();
    stopSource();
    feedback.stop();
    document.removeEventListener('visibilitychange', onVisible);
  };
}
