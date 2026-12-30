import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ApiService from '../utils/api';

const labels = { squat: 'Squat', 'push-up': 'Push-up', 'bicep-curl': 'Bicep curl', lunge: 'Lunge', 'shoulder-press': 'Shoulder press', plank: 'Plank' };
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return 'Duration not available';
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function formatExercise(id, metrics) {
  if (id === 'plank' && Number.isFinite(metrics?.holdSeconds)) return `${labels[id]} · ${Math.round(metrics.holdSeconds)} seconds`;
  if (Number.isFinite(metrics?.reps)) return `${labels[id]} · ${metrics.reps} ${metrics.reps === 1 ? 'rep' : 'reps'}`;
  return labels[id];
}

const pageSize = 5;

function SessionRow({ record }) {
  const date = new Date(record.createdAt);
  const entries = Object.entries(record.exercises ?? {}).filter(([id]) => Object.hasOwn(labels, id));
  return <li>
    <div className="journal-record-heading">
      <strong>{Number.isNaN(date.getTime()) ? 'Coach session' : <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>}</strong>
      <span className="journal-muted">{formatDuration(record.durationSeconds)}</span>
    </div>
    <ul className="journal-muted">{entries.map(([id, metrics]) => <li key={id}>{formatExercise(id, metrics)}</li>)}</ul>
    <details className="coach-breakdown">
      <summary>Session details</summary>
      {entries.map(([id, metric]) => <div key={id}>
        <h4>{labels[id]}</h4>
        <p>{metric.sets} {metric.sets === 1 ? 'set' : 'sets'}{id !== 'plank' &&
          ` · ${metric.incompleteReps} incomplete · ${metric.issueReps} ${metric.issueReps === 1 ? 'rep' : 'reps'} with cues`}</p>
        {Object.entries(metric.issues).map(([cue, count]) => <p key={cue} className="journal-muted">{cue} × {count}</p>)}
      </div>)}
    </details>
  </li>;
}

function SavedSessions({ open }) {
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState(null);
  const [failed, setFailed] = useState(false);
  const pending = page?.offset !== offset && !failed;
  useEffect(() => {
    if (!open || !pending) return;
    const controller = new AbortController();
    // Fetch one extra row so the last page needs no empty follow-up request.
    ApiService.makeRequest(`/api/v1/workouts/form-coach/sessions?limit=${pageSize + 1}&offset=${offset}`, { signal: controller.signal })
      .then(response => {
        if (controller.signal.aborted) return;
        if (!response.success || !Array.isArray(response.data)) throw new Error('Invalid history response');
        setPage({ offset, records: response.data.slice(0, pageSize), more: response.data.length > pageSize });
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [open, offset, pending]);

  return <>
    {pending && <p role="status">Loading saved sessions…</p>}
    {failed && <div className="journal-empty"><p role="alert">Could not load saved coach sessions.</p>
      <button type="button" className="journal-secondary" onClick={() => setFailed(false)}>Retry</button></div>}
    {page && (page.records.length ? <ul className="plan-meals">{page.records.map(record =>
      <SessionRow key={record.id} record={record} />)}</ul> : <p className="journal-empty">No saved coach sessions yet.</p>)}
    {page && (page.offset > 0 || page.more) && <nav className="journal-tools" aria-label="Saved session pages">
      {page.offset > 0 && <button className="journal-secondary" disabled={pending} onClick={() => { setFailed(false); setOffset(page.offset - pageSize); }}>Newer sessions</button>}
      <span role="status">Page {page.offset / pageSize + 1}</span>
      {page.more && page.offset < 5000 && <button className="journal-secondary" disabled={pending} onClick={() => { setFailed(false); setOffset(page.offset + pageSize); }}>Older sessions</button>}
    </nav>}
  </>;
}

export default function CoachHistory({ owner, revision }) {
  const [open, setOpen] = useState(false);
  return <details className="journal-panel journal-disclosure-panel" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Form Coach history</summary>
    <p className="journal-muted">Only sessions you choose to save appear here.</p>
    {owner ? <SavedSessions key={`${owner}:${revision}`} open={open} /> :
      <Link className="journal-secondary" to="/login">Sign in to view saved sessions</Link>}
  </details>;
}
