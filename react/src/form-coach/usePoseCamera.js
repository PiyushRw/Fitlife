import { useCallback, useEffect, useRef } from 'react';
import bootstrap from './pose-bootstrap.js?raw';
import runtimeUrl from './pose.worker.js?worker&url';

const CAMERA = { audio: false, video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } } };
const MODEL_ERROR = 'Pose tracking could not load or stopped responding. Check your connection and try again.';

function cameraError(error) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'Camera permission was denied. Allow camera access in your browser settings, then try again.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No compatible camera was found. Connect a camera and try again.';
    case 'AbortError':
    case 'NotReadableError':
      return 'The camera could not be started. Close other apps using it and try again.';
    default:
      return 'The camera could not be started. Check the connection and try again.';
  }
}

function stopTracks(stream) {
  stream?.getTracks().forEach(track => track.stop());
}

export function usePoseCamera(videoRef) {
  const current = useRef(null);
  const stop = useCallback(() => {
    const session = current.current;
    if (!session) return;
    current.current = null;
    cancelAnimationFrame(session.animation);
    clearTimeout(session.timeout);
    session.worker?.terminate();
    if (session.workerUrl) URL.revokeObjectURL(session.workerUrl);
    session.stream?.getTracks().forEach(track => track.removeEventListener('ended', session.onEnded));
    stopTracks(session.stream);
    if (session.video.srcObject === session.stream) {
      session.video.pause();
      session.video.srcObject = null;
    }
  }, []);
  useEffect(() => stop, [stop]);

  const start = useCallback(async ({ onLoading, onReady, onFrame, onError }) => {
    const video = videoRef.current;
    if (!video || current.current) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      onError('Camera access requires a supported browser on HTTPS or localhost.');
      return;
    }
    if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) {
      onError('Local pose tracking is not supported in this browser. Try a current browser.');
      return;
    }
    const session = { video };
    current.current = session;
    const active = () => current.current === session;
    const fail = message => {
      if (!active()) return;
      stop();
      onError(message);
    };
    const armTimeout = (message, ms) => {
      clearTimeout(session.timeout);
      session.timeout = window.setTimeout(() => fail(message), ms);
    };
    session.onEnded = () => fail('The camera disconnected or access was revoked. Reconnect it and try again.');
    try {
      const stream = await navigator.mediaDevices.getUserMedia(CAMERA);
      if (!active()) { stopTracks(stream); return; }
      session.stream = stream;
      for (const track of stream.getVideoTracks()) track.addEventListener('ended', session.onEnded, { once: true });
      video.srcObject = stream;
      onLoading();
      armTimeout('The camera is not providing video. Check your camera and try again.', 8000);
      await video.play();
      if (!active()) return;
    } catch (error) {
      fail(cameraError(error));
      return;
    }

    try {
      session.workerUrl = URL.createObjectURL(new Blob([bootstrap], { type: 'text/javascript' }));
      const worker = new Worker(session.workerUrl, { name: 'fitlife-pose' });
      session.worker = worker;
      let pending = false;
      let lastFrame = -Infinity;
      let lastVideoTime = -1;
      let average = 50;
      let edge = 448;
      const tick = async timestamp => {
        if (!active()) return;
        session.animation = requestAnimationFrame(tick);
        const interval = Math.max(66, Math.min(210, average * 1.25));
        if (pending || timestamp - lastFrame < interval || video.readyState < 2 || video.currentTime === lastVideoTime) return;
        pending = true;
        lastFrame = timestamp;
        lastVideoTime = video.currentTime;
        const scale = Math.min(1, edge / Math.max(video.videoWidth, video.videoHeight));
        armTimeout(MODEL_ERROR, 6000);
        let image;
        try {
          image = await createImageBitmap(video, {
            resizeWidth: Math.max(1, Math.round(video.videoWidth * scale)),
            resizeHeight: Math.max(1, Math.round(video.videoHeight * scale)), resizeQuality: 'low',
          });
          if (!active()) { image.close(); return; }
          worker.postMessage({ type: 'frame', image, timestamp }, [image]);
        } catch {
          image?.close();
          fail('Could not read a camera frame. Try restarting the camera.');
        }
      };
      worker.addEventListener('error', event => { event.preventDefault(); fail(MODEL_ERROR); });
      worker.addEventListener('messageerror', () => fail(MODEL_ERROR));
      worker.addEventListener('message', ({ data }) => {
        if (!active()) return;
        if (data.type === 'error') { fail(MODEL_ERROR); return; }
        if (data.type === 'ready') {
          clearTimeout(session.timeout);
          onReady();
          session.animation = requestAnimationFrame(tick);
        } else if (data.type === 'result') {
          clearTimeout(session.timeout);
          pending = false;
          average = .8 * average + .2 * data.inferenceMs;
          if (average > 105) edge = Math.max(288, edge - 32);
          else if (average < 44) edge = Math.min(448, edge + 16);
          onFrame(data.landmarks, data.timestamp);
        }
      });
      armTimeout(MODEL_ERROR, 45000);
      worker.postMessage({ type: 'init', runtimeUrl: new URL(runtimeUrl, window.location.href).href });
    } catch {
      fail(MODEL_ERROR);
    }
  }, [stop, videoRef]);

  return { start, stop };
}
