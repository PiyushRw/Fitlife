import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

// Keep the loader/binary on the same exact release as the npm JS wrapper.
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

async function initialize() {
  try {
    const files = await FilesetResolver.forVisionTasks(WASM);
    const pose = await PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' },
      runningMode: 'VIDEO', numPoses: 1, outputSegmentationMasks: false,
    });
    self.onmessage = ({ data }) => {
      if (data.type !== 'frame') return;
      const { image, timestamp } = data;
      const start = performance.now();
      try {
        const { landmarks } = pose.detectForVideo(image, timestamp);
        self.postMessage({ type: 'result', landmarks: landmarks[0] ?? [], timestamp, inferenceMs: performance.now() - start });
      } catch {
        self.postMessage({ type: 'error' });
      } finally {
        image.close();
      }
    };
    self.postMessage({ type: 'ready' });
  } catch {
    self.postMessage({ type: 'error' });
  }
}

initialize();
