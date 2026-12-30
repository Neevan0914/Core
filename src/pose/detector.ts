import { PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Pose } from './body';

/**
 * URL of a file in public/. The single-file build (scripts/build-single.mjs)
 * embeds these in the page as gzipped base64, so look there first.
 */
async function asset(path: string): Promise<string> {
  const embedded = document.getElementById(`asset:${path}`);
  if (!embedded) return new URL(path, document.baseURI).href;
  const bytes = Uint8Array.from(atob(embedded.textContent!.trim()), (c) => c.charCodeAt(0));
  const unzipped = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const type = path.endsWith('.js') ? 'text/javascript' : path.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
  return URL.createObjectURL(new Blob([await new Response(unzipped).arrayBuffer()], { type }));
}

export interface PoseDetector {
  /** `t` must increase from call to call. Returns null when nobody is in view. */
  detect(video: HTMLVideoElement, t: number): Pose | null;
  close(): void;
}

/** Loads the pose model. Everything runs on-device; no video leaves the browser. */
export async function createDetector(): Promise<PoseDetector> {
  const [wasmLoaderPath, wasmBinaryPath, modelAssetPath] = await Promise.all([
    asset('wasm/vision_wasm_internal.js'),
    asset('wasm/vision_wasm_internal.wasm'),
    asset('models/pose_landmarker_full.task'),
  ]);
  const fileset = { wasmLoaderPath, wasmBinaryPath };
  const create = (delegate: 'GPU' | 'CPU') =>
    PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.6,
      minPosePresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    });
  const landmarker = await create('GPU').catch(() => create('CPU'));
  return {
    detect(video, t) {
      const { landmarks, worldLandmarks } = landmarker.detectForVideo(video, t);
      return landmarks[0] && worldLandmarks[0] ? { image: landmarks[0], world: worldLandmarks[0] } : null;
    },
    close: () => landmarker.close(),
  };
}
