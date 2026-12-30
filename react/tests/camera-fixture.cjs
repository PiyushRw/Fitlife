function installFixtures(mode) {
  const NativeWorker = window.Worker;
  const getMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  const test = window.coachFixture = { calls: 0, workers: 0, terminations: 0, stopped: 0, frames: 0, outstanding: 0, peak: 0 };
  localStorage.setItem('fitlife_token', 'fake-form-coach-token');
  navigator.mediaDevices.getUserMedia = async constraints => {
    test.calls++;
    test.constraints = constraints;
    if (mode === 'denied') throw new DOMException('denied', 'NotAllowedError');
    if (mode === 'late') await new Promise(resolve => { test.release = resolve; });
    const stream = await getMedia(constraints);
    for (const track of stream.getTracks()) {
      const stop = track.stop.bind(track);
      track.stop = () => { test.stopped++; stop(); };
    }
    return stream;
  };
  window.Worker = class extends EventTarget {
    constructor(url, options) {
      super();
      test.workers++;
      if (mode === 'real') {
        this.real = new NativeWorker(url, options);
        for (const type of ['message', 'error']) this.real.addEventListener(type, event => this.dispatchEvent(new MessageEvent(type, { data: event.data })));
      }
    }
    postMessage(message, transfer) {
      if (message.type === 'frame') test.frames++;
      if (this.real) { this.real.postMessage(message, transfer); return; }
      if (message.type === 'init') queueMicrotask(() => this.emit({ type: mode === 'worker-fail' ? 'error' : 'ready' }));
      if (message.type === 'frame') {
        message.image.close();
        test.peak = Math.max(test.peak, ++test.outstanding);
        setTimeout(() => {
          test.outstanding--;
          let landmarks = [];
          if (test.squatFrame != null) {
            const low = test.squatFrame >= 6 && test.squatFrame < 12;
            test.squatFrame++;
            const points = low ? [[.42,.42],[.40,.41],[.40,.54],[.32,.65],[.49,.70],[.40,.88]] : [[.40,.28],[.40,.41],[.40,.54],[.40,.53],[.40,.70],[.40,.88]];
            landmarks = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: 0 }));
            for (const [i, [x, y]] of points.entries()) {
              const joint = [11, 13, 15, 23, 25, 27][i];
              landmarks[joint] = { x, y, z: -.06, visibility: 1 };
              landmarks[joint + 1] = { x: x + .025, y, z: .10, visibility: 1 };
            }
          }
          this.emit({ type: 'result', timestamp: message.timestamp, landmarks, inferenceMs: 200 });
        }, 200);
      }
    }
    emit(data) { if (!this.terminated) this.dispatchEvent(new MessageEvent('message', { data })); }
    terminate() { this.terminated = true; test.terminations++; this.real?.terminate(); }
  };
}

module.exports = installFixtures;
