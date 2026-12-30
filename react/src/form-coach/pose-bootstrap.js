// MediaPipe's WASM loader uses importScripts and must run in a classic worker.
// Load the Vite-processed runtime inside that worker, not on the page.
self.onmessage = async ({ data }) => {
  if (data.type !== 'init') return;
  try {
    await import(data.runtimeUrl);
  } catch {
    self.postMessage({ type: 'error' });
  }
};
