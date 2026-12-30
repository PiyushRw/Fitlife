import { evaluatePose, EXERCISES, isStandingRest } from './exercise-rules.js'
import { observePose } from './pose-geometry.js'
import { createRecognizer } from './recognizer.js'

export { EXERCISES, createRecognizer }

const CALIBRATION_MS = 140
const VIEW_DWELL_MS = 85
const PHASE_DWELL_MS = 65
const MAX_FRAME_GAP_MS = 450
const TRACKING_LOSS_MS = 550

const cues = {
  calibrating: 'Step back until your body is in frame, then hold still briefly.',
  unknown: 'No clear exercise detected. Check your camera angle or select an exercise.',
  idle: 'Ready when you are. Start your next movement.',
  transition: 'Checking the movement before coaching.',
}

const stats = () => ({ reps: 0, incompleteReps: 0, issueReps: 0, sets: 0, holdSeconds: 0, issues: {} })
const freshRep = (armed = false) => ({
  armed, started: false, reached: false, phase: null, phaseSince: null, phaseSamples: 0,
  issues: new Set(), issue: null, issueSince: null, issueSamples: 0,
})

/** aspectRatio is the input frame width / height; call setAspectRatio on source-size changes. */
export function createCoachEngine({ aspectRatio = 1, recognizer = createRecognizer() } = {}) {
  const history = new Map()
  const setPending = new Set()
  let active = null
  let mode = null
  let rep = freshRep()
  let hold = null
  let holdMs = 0
  let lastTime = null
  let lastGood = null
  let firstTime = null
  let view = null
  let viewSince = null
  let viewSamples = 0
  let ready = false

  function markSet() {
    if (active && setPending.delete(active)) history.get(active).sets++
    hold = null
  }

  function clearTracking() {
    if (rep.started && active) history.get(active).incompleteReps++
    markSet()
    active = null
    rep = freshRep()
    lastGood = null
  }

  function resetTracking() {
    clearTracking()
    recognizer.reset()
    mode = null
    lastTime = firstTime = viewSince = null
    view = null
    viewSamples = 0
    ready = false
  }

  function setAspectRatio(ratio) {
    if (Number.isFinite(ratio) && ratio > 0 && ratio !== aspectRatio) {
      aspectRatio = ratio
      resetTracking()
    }
  }

  function pauseTracking(timestamp) {
    if (hold) hold.time = hold.issue = null
    rep.phase = null
    rep.issue = null
    if (lastGood !== null && timestamp - lastGood >= TRACKING_LOSS_MS) clearTracking()
  }

  function sampleRep(signal, time, bucket, { armed, targetReached }) {
    if (signal.phase !== rep.phase) {
      rep.phase = signal.phase
      rep.phaseSince = time
      rep.phaseSamples = 0
    }
    rep.phaseSamples++
    if (signal.issue !== rep.issue) {
      rep.issue = signal.issue
      rep.issueSince = time
      rep.issueSamples = 0
    }
    rep.issueSamples++
    const sustained = rep.phaseSamples >= 2 && time - rep.phaseSince >= PHASE_DWELL_MS
    if (sustained || armed) {
      if (signal.phase === 'ready') {
        if (rep.started) {
          if (rep.reached) {
            bucket.reps++
            setPending.add(active)
            if (rep.issues.size) {
              bucket.issueReps++
              for (const issue of rep.issues) countIssue(bucket, issue)
            }
          } else bucket.incompleteReps++
        }
        rep.armed = true
        rep.started = rep.reached = false
        rep.issues.clear()
      } else if (rep.armed) {
        rep.started = true
        rep.reached ||= Boolean(targetReached || (sustained && signal.phase === 'target'))
      }
    }
    if (rep.started && signal.issue && rep.issueSamples >= 2 && time - rep.issueSince >= PHASE_DWELL_MS) {
      rep.issues.add(signal.issue)
    }
  }

  function sampleHold(signal, time, bucket) {
    if (!hold) hold = { time, established: false, issues: new Set(), issue: null, since: null }
    if (hold.time !== null && time > hold.time) {
      holdMs += time - hold.time
      bucket.holdSeconds = holdMs / 1000
      hold.established = true
      setPending.add(active)
    }
    if (signal.issue !== hold.issue) {
      hold.issue = signal.issue
      hold.since = time
    }
    if (hold.established && signal.issue && time - hold.since >= PHASE_DWELL_MS && !hold.issues.has(signal.issue)) {
      hold.issues.add(signal.issue)
      countIssue(bucket, signal.issue)
    }
    hold.time = time
  }

  function update(landmarks, timestampMs, override = null) {
    const selected = Object.hasOwn(EXERCISES, override) ? override : null
    if (!Number.isFinite(timestampMs) || (lastTime !== null && timestampMs <= lastTime)) {
      return output(selected, 'unknown', 'Waiting for a new camera frame.')
    }
    if (lastTime !== null && timestampMs - lastTime > MAX_FRAME_GAP_MS) resetTracking()
    lastTime = timestampMs
    firstTime ??= timestampMs
    if (selected !== mode) {
      clearTracking()
      recognizer.reset()
      mode = selected
    }
    const observation = observePose(landmarks, Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1)
    const nextView = observation?.view ?? null
    if (nextView !== view) {
      view = nextView
      viewSince = timestampMs
      viewSamples = 0
    }
    viewSamples++
    const stableView = view !== null && viewSamples >= 2 && timestampMs - viewSince >= VIEW_DWELL_MS
    if (stableView && timestampMs - firstTime >= CALIBRATION_MS) ready = true
    const signals = stableView ? evaluatePose(observation) : {}
    // Feed start evidence during calibration, but never count reps or holds until calibrated.
    const detection = selected ? { exercise: selected, status: 'active' } : recognizer.update({
      signals, rest: stableView && isStandingRest(observation),
    }, timestampMs)

    if (!ready && timestampMs - firstTime < TRACKING_LOSS_MS) {
      return output(selected, 'calibrating')
    }
    if (!stableView || !ready) {
      pauseTracking(timestampMs)
      return output(selected, 'unknown', selected ? `Try a ${EXERCISES[selected].position.toLowerCase()}.` : undefined)
    }
    if (detection.status === 'transition') {
      pauseTracking(timestampMs)
      return output(detection.exercise, 'transition')
    }
    if (detection.exercise !== active) clearTracking()
    const signal = signals[detection.exercise]
    if (detection.status !== 'active' || !signal) {
      pauseTracking(timestampMs)
      return output(detection.exercise, detection.status === 'active' ? 'unknown' : detection.status,
        selected ? `Use a ${EXERCISES[selected].position.toLowerCase()} and keep the working joints in frame.` : undefined)
    }
    if (active === null) {
      active = detection.exercise
      if (!history.has(active)) history.set(active, stats())
      rep = freshRep(Boolean(detection.armed))
    }
    lastGood = timestampMs
    const bucket = history.get(active)
    if (signal.phase === 'hold') sampleHold(signal, timestampMs, bucket)
    else sampleRep(signal, timestampMs, bucket, detection)
    return output(active, !selected || (signal.phase !== 'ready' || rep.started) ? 'active' : 'idle', signal.cue, signal.phase)
  }

  function getMetrics() {
    return Object.fromEntries([...history].map(([id, bucket]) => [id, { ...bucket, issues: { ...bucket.issues } }]))
  }

  return { update, resetTracking, getMetrics, markSet, setAspectRatio }
}

function output(exercise, status, cue = cues[status], phase) {
  return { exercise, status, cue, ...(phase ? { phase } : {}) }
}

function countIssue(bucket, cue) {
  bucket.issues[cue] = (bucket.issues[cue] ?? 0) + 1
}
