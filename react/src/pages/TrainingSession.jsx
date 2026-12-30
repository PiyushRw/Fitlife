import { useEffect, useRef, useState } from 'react';
import { FiPlus, FiTrash2, FiRotateCcw, FiCheck } from 'react-icons/fi';
import JournalDialog from '../components/JournalDialog';
import { finishSession, logSet, unit, movement, nextExercise, setProgress, undoSet } from './journalSession';

function RestTimer({ endsAt, adjust }) {
  const [now, setNow] = useState(Date.now);
  const seconds = Math.max(0, Math.ceil((endsAt - now) / 1000));
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, []);
  useEffect(() => {
    if (!seconds) adjust(0);
  }, [seconds, adjust]);
  return <div className="training-rest journal-tools">
    <strong role="timer" aria-label="Rest time remaining">Rest {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong>
    <button className="journal-secondary" onClick={() => adjust(-15)}>−15s</button>
    <button className="journal-secondary" onClick={() => adjust(15)}>+15s</button>
    <button className="journal-secondary" onClick={() => adjust(0)}>Skip rest</button>
  </div>;
}

function SetList({ row }) {
  return <ol className="training-sets">{row.logs.map(({ reps, weight }, i) => <li key={i}>
    <FiCheck aria-hidden="true"/> Set {i + 1} · {reps} {unit(row.name)} · {weight === null ? 'Coach · load unknown' : weight ? `${weight} kg` : 'Bodyweight'}
  </li>)}</ol>;
}

export function TrainingHistory({ history }) {
  return <details className="journal-panel journal-disclosure-panel">
    <summary>Workout history</summary>
    {!history.length ? <p className="journal-muted">Finish a workout to see your sets here.</p> : history.map(entry =>
      <details className="journal-inner-disclosure" key={entry.finishedAt}>
        <summary>{new Date(entry.finishedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} · {entry.exercises[0].name} · {setProgress(entry).completed} sets</summary>
        {entry.exercises.map(row => <div key={row.id}><strong>{row.name}</strong><SetList row={row}/></div>)}
      </details>)}
  </details>;
}

export default function TrainingSession({ openCoach, session, update, add, notice, focused, setFocused }) {
  const { completed, total } = setProgress(session);
  const current = nextExercise(session);
  const last = current?.logs.at(-1);
  const [confirm, setConfirm] = useState(false);
  const logButton = useRef(null);
  const finishButton = useRef(null);
  const heading = useRef(null);
  const focusNext = () => requestAnimationFrame(() => (logButton.current || finishButton.current || heading.current)?.focus());
  const adjust = delta => {
    const until = session.restUntil + delta * 1000;
    const restUntil = delta && until > Date.now() ? until : null;
    update({ ...session, restUntil }, restUntil ? '' : delta === 0 && until > Date.now() ? 'Rest skipped.' : 'Rest complete.');
    if (!restUntil && document.activeElement?.closest('.training-rest')) focusNext();
  };
  const submit = event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    update(logSet(session, Number(data.get('reps')), Number(data.get('weight'))), `Logged ${current.name}, set ${current.logs.length + 1}.`);
    focusNext();
  };
  const finish = () => {
    update(finishSession(session), 'Workout finished. Review your sets in workout history.');
    setFocused(false);
    setConfirm(false);
    requestAnimationFrame(() => heading.current?.focus());
  };
  const minimize = () => {
    setFocused(false);
    requestAnimationFrame(() => heading.current?.focus());
  };
  return <section id="workout-session" className="training-session" aria-labelledby="workout-session-title">
    <div className="training-line">
      <div>
        <h2 id="workout-session-title" tabIndex={-1} ref={heading}>{!total ? 'Start a workout' : focused ? 'Active workout' : 'Workout in progress'}</h2>
        {!total && <p className="journal-muted">Choose your first exercise, then log each set as you go.</p>}
      </div>
      {!!total && !focused && <button className="journal-action" onClick={() => { setFocused(true); focusNext(); }}>Resume workout</button>}
      {focused && <button className="training-link" onClick={minimize}>Minimize workout</button>}
      {!total && <button className="journal-action" onClick={add}><FiPlus aria-hidden="true"/> Add exercise</button>}
    </div>
    {!!total && <div className="training-progress"><span>{completed} / {total} sets</span><progress aria-label="Session completion" max={total} value={completed}/></div>}
    {focused && <>
      {current ? <>
        <div className="training-line">
          <div><p className="training-label">Set {current.logs.length + 1} of {current.sets}</p><h3>{current.name}</h3></div>
          <label className="training-auto">Auto rest<select className="journal-field" value={session.restSeconds} onChange={e => update({ ...session, restSeconds: Number(e.target.value) })}>
            {[0, 30, 60, 90, 120, 180].map(n => <option key={n} value={n}>{n ? `${n}s` : 'Off'}</option>)}
          </select></label>
        </div>
        {session.restUntil && <RestTimer endsAt={session.restUntil} adjust={adjust}/>}
        <form className="training-log" onSubmit={submit} key={`${current.id}-${current.logs.length}`}>
          <label>{unit(current.name) === 'seconds' ? 'Seconds' : 'Reps'}<input className="journal-field" required name="reps" type="number" min="1" max="999" inputMode="numeric" defaultValue={last?.reps ?? current.reps}/></label>
          <label>Weight (kg)<input className="journal-field" required name="weight" type="number" inputMode="decimal" min="0" step="any" defaultValue={last?.weight ?? 0}/></label>
          <button ref={logButton} className="journal-action"><FiCheck aria-hidden="true"/> Log set</button>
        </form>
        <p className="journal-muted">{current.partial ? `Coach counted ${current.partial} ${unit(current.name)}. Enter the full set total to log manually.` : 'Use 0 kg for bodyweight.'}</p>
      </> : <h3>All sets logged</h3>}
      <div className="journal-tools">
        {!current && <button className="journal-action" ref={finishButton} onClick={finish}>Finish workout</button>}
        <button className="journal-secondary" onClick={add}><FiPlus aria-hidden="true"/> Add exercise</button>
        {!!completed && <button className="training-link" onClick={() => { update(undoSet(session), 'Last set undone.'); focusNext(); }}><FiRotateCcw aria-hidden="true"/> Undo last set</button>}
        {!!completed && current && <button className="training-link" onClick={() => setConfirm(true)}>Finish workout</button>}
      </div>
    </>}
    <p role="status" className="journal-notice">{notice}</p>
    {!!total && <ul>{session.exercises.map(row => <li className="training-row" key={row.id}>
      <div className="training-line">
        <strong>{row.name}</strong><span className="journal-muted">{row.logs.length}/{row.sets} sets · {row.partial ? `${row.partial}/` : ''}{row.reps} {unit(row.name)}</span>
        {!row.completed && movement(row.name) && <button className="training-link" onClick={() => openCoach(movement(row.name))}>Train with Coach</button>}
        {!row.logs.length && !row.partial && <button className="journal-icon" aria-label={`Remove ${row.name}`} onClick={() => {
          const exercises = session.exercises.filter(item => item !== row);
          update({ ...session, exercises, restUntil: row === current ? null : session.restUntil }, `Removed ${row.name}.`);
          if (!exercises.length) setFocused(false);
          heading.current?.focus();
        }}><FiTrash2 aria-hidden="true"/></button>}
      </div>
      <SetList row={row}/>
    </li>)}</ul>}
    {confirm && <JournalDialog title="Finish early?" onClose={() => setConfirm(false)}>
      <p>Save {completed} of {total} sets to history? Unlogged sets will be skipped.</p>
      <div className="journal-tools"><button className="journal-secondary" onClick={() => setConfirm(false)}>Keep training</button><button className="journal-action" onClick={finish}>Save logged sets</button></div>
    </JournalDialog>}
  </section>;
}