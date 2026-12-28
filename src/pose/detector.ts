import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark } from './body';

const asset = (path: string) => new URL(path, document.baseURI).href;

export interface PoseDetector {
  /** `t` must increase from call to call. Returns null when nobody is in view. */
  detect(video: HTMLVideoElement, t: number): Landmark[] | null;
  close(): void;
}

/** Loads the pose model. Everything runs on-device; no video leaves the browser. */
export async function createDetector(): Promise<PoseDetector> {
  const fileset = await FilesetResolver.forVisionTasks(asset('wasm'));
  const create = (delegate: 'GPU' | 'CPU') =>
    PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: asset('models/pose_landmarker_full.task'), delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.6,
      minPosePresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    });
  const landmarker = await create('GPU').catch(() => create('CPU'));
  return {
    detect: (video, t) => landmarker.detectForVideo(video, t).landmarks[0] ?? null,
    close: () => landmarker.close(),
  };
}
