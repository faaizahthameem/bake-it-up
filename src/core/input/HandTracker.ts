import type { HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

const TASKS_VERSION = '0.10.14';
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VERSION}/wasm`;
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export type TrackerStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface HandFrame {
  /** 21 landmarks in normalized video coords (NOT mirrored). */
  landmarks: NormalizedLandmark[];
  /** Thumb–index distance divided by palm size: ~0.1 pinched, ~0.6+ open. */
  pinchRatio: number;
  time: number;
}

/**
 * Wraps webcam capture + MediaPipe HandLandmarker. Purely a data source:
 * gesture interpretation (smoothing, pinch hysteresis, dropout) lives in
 * InputController so every stage shares one tuned behaviour.
 */
export class HandTracker {
  readonly video: HTMLVideoElement;
  status: TrackerStatus = 'idle';
  error = '';
  latest: HandFrame | null = null;
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private lastVideoTime = -1;
  private startPromise: Promise<void> | null = null;

  constructor() {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
    this.video.autoplay = true;
  }

  get aspect() { return (this.video.videoWidth || 640) / (this.video.videoHeight || 480); }

  start(): Promise<void> {
    if (this.startPromise) return this.startPromise;
    this.status = 'loading';
    this.startPromise = (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Webcam not supported in this browser');
        const [stream, landmarker] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user', frameRate: { ideal: 30 } },
            audio: false,
          }),
          this.landmarker ?? this.createLandmarker(),
        ]);
        this.stream = stream;
        this.landmarker = landmarker;
        this.video.srcObject = stream;
        await this.video.play();
        this.status = 'ready';
      } catch (e) {
        this.status = 'error';
        this.error = e instanceof Error ? e.message : String(e);
        this.startPromise = null;
        this.stop();
        throw e;
      }
    })();
    return this.startPromise;
  }

  private async createLandmarker(): Promise<HandLandmarker> {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
    const opts = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO' as const,
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    try {
      return await HandLandmarker.createFromOptions(fileset, opts('GPU'));
    } catch {
      return await HandLandmarker.createFromOptions(fileset, opts('CPU'));
    }
  }

  /** Runs detection if a new video frame is available. Returns true if `latest` was refreshed. */
  poll(now: number): boolean {
    if (this.status !== 'ready' || !this.landmarker) return false;
    const v = this.video;
    if (v.readyState < 2 || v.currentTime === this.lastVideoTime) return false;
    this.lastVideoTime = v.currentTime;
    const res = this.landmarker.detectForVideo(v, now);
    const lm = res.landmarks?.[0];
    if (!lm) { this.latest = null; return true; }
    const ax = this.aspect;
    const d = (a: NormalizedLandmark, b: NormalizedLandmark) => Math.hypot((a.x - b.x) * ax, a.y - b.y);
    const palm = Math.max(1e-4, d(lm[0], lm[9]));
    this.latest = { landmarks: lm, pinchRatio: d(lm[4], lm[8]) / palm, time: now };
    return true;
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.latest = null;
    if (this.status === 'ready') this.status = 'idle';
    this.startPromise = null;
  }
}
