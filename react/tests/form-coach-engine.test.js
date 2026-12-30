import assert from 'node:assert/strict'
import test from 'node:test'
import { createCoachEngine, createRecognizer, EXERCISES } from '../src/form-coach/engine.js'

const names = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']
const pairs = [11, 13, 15, 23, 25, 27]
const standing = [[.40, .28], [.40, .41], [.40, .54], [.40, .53], [.40, .70], [.40, .88]]
const extend = (overrides) => names.map((name, index) => overrides[name] ?? standing[index])

function pose(points, { front = false, far = {} } = {}) {
  const landmarks = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: 0 }))
  for (const [i, [x, y]] of points.entries()) {
    landmarks[pairs[i]] = { x, y, z: -.06, visibility: 1 }
    const [otherX, otherY] = far[names[i]] ?? [x + (front ? .19 : .025), y]
    landmarks[pairs[i] + 1] = { x: otherX, y: otherY, z: front ? -.06 : .10, visibility: 1 }
  }
  return landmarks
}

const neutral = pose(standing)
const squat = pose(extend({ shoulder: [.42, .42], hip: [.32, .65], knee: [.49, .70] }))
const shallow = pose(extend({ shoulder: [.43, .32], hip: [.37, .56], knee: [.46, .72] }))
const step = pose(standing, { far: { hip: [.43,.53], knee: [.27,.69], ankle: [.22,.88] } })
const lunge = pose(extend({ shoulder: [.37,.43], hip: [.37,.66], knee: [.55,.66], ankle: [.55,.86] }), {
  far: { hip: [.40,.66], knee: [.32,.81], ankle: [.21,.86] },
})
const curl = pose(extend({ wrist: [.51, .33] }))
const frontNeutral = pose(standing, { front: true })
const rack = pose(extend({ elbow: [.28, .36], wrist: [.28, .23] }), {
  front: true, far: { elbow: [.71,.36], wrist: [.71,.23] },
})
const press = pose(extend({ elbow: [.34, .16], wrist: [.34, .05] }), {
  front: true, far: { elbow: [.65,.16], wrist: [.65,.05] },
})
const extended = pose([[.31,.50], [.31,.62], [.32,.74], [.50,.52], [.65,.54], [.80,.56]])
const bent = pose([[.24,.66], [.36,.65], [.32,.74], [.48,.67], [.64,.67], [.80,.67]])
const sag = pose([[.24,.66], [.36,.65], [.32,.74], [.48,.76], [.64,.70], [.80,.67]])
const elbowPlank = pose([[.31,.54], [.31,.71], [.20,.71], [.49,.56], [.64,.58], [.80,.60]])

function driver(options) {
  const coach = createCoachEngine(options)
  let t = 0
  return {
    coach,
    frame(landmarks, count = 1, override = null, delta = 100) {
      let output
      for (let i = 0; i < count; i++) output = coach.update(landmarks, t += delta, override)
      return output
    },
    metrics: () => coach.getMetrics(),
  }
}

const reps = [
  ['squat', neutral, squat], ['push-up', extended, bent], ['bicep-curl', neutral, curl],
  ['lunge', step, lunge], ['shoulder-press', rack, press],
]

test('the engine provides the six exercise IDs and display metadata', () => {
  assert.deepEqual(Object.keys(EXERCISES).sort(), [...reps.map(([id]) => id), 'plank'].sort())
  for (const { label, position } of Object.values(EXERCISES)) {
    assert.ok(typeof label === 'string' && label)
    assert.ok(typeof position === 'string' && position)
  }
})

for (const [id, start, target] of reps) {
  test(`${id}: a sustained full cycle counts once, with no issue for the clean fixture`, () => {
    const { frame, metrics } = driver()
    frame(start, 5, id)
    assert.equal(frame(target, 5, id).status, 'active')
    frame(start, 5, id)
    assert.equal(metrics()[id].reps, 1)
    assert.equal(metrics()[id].incompleteReps, 0)
    assert.equal(metrics()[id].issueReps, 0)
  })

  test(`${id}: sustained distinguishing evidence triggers automatic recognition`, () => {
    const { frame, metrics } = driver()
    frame(start, 5)
    const pending = frame(target)
    assert.notEqual(pending.status, 'active')
    const identified = frame(target, 6)
    assert.equal(identified.exercise, id)
    assert.equal(identified.status, 'active')
    frame(start, 5)
    assert.equal(metrics()[id].reps, 1)
  })
}

test('plank: automatic recognition counts elapsed hold, without reps or gaps', () => {
  const { frame, metrics } = driver()
  frame(elbowPlank, 15)
  assert.equal(frame(elbowPlank).exercise, 'plank')
  assert.equal(frame(elbowPlank).status, 'active')
  assert.ok(metrics().plank.holdSeconds > 0)
  const hold = metrics().plank.holdSeconds
  frame(null, 1, null, 3000)
  frame(elbowPlank)
  assert.equal(metrics().plank.holdSeconds, hold)
  assert.equal(metrics().plank.reps, 0)
})

test('initial calibration, standing rest and ambiguous floor support do not count reps', () => {
  const { frame, metrics } = driver()
  assert.equal(frame(null).status, 'calibrating')
  assert.equal(frame(neutral, 12).status, 'idle')
  const ambiguity = pose([[.22,.60],[.34,.62],[.42,.66],[.40,.63],[.57,.65],[.76,.67]])
  const result = frame(ambiguity, 15)
  assert.equal(result.exercise, null)
  assert.equal(result.status, 'unknown')
  assert.deepEqual(metrics(), {})
})

test('automatic recognition moves through transition and releases to idle after rest', () => {
  const { frame, metrics } = driver()
  frame(neutral, 8)
  assert.equal(frame(squat).status, 'transition')
  frame(squat, 6)
  frame(neutral, 5)
  assert.equal(frame(curl).status, 'transition')
  frame(curl, 6)
  assert.equal(frame(neutral, 17).status, 'idle')
  assert.equal(metrics().squat.reps, 1)
  assert.equal(metrics()['bicep-curl'].reps, 1)
  assert.equal(metrics().squat.sets, 1)
  assert.equal(metrics()['bicep-curl'].sets, 1)
})

test('squat: partial lowering then return increments incomplete once', () => {
  const { frame, metrics } = driver()
  frame(neutral, 5, 'squat')
  frame(shallow, 6, 'squat')
  frame(neutral, 6, 'squat')
  assert.deepEqual([metrics().squat.reps, metrics().squat.incompleteReps], [0, 1])
})

test('wrong angle or hidden joints cannot advance the rep', () => {
  const { frame, metrics } = driver()
  frame(neutral, 5, 'squat')
  const frontSquat = pose(extend({ shoulder: [.42,.42], hip: [.32,.65], knee: [.49,.70] }), { front: true })
  assert.equal(frame(frontSquat, 7, 'squat').status, 'unknown')
  const occludedSquat = squat.map((point, i) => [25, 26].includes(i) ? { ...point, visibility: .1 } : point)
  assert.notEqual(frame(occludedSquat, 8, 'squat').status, 'active')
  frame(neutral, 5, 'squat')
  assert.equal(metrics().squat.reps, 0)
})

test('a bounded dropout does not bridge an abandoned rep after a long camera gap', () => {
  const { frame, metrics } = driver()
  frame(neutral, 5, 'squat')
  frame(squat, 5, 'squat')
  frame(neutral, 1, 'squat', 1400)
  frame(neutral, 6, 'squat')
  assert.equal(metrics().squat.reps, 0)
  assert.equal(metrics().squat.incompleteReps, 1)
})

test('a transient landmark spike does not count as a reached rep target', () => {
  const { frame, metrics } = driver()
  frame(neutral, 5, 'squat')
  frame(squat, 1, 'squat')
  frame(neutral, 5, 'squat')
  assert.equal(metrics().squat.reps, 0)
})

test('an issue is counted once per affected completed rep, not every frame', () => {
  const { frame, metrics } = driver()
  frame(extended, 5, 'push-up')
  const feedback = frame(sag, 9, 'push-up')
  frame(extended, 5, 'push-up')
  assert.match(feedback.cue, /hips|body/i)
  assert.equal(metrics()['push-up'].issueReps, 1)
  assert.deepEqual(Object.values(metrics()['push-up'].issues), [1])
})

test('tracking resets close sets without losing history or leaking snapshot references', () => {
  const { coach, frame, metrics } = driver()
  frame(frontNeutral, 5, 'bicep-curl')
  frame(pose(extend({ wrist: [.51,.33] }), { front: true }), 5, 'bicep-curl')
  frame(frontNeutral, 5, 'bicep-curl')
  coach.markSet()
  coach.markSet()
  coach.resetTracking()
  assert.equal(frame(null).status, 'calibrating')
  frame(rack, 5, 'shoulder-press')
  frame(press, 5, 'shoulder-press')
  frame(rack, 5, 'shoulder-press')
  metrics()['bicep-curl'].reps = 99
  metrics()['bicep-curl'].issues.fake = 99
  assert.equal(metrics()['bicep-curl'].reps, 1)
  assert.equal(metrics()['bicep-curl'].sets, 1)
  assert.equal(metrics()['bicep-curl'].issues.fake, undefined)
  assert.equal(metrics()['shoulder-press'].reps, 1)
})

test('aspect ratio corrects normalized horizontal distortion', () => {
  const { frame, metrics } = driver({ aspectRatio: 2 })
  const squeeze = (landmarks) => landmarks.map((point) => ({ ...point, x: point.x / 2, z: point.z / 2 }))
  frame(squeeze(neutral), 5, 'squat')
  frame(squeeze(squat), 5, 'squat')
  frame(squeeze(neutral), 5, 'squat')
  assert.equal(metrics().squat.reps, 1)
})

test('auto: one depth spike at recognition time is not a completed squat', () => {
  const { frame, metrics } = driver()
  frame(neutral, 5)
  frame(shallow, 3)
  assert.equal(frame(squat).exercise, 'squat')
  frame(neutral, 6)
  assert.equal(metrics().squat.reps, 0)
  assert.equal(metrics().squat.incompleteReps, 1)
})

test('plank alignment feedback is recorded at most once through a brief dropout', () => {
  const { frame, metrics } = driver()
  const offLine = pose([[.31,.54], [.31,.71], [.20,.71], [.49,.62], [.64,.60], [.80,.60]])
  frame(offLine, 7, 'plank')
  assert.equal(Object.values(metrics().plank.issues)[0], 1)
  const elapsed = metrics().plank.holdSeconds
  frame(null, 1, 'plank')
  frame(offLine, 2, 'plank')
  assert.equal(metrics().plank.holdSeconds, elapsed)
  frame(offLine, 5, 'plank')
  assert.deepEqual(Object.values(metrics().plank.issues), [1])
  assert.equal(metrics().plank.issueReps, 0)
})

test('recognizer can be created separately from the coach', () => {
  const recognizer = createRecognizer()
  const ready = { signals: { squat: { phase: 'ready', evidence: false } }, rest: true }
  const motion = { signals: { squat: { phase: 'target', evidence: true } }, rest: false }
  recognizer.update(ready, 0)
  recognizer.update(ready, 90)
  for (const time of [180, 270, 360]) assert.equal(recognizer.update(motion, time).status, 'transition')
  assert.equal(recognizer.update(motion, 450).exercise, 'squat')
  recognizer.reset()
  assert.equal(recognizer.update(motion, 540).exercise, null)
})
