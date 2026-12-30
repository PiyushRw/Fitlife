const WINDOW_MS = 1100
const ENTER_MS = 240
const HOLD_ENTER_MS = 850
const REST_MS = 1100
const LOST_MS = 650
const READY_MEMORY_MS = 2100
const READY_DWELL_MS = 70

/**
 * Pure recognition boundary, independent of camera and rep counters.
 * update({ signals, rest }, timestampMs) returns {exercise, status, armed?, targetReached?}.
 * Signals are the per-exercise geometry observations from evaluatePose().
 */
export function createRecognizer() {
  let exercise, samples, ready, lastEvidence, lastRelevant
  function reset() {
    exercise = null
    samples = []
    ready = {}
    lastEvidence = -Infinity
    lastRelevant = -Infinity
  }
  reset()

  function update({ signals, rest }, now) {
    // Only arm with sustained start-position evidence; a static mid-rep pose is not a rep.
    for (const [id, signal] of Object.entries(signals)) {
      if (id === 'plank') continue
      const history = ready[id] ??= { since: null, recent: -Infinity }
      if (signal?.phase === 'ready') {
        history.since ??= now
        if (now - history.since >= READY_DWELL_MS) history.recent = now
      } else history.since = null
    }
    for (const [id, history] of Object.entries(ready)) {
      if (!signals[id]) history.since = null
    }

    const available = signals[exercise]
    if (available) {
      lastRelevant = now
      if (available.phase !== 'ready') lastEvidence = now
    }
    if (exercise && (now - lastRelevant >= LOST_MS || now - lastEvidence >= REST_MS)) exercise = null

    const candidates = Object.entries(signals).filter(([id, signal]) => signal?.evidence && (
      id === exercise || (id === 'plank' ? exercise !== 'push-up' : now - ready[id].recent <= READY_MEMORY_MS)
    )).map(([id]) => id)
    // Competing signals are not broken by precedence. In particular, neutral upright
    // stances are shared, and a high plank is also the top of a push-up.
    const candidate = candidates.length === 1 ? candidates[0] : null
    samples.push({ candidate, now, target: signals[candidate]?.phase === 'target' })
    samples = samples.filter((sample) => now - sample.now <= WINDOW_MS).slice(-180)

    if (candidate && candidate !== exercise) {
      const dwell = candidate === 'plank' ? HOLD_ENTER_MS : ENTER_MS
      const votes = samples.filter((sample) => sample.candidate === candidate)
      const first = votes[0].now
      const considered = samples.filter((sample) => sample.now >= first)
      const tail = samples.slice(-3)
      if (votes.length >= 3 && now - first >= dwell && votes.length / considered.length >= .8 &&
          tail.length === 3 && tail.every((sample) => sample.candidate === candidate)) {
        const targetReached = observedTarget(considered, candidate)
        exercise = candidate
        lastEvidence = lastRelevant = now
        samples = []
        return { exercise, status: 'active', armed: candidate !== 'plank', targetReached }
      }
      return { exercise, status: 'transition' }
    }
    if (candidates.length > 1 && !candidates.includes(exercise)) return { exercise: null, status: 'unknown' }
    if (exercise && available) return { exercise, status: 'active' }
    if (exercise) return { exercise, status: 'transition' }
    return { exercise: null, status: rest ? 'idle' : 'unknown' }
  }

  return { update, reset }
}

function observedTarget(samples, exercise) {
  let since = null
  for (const sample of samples) {
    if (sample.candidate !== exercise || !sample.target) {
      since = null
      continue
    }
    since ??= sample.now
    if (sample.now - since >= READY_DWELL_MS) return true
  }
  return false
}
