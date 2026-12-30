import { angle, distance, usableSides, visible } from './pose-geometry.js'

export const EXERCISES = Object.freeze(Object.fromEntries(Object.entries({
  squat: { label: 'Squat', position: 'Side view' },
  'push-up': { label: 'Push-up', position: 'Side view' },
  'bicep-curl': { label: 'Bicep curl', position: 'Side or front view' },
  lunge: { label: 'Lunge', position: 'Side view with both feet visible' },
  'shoulder-press': { label: 'Shoulder press', position: 'Front view' },
  plank: { label: 'Plank', position: 'Side view' },
}).map(([id, metadata]) => [id, Object.freeze(metadata)])))

const legs = ['knee', 'ankle']
const arms = ['elbow', 'wrist']
const upright = (side, s) => side.hip.y - side.shoulder.y > .60 * s
const horizontal = (side, s) => Math.abs(side.ankle.x - side.shoulder.x) > 1.8 * s &&
  Math.abs(side.ankle.y - side.shoulder.y) < 1.15 * s &&
  Math.abs(side.hip.x - side.shoulder.x) > .68 * s && angle(side.hip, side.knee, side.ankle) > 137

function hipsCue({ shoulder, hip, ankle }, s) {
  const ratio = (hip.x - shoulder.x) / (ankle.x - shoulder.x)
  const drift = hip.y - (shoulder.y + (ankle.y - shoulder.y) * ratio)
  if (drift > .22 * s) return 'Lift your hips slightly to keep your body in line.'
  if (drift < -.24 * s) return 'Lower your hips slightly to keep your body in line.'
  return ''
}

function rep(phase, cue, issue = '', evidence = phase !== 'ready') {
  return { phase, cue: issue || cue, issue, evidence }
}

const kneePhase = (a, depth) => a >= 155 ? 'ready' : a <= depth ? 'target' : 'moving'

function squat(obs) {
  if (obs.view !== 'side') return null
  const { scale: s } = obs
  const [side] = usableSides(obs, legs)
  if (!side || !upright(side, s)) return null
  const { shoulder, hip, knee, ankle } = side
  const kneeAngle = angle(hip, knee, ankle)
  if (!Number.isFinite(kneeAngle)) return null
  const bothFeet = obs.sides.every(({ ankle }) => visible(ankle))
  // A wide fore/aft split is not a squat, even with one bent knee.
  if (bothFeet && Math.abs(obs.sides[0].ankle.x - obs.sides[1].ankle.x) > .52 * s) return null
  const phase = kneePhase(kneeAngle, 113)
  const issue = phase !== 'ready' && Math.abs(hip.x - shoulder.x) > .68 * s
    ? 'Keep your chest a little more upright.' : ''
  return rep(phase, phase === 'ready' ? 'Sit your hips back to start the squat.' :
    phase === 'target' ? 'Drive through your feet to stand.' : 'Lower with control.', issue,
  phase !== 'ready' && bothFeet && kneeAngle < 143)
}

function lunge(obs) {
  if (obs.view !== 'side') return null
  const { scale: s } = obs
  const sides = usableSides(obs, legs).filter((side) => upright(side, s))
  if (sides.length !== 2) return null
  const [a, b] = sides
  const angles = sides.map(({ hip, knee, ankle }) => angle(hip, knee, ankle))
  if (!angles.every(Number.isFinite)) return null
  const separation = Math.abs(a.ankle.x - b.ankle.x) / s
  // Closed stance can arm/complete stepping lunges but cannot be their depth phase.
  if (separation < .55) return Math.min(...angles) >= 155 ? rep('ready', 'Take a controlled step into a split stance.') : null
  const bend = Math.min(...angles)
  const phase = bend >= 143 && Math.max(...angles) >= 155 ? 'ready' :
    separation >= .70 && bend <= 112 && Math.max(...angles) <= 151 ? 'target' : 'moving'
  const issue = phase !== 'ready' && sides.some(({ hip, shoulder }) => Math.abs(hip.x - shoulder.x) > .52 * s)
    ? 'Keep your torso taller as you lower.' : ''
  return rep(phase, phase === 'ready' ? 'Lower your back knee with control.' :
    phase === 'target' ? 'Push back up with control.' : 'Keep your weight balanced between your feet.', issue,
  phase !== 'ready' && separation >= .70 && bend < 136)
}

function curl(obs) {
  const { scale: s } = obs
  const sides = usableSides(obs, arms).filter((side) => upright(side, s))
  if (!sides.length) return null
  const armsInPosition = sides.map(({ shoulder, elbow, wrist, hip }) => ({
    el: angle(shoulder, elbow, wrist),
    hanging: elbow.y - shoulder.y > .24 * s && Math.abs(elbow.x - shoulder.x) < .67 * s,
    wrist, elbow, shoulder, hip,
  })).filter(({ el }) => Number.isFinite(el))
  const relevant = obs.view === 'side' ? armsInPosition.slice(0, 1) : armsInPosition
  if (!relevant.length || !relevant.some(({ hanging }) => hanging) ||
      relevant.some(({ shoulder, wrist }) => wrist.y < shoulder.y - .28 * s)) return null
  const el = Math.min(...relevant.map(({ el }) => el))
  const phase = el >= 151 ? 'ready' : el <= 70 ? 'target' : 'moving'
  const issue = phase !== 'ready' && relevant.some(({ shoulder, elbow, el }) => el < 132 &&
    Math.abs(elbow.x - shoulder.x) > .38 * s) ? 'Keep your elbows close to your sides.' : ''
  return rep(phase, phase === 'ready' ? 'Bend your elbows to curl.' :
    phase === 'target' ? 'Lower slowly to finish the curl.' : 'Keep the curl controlled.', issue,
  phase !== 'ready' && el < 130 && relevant.some(({ elbow, wrist, shoulder, hanging }) =>
    hanging && wrist.y < elbow.y - .08 * s && wrist.y > shoulder.y - .24 * s))
}

function press(obs) {
  if (obs.view !== 'front') return null
  const { scale: s } = obs
  const sides = usableSides(obs, arms)
  if (sides.length !== 2 || !sides.every((side) => upright(side, s))) return null
  const lift = sides.map(({ shoulder, elbow, wrist }) => ({
    el: angle(shoulder, elbow, wrist),
    height: (shoulder.y - wrist.y) / s,
    aboveElbow: (elbow.y - wrist.y) / s,
  }))
  if (lift.some(({ el, height, aboveElbow }) => !Number.isFinite(el) || height < -.32 || aboveElbow < .17)) return null
  const top = lift.every(({ el, height }) => el >= 148 && height > .65)
  const rack = lift.every(({ el, height }) => el <= 124 && height < .49)
  const phase = top ? 'target' : rack ? 'ready' : 'moving'
  const issue = Math.abs(lift[0].height - lift[1].height) > .32 ? 'Press both hands up evenly.' : ''
  return rep(phase, phase === 'ready' ? 'Press both hands overhead.' :
    phase === 'target' ? 'Lower both hands back to shoulder level.' : 'Keep both hands moving together.', issue,
  !rack && lift.every(({ height }) => height > .45))
}

function floorSupport(obs) {
  if (obs.view !== 'side') return null
  const [side] = usableSides(obs, [...arms, ...legs])
  const { scale: s } = obs
  if (!side || !horizontal(side, s)) return null
  const { shoulder, elbow, wrist } = side
  const el = angle(shoulder, elbow, wrist)
  if (!Number.isFinite(el)) return null
  const underShoulder = Math.abs(wrist.x - shoulder.x) / s
  const forearm = Math.abs(elbow.y - wrist.y) < .20 * s && elbow.y - shoulder.y > .45 * s &&
    Math.abs(elbow.x - shoulder.x) < .50 * s && distance(elbow, wrist) > .30 * s && el >= 55 && el <= 125
  const hands = underShoulder < .87 && wrist.y - shoulder.y > .24 * s && wrist.y - elbow.y > .14 * s
  return { side, el, forearm, hands }
}

function pushUp(obs) {
  const support = floorSupport(obs)
  if (!support?.hands || support.forearm) return null
  const { side, el } = support
  const phase = el >= 151 ? 'ready' : el <= 112 ? 'target' : 'moving'
  return rep(phase, phase === 'ready' ? 'Bend your elbows to lower with control.' :
    phase === 'target' ? 'Press back up as one unit.' : 'Keep your body aligned as you move.',
  hipsCue(side, obs.scale), phase !== 'ready' && el < 137)
}

function plank(obs) {
  const support = floorSupport(obs)
  if (!support || !(support.forearm || (support.hands && support.el >= 151))) return null
  const issue = hipsCue(support.side, obs.scale)
  return { phase: 'hold', cue: issue || 'Keep a steady line and breathe.', issue, evidence: true }
}

const rules = { squat, 'push-up': pushUp, 'bicep-curl': curl, lunge, 'shoulder-press': press, plank }

export function evaluatePose(observation) {
  if (!observation?.view) return {}
  return Object.fromEntries(Object.entries(rules).map(([id, rule]) => [id, rule(observation)]))
}

export function isStandingRest(obs) {
  if (!obs?.view) return false
  const [side] = usableSides(obs, [...arms, ...legs])
  return Boolean(side && upright(side, obs.scale) && angle(side.hip, side.knee, side.ankle) >= 151 &&
    side.wrist.y > side.elbow.y - .05 * obs.scale)
}
