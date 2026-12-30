const EDGES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [24, 26],
  [25, 27], [26, 28], [27, 29], [29, 31], [28, 30], [30, 32],
];
const JOINTS = [...new Set(EDGES.flat())];

export function drawPose(canvas, video, pose = []) {
  if (!canvas) return;
  const width = video?.videoWidth || canvas.width;
  const height = video?.videoHeight || canvas.height;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  const visible = point => point && Number.isFinite(point.x) && Number.isFinite(point.y) && (point.visibility ?? 1) >= .55;
  ctx.strokeStyle = '#d3f575';
  ctx.lineWidth = Math.max(2, width / 220);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [a, b] of EDGES) {
    const start = pose[a];
    const end = pose[b];
    if (!visible(start) || !visible(end)) continue;
    ctx.moveTo(start.x * width, start.y * height);
    ctx.lineTo(end.x * width, end.y * height);
  }
  ctx.stroke();
  ctx.fillStyle = '#fff';
  for (const index of JOINTS) {
    const point = pose[index];
    if (!visible(point)) continue;
    ctx.beginPath();
    ctx.arc(point.x * width, point.y * height, Math.max(3, width / 145), 0, 2 * Math.PI);
    ctx.fill();
  }
}
