import { useEffect, useRef, useState } from 'react';
import { FiColumns, FiActivity, FiVideo, FiPause, FiVolume2 } from 'react-icons/fi';
import JournalDialog from '../components/JournalDialog.jsx';
import ApiService from '../utils/api.js';
import { createCoachEngine, EXERCISES } from './engine.js';
import { drawPose } from './overlay.js';
import { usePoseCamera } from './usePoseCamera.js';
import { createCounter, movement, unit } from '../pages/journalSession';
import './FormCoach.css';

const statusText = {
  calibrating: 'Calibrating', idle: 'Waiting for movement', unknown: 'Check your position',
  transition: 'Movement changed', reposition: 'Adjust camera position', active: 'Tracking movement',
};
const guidance = {
  ready: 'Frame your body', permission: 'Allow camera access', loading: 'Loading pose model…',
  paused: 'Session paused', error: 'Setup interrupted',
};

function FrameGuide() {
  return <svg className="coach-guide" viewBox="0 0 220 300" fill="none" aria-hidden="true">
    <path stroke="currentColor" strokeWidth="2" d="M34 5H5v29m181-29h29v29M5 266v29h29m152 0h29v-29" />
    <g stroke="#748078" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="110" cy="41" rx="16" ry="19" />
      <path d="M110 60v17M31 153l23-40 22-36h68l22 36 23 40M76 77l13 76h42l13-76M89 153l-9 56-8 58-14 5M131 153l9 56 8 58 14 5" />
    </g>
    {[[31,153],[54,113],[76,77],[144,77],[166,113],[189,153],[89,153],[131,153],[80,209],[140,209],[72,267],[148,267]].map(([x,y]) =>
      <circle key={x} cx={x} cy={y} r="4" fill="currentColor" />)}
  </svg>;
}
const hasMetrics = metric => metric.reps || metric.incompleteReps || metric.issueReps || metric.sets || metric.holdSeconds || Object.keys(metric.issues).length;

function ExerciseMetrics({ metric, id }) {
  return <ul className="coach-metrics" aria-label={`${EXERCISES[id].label} metrics`}>
    {id === 'plank' ? <li><b>{(metric?.holdSeconds ?? 0).toFixed(1)}</b> s hold</li> : <>
      <li><b>{metric?.reps ?? 0}</b> {(metric?.reps ?? 0) === 1 ? 'rep' : 'reps'}</li>
      <li><b>{metric?.issueReps ?? 0}</b> reps with cues</li>
      <li><b>{metric?.incompleteReps ?? 0}</b> incomplete</li>
    </>}
    <li><b>{metric?.sets ?? 0}</b> sets marked</li>
  </ul>;
}

function useVoiceCues() {
  const current = useRef({ enabled: false, last: null, time: -Infinity, utterance: null });
  const [enabled, setEnabled] = useState(false);
  const supported = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
  const quiet = () => {
    if (!current.current.utterance) return;
    current.current.utterance = null;
    window.speechSynthesis.cancel();
  };
  useEffect(() => quiet, []);
  function toggle(next) {
    current.current.enabled = next;
    setEnabled(next);
    if (!next) quiet();
  }
  function speak(cue, timestamp) {
    const voiceState = current.current;
    if (!supported || !voiceState.enabled || !cue || voiceState.utterance) return;
    const gap = timestamp - voiceState.time;
    if (gap < 4500 || (cue === voiceState.last && gap < 12000)) return;
    const voice = window.speechSynthesis.getVoices().find(item => item.localService && /^en\b/i.test(item.lang));
    if (!voice) return;
    const utterance = new SpeechSynthesisUtterance(cue);
    utterance.voice = voice;
    utterance.onend = utterance.onerror = () => {
      if (voiceState.utterance === utterance) voiceState.utterance = null;
    };
    voiceState.utterance = utterance;
    voiceState.last = cue;
    voiceState.time = timestamp;
    window.speechSynthesis.speak(utterance);
  }
  return { supported, enabled, toggle, speak, quiet };
}

function TrainingTarget({ training, id, metric, onCredit, onUndo, onSkip }) {
  const [now, setNow] = useState(Date.now);
  const until = training.restUntil;
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [until]);
  const rows = training.exercises.filter(row => movement(row.name) === id);
  const row = rows.find(item => !item.completed) || rows.at(-1);
  const amount = Math.floor(id === 'plank' ? metric?.holdSeconds : metric?.reps);
  const label = EXERCISES[id]?.label;
  return <div className="coach-training">
    {row && <p>{row.name} · {row.logs.length} / {row.sets} sets · {row.completed ? 'Complete' : `${row.partial || 0}/${row.reps} ${unit(row.name)}`}</p>}
    {until > now ? <div className="journal-tools"><span role="timer">Rest {Math.ceil((until-now)/1000)}s · Training paused</span><button className="journal-secondary" onClick={onSkip}>Skip rest</button></div> :
      !row && label && amount > 0 && <button className="journal-secondary" onClick={() => onCredit(id, amount, label)}>Add {label} to training · {amount} {unit(label)}</button>}
    {rows.some(item => item.partial || item.logs.at(-1)?.source === 'coach') && <button className="journal-secondary" onClick={() => onUndo(id)}>Undo training {id === 'plank' ? 'second' : 'rep'}</button>}
  </div>;
}

export default function FormCoach({ onClose, onSaved, training, target, onCredit, onSkip, onUndo }) {
  const [observe] = useState(createCounter);
  const [lastMovement, setLastMovement] = useState(target);
  const video = useRef(null);
  const canvas = useRef(null);
  const summaryHeading = useRef(null);
  const engine = useRef(null);
  const selected = useRef(null);
  const saveRequest = useRef(null);
  const clock = useRef({ started: null, elapsed: 0 });
  const lastDisplay = useRef({ timestamp: -Infinity, feedback: null });
  const [stage, setStage] = useState('ready');
  const [mirror, setMirror] = useState(true);
  const [overlay, setOverlay] = useState(true);
  const [override, setOverride] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [metrics, setMetrics] = useState({});
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [saveStatus, setSaveStatus] = useState('');
  const [saveError, setSaveError] = useState('');
  const camera = usePoseCamera(video);
  const voice = useVoiceCues();

  useEffect(() => () => saveRequest.current?.abort(), []);
  useEffect(() => { if (stage === 'ended') summaryHeading.current?.focus(); }, [stage]);

  function stopTracking() {
    camera.stop();
    voice.quiet();
    if (clock.current.started !== null) {
      clock.current.elapsed += performance.now() - clock.current.started;
      clock.current.started = null;
    }
    engine.current?.resetTracking();
    drawPose(canvas.current, video.current);
    setFeedback(null);
    lastDisplay.current = { timestamp: -Infinity, feedback: null };
  }

  function start() {
    engine.current ??= createCoachEngine();
    setError('');
    setStage('permission');
    camera.start({
      onLoading: () => setStage('loading'),
      onReady: () => { clock.current.started = performance.now(); setStage('live'); },
      onFrame: (landmarks, timestamp) => {
        drawPose(canvas.current, video.current, landmarks);
        if (video.current?.videoHeight) engine.current.setAspectRatio?.(video.current.videoWidth / video.current.videoHeight);
        const next = engine.current.update(landmarks, timestamp, selected.current);
        const view = { ...next, noPose: !landmarks.length };
        // A completed rep can return to idle on the very frame that earns it.
        if (onCredit && next.exercise && next.phase && !view.noPose) {
          const amount = observe(next.exercise, engine.current.getMetrics()[next.exercise]);
          if (amount) {
            setLastMovement(next.exercise);
            if (onCredit(next.exercise, amount)) engine.current.markSet();
          }
        }
        const last = lastDisplay.current;
        const changed = ['exercise', 'status', 'cue', 'noPose'].some(key => view[key] !== last.feedback?.[key]);
        if (changed || timestamp - last.timestamp >= 250) {
          lastDisplay.current = { timestamp, feedback: view };
          setFeedback(view);
          setMetrics(engine.current.getMetrics());
        }
        if (view.status === 'active' && !view.noPose) voice.speak(view.cue, timestamp);
      },
      onError: message => { stopTracking(); setError(message); setStage('error'); },
    });
  }

  function finish() {
    stopTracking();
    const exercises = Object.fromEntries(Object.entries(engine.current?.getMetrics() ?? {})
      .filter(([id, metric]) => Object.hasOwn(EXERCISES, id) && hasMetrics(metric)));
    setSummary({ durationSeconds: Math.ceil(clock.current.elapsed / 1000), exercises });
    setStage('ended');
  }

  function close() {
    camera.stop();
    voice.quiet();
    saveRequest.current?.abort();
    onClose();
  }

  async function save() {
    if (saveRequest.current || !summary || saveStatus === 'saved') return;
    const controller = new AbortController();
    saveRequest.current = controller;
    setSaveError('');
    setSaveStatus('saving');
    let record;
    try {
      const response = await ApiService.makeRequest('/api/v1/workouts/form-coach/sessions', {
        method: 'POST', body: summary, signal: controller.signal,
      });
      if (!response?.success || !response.data) throw new Error('The server did not confirm your save. Please try again.');
      record = response.data;
    } catch (failure) {
      if (controller.signal.aborted) return;
      setSaveStatus('');
      setSaveError(failure.message || 'Could not save your session. Please try again.');
    } finally {
      saveRequest.current = null;
    }
    if (!record || controller.signal.aborted) return;
    setSaveStatus('saved');
    onSaved?.(record);
  }

  const exercise = override || feedback?.exercise;
  const canSet = stage === 'live' && !feedback?.noPose && feedback?.phase && exercise &&
    typeof engine.current?.markSet === 'function' && (metrics[exercise]?.reps > 0 || metrics[exercise]?.holdSeconds > 0);
  const starting = stage === 'permission' || stage === 'loading';
  const frameVisible = stage === 'live' || stage === 'loading';
  const entries = Object.entries(summary?.exercises ?? {});
  const trainingId = exercise || lastMovement;
  const targetPanel = id => training && <TrainingTarget training={training} id={id} metric={summary?.exercises[id] || metrics[id]} onCredit={onCredit} onUndo={onUndo} onSkip={onSkip} />;
  const stopAction = starting || stage === 'live';
  const actionLabel = { ready: 'Start camera', paused: 'Resume', error: 'Try again', live: 'Pause' }[stage] || 'Cancel camera start';

  const live = stage === 'live';
  const status = live ? (feedback?.noPose ? 'No pose detected.' : statusText[feedback?.status] || 'Calibrating') : guidance[stage];
  const position = EXERCISES[exercise]?.position || 'Side or front view';
  const tip = live && !feedback?.noPose && feedback?.cue;

  return <JournalDialog title="Form Coach" wide className="form-coach" onClose={close}>
    {stage === 'ended' ? <div className="coach-summary">
      <h3 ref={summaryHeading} tabIndex={-1}>Session summary</h3>
      <p>{summary.durationSeconds} s of camera coaching. Save this separate coaching report if you want it in Coach history.</p>
      {entries.length ? entries.map(([id, metric]) => <section className="coach-result" key={id}>
        <h4>{EXERCISES[id].label}</h4>
        <ExerciseMetrics metric={metric} id={id} />
        {targetPanel(id)}
        {Object.keys(metric.issues).length > 0 && <ul className="coach-issues" aria-label="Repeated cues">
          {Object.entries(metric.issues).map(([cue, count]) => <li key={cue}>{cue} · {count}</li>)}
        </ul>}
      </section>) : <p>No measurable reps or holds to save. You can still log a workout manually.</p>}
      {entries.length > 0 && <button type="button" className="journal-action" onClick={save} disabled={saveStatus !== ''}>
        {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Saved' : 'Save session'}
      </button>}
      {saveError && <p className="coach-error" role="alert">{saveError}</p>}
      <p role="status">{saveStatus === 'saved' ? 'Session saved.' : ''}</p>
    </div> : <div className="coach-grid" data-stage={stage}>
      <div className="coach-preview" data-preview={frameVisible} data-mirror={mirror} data-overlay={overlay}>
        <video ref={video} playsInline muted aria-hidden="true" />
        <canvas ref={canvas} aria-hidden="true" />
        {!frameVisible && <FrameGuide />}
        <span className="coach-camera">{frameVisible ? 'Camera on' : starting ? 'Waiting for camera' : 'Camera off'}</span>
      </div>
      <div className="coach-panel">
        <div className="coach-cue" role="status" aria-atomic="true">
          {live && exercise && <span>{EXERCISES[exercise]?.label}</span>}
          <strong>{status}</strong>
          {error ? <p className="coach-error" role="alert">{error}</p> :
            <p>{tip || (stage === 'permission' ? 'Use the browser prompt to continue.' :
              `${position}. Find a clear, well-lit space. Keep your head, hands and feet in frame.`)}</p>}
        </div>
        {stage !== 'ready' && EXERCISES[exercise] && <ExerciseMetrics metric={metrics[exercise]} id={exercise} />}

        {targetPanel(trainingId)}
        <label className="coach-exercise">Exercise
          <select className="journal-field" value={override} onChange={event => {
            const next = event.target.value;
            selected.current = next || null;
            engine.current?.resetTracking();
            lastDisplay.current = { timestamp: -Infinity, feedback: null };
            setFeedback(null);
            setOverride(next);
          }}>
            <option value="">Automatic detection</option>
            {Object.entries(EXERCISES).map(([id, item]) => <option value={id} key={id}>{item.label}</option>)}
          </select>
        </label>
        <div className="coach-options">
          <button type="button" aria-pressed={mirror} onClick={() => setMirror(!mirror)}><FiColumns aria-hidden="true" />Mirror</button>
          <button type="button" aria-pressed={overlay} onClick={() => setOverlay(!overlay)}><FiActivity aria-hidden="true" />Overlay</button>
          {voice.supported && <label className="coach-voice" title="Requires a local English voice">
            <input type="checkbox" checked={voice.enabled} onChange={event => voice.toggle(event.target.checked)} />
            <FiVolume2 aria-hidden="true" />Voice cues
          </label>}
        </div>
        {!live && !starting && <p className="coach-intro">Camera frames stay on this device. Your browser downloads the model. Matching reps and plank seconds update Training automatically. Signed-in workouts sync; saving the separate Coach report is optional. Cues are estimates, not medical advice.</p>}
        <div className="coach-actions">
          <button type="button" className={stopAction ? 'journal-secondary' : 'journal-action'} onClick={stopAction ? () => { stopTracking(); setStage('paused'); } : start}>
            {live ? <FiPause aria-hidden="true" /> : !starting && <FiVideo aria-hidden="true" />}{actionLabel}
          </button>
          {canSet && <button type="button" className="journal-secondary" onClick={() => { engine.current.markSet(exercise); setMetrics(engine.current.getMetrics()); }}>Mark set</button>}
          {stage !== 'ready' && <button type="button" className="journal-secondary" onClick={finish}>End session</button>}
        </div>
      </div>
    </div>}
  </JournalDialog>;
}