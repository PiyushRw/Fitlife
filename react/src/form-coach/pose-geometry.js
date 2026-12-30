const SIDE_POINTS = { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 }
const MIN_VISIBILITY = .55

export const visible = (point) => Boolean(point && point.visibility >= MIN_VISIBILITY)
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

export function angle(a, b, c) {
  const length = distance(a, b) * distance(c, b)
  if (length < 1e-6) return NaN
  const dot = (a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y)
  return Math.acos(Math.max(-1, Math.min(1, dot / length))) * 180 / Math.PI
}

const torso = ({ shoulder, hip }) => visible(shoulder) && visible(hip) && distance(shoulder, hip) > .045

function pairWidth(a, b, scale) {
  if (!a || !b) return null
  return { width: Math.abs(a.x - b.x) / scale, depth: Math.abs(a.z - b.z) / scale }
}

export function observePose(landmarks, aspectRatio = 1) {
  if (!Array.isArray(landmarks) || landmarks.length !== 33) return null
  const read = (index) => {
    const p = landmarks[index]
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null
    const inFrame = p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
    return {
      x: p.x * aspectRatio, y: p.y, z: Number.isFinite(p.z) ? p.z * aspectRatio : 0,
      visibility: inFrame && Number.isFinite(p.visibility) ? p.visibility : 0,
    }
  }
  const sides = [0, 1].map((side) => Object.fromEntries(
    Object.entries(SIDE_POINTS).map(([part, index]) => [part, read(index + side)]),
  ))
  const scales = sides.filter(torso).map(({ shoulder, hip }) => distance(shoulder, hip))
  if (!scales.length) return null
  const scale = scales.reduce((a, b) => a + b, 0) / scales.length
  const [left, right] = sides
  // Occluded far-side joint estimates can help infer side view, but never enter scored angles.
  const widths = ['shoulder', 'hip'].map((part) => pairWidth(left[part], right[part], scale)).filter(Boolean)
  let view = null
  if (widths.length === 2) {
    const [shoulder, hip] = widths
    if (shoulder.width < .46 && hip.width < .42 &&
        (shoulder.width < .25 || shoulder.depth > shoulder.width)) view = 'side'
    if (sides.every(torso) && shoulder.width > .60 && shoulder.depth < shoulder.width * .7 &&
        hip.depth < Math.max(hip.width, .20)) view = 'front'
  }
  return { sides, scale, view }
}

export function usableSides(observation, required) {
  const sides = observation.sides.filter((side) =>
    torso(side) && required.every((part) => visible(side[part])),
  )
  return sides.sort((a, b) => quality(b, required) - quality(a, required) || a.shoulder.z - b.shoulder.z)
}

function quality(side, joints) {
  return Math.min(side.shoulder.visibility, side.hip.visibility, ...joints.map((part) => side[part].visibility))
}
