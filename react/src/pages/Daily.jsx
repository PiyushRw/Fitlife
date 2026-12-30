import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiArrowUpRight, FiVideo, FiArrowRight } from 'react-icons/fi';
import JournalLayout from '../components/JournalLayout';
import JournalDialog from '../components/JournalDialog';
import ApiService from '../utils/api';
import CoachHistory from './CoachHistory';
import { localDay, sessionProgress, setProgress, unit } from './journalSession';
import { useJournal } from './journalSync';
import SyncNotice from './SyncNotice';
import './JournalRefresh.css';

const week = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const options = ['Strength', 'Upper body', 'Lower body', 'Full body', 'Cardio', 'Mobility', 'Rest'];
const nutrients = [['protein', 'Protein'], ['carbohydrates', 'Carbs'], ['fats', 'Fat']];
const number = value => Number.isFinite(value) ? Math.round(value) : '—';

function useReport(path) {
  const [data, setData] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setData(null);
    const controller = new AbortController();
    ApiService.makeRequest(path, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setData(result.success && result.data ? result.data : false);
    }).catch(() => { if (!controller.signal.aborted) setData(false); });
    return () => controller.abort();
  }, [path, retry]);
  const notice = data === null ? <p role="status">Loading…</p> : !data ? <div><p role="alert">Couldn’t load this summary.</p><button className="journal-secondary" onClick={() => setRetry(n => n + 1)}>Retry</button></div> : null;
  return [data, notice];
}

function Intake() {
  const [data, notice] = useReport('/api/v1/nutrition/daily-intake/today');
  const totals = data?.totalNutrients;
  const targets = data?.targetNutrients;
  return <section className="ath-intake">
    <h2>Nutrition</h2>
    {notice ?? <>
      <p><strong>{number(totals?.calories)}</strong> {targets?.calories > 0 && `/ ${number(targets.calories)}`} kcal</p>
      {nutrients.map(([key, label]) => <div key={key}><span>{label}</span><span>{number(totals?.[key])}{targets?.[key] > 0 && ` / ${number(targets[key])}`} g</span>
        {targets?.[key] > 0 && Number.isFinite(totals?.[key]) && <progress aria-label={label} value={totals[key]} max={targets[key]} />}
      </div>)}
    </>}
    <Link to="/nutrition" className="journal-secondary">Open diary <FiArrowUpRight /></Link>
  </section>;
}

function Progress({ owner }) {
  const journal = useJournal(owner);
  const {session} = journal;
  const [params, setParams] = useSearchParams();
  const monthly = params.get('period') === 'month';
  const now = new Date();
  const inPeriod = timestamp => {
    const date = new Date(timestamp);
    return !monthly || (date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear());
  };
  const history = session.history.filter(entry=>inPeriod(entry.finishedAt));
  const [year,month,day] = session.day.split('-').map(Number);
  const fallback = new Date(year,month-1,day).getTime();
  const logs = [session,...session.history].flatMap(item=>item.exercises.flatMap(row=>
    row.logs.map(log=>log.at ?? item.finishedAt ?? fallback))).filter(inPeriod);
  const total = logs.length;
  const boundary = offset=>new Date(now.getFullYear(),now.getMonth()+offset,1).getTime();
  const endpoint='/api/v1/workouts/form-coach/sessions';
  const [records,notice]=useReport(monthly ? `${endpoint}/period?start=${boundary(0)}&end=${boundary(1)}` : `${endpoint}?limit=10&offset=0`);
  const rows = monthly ? (records?.sessions ? [records] : []) : (Array.isArray(records)?records:[]);
  const count = monthly ? records?.sessions || 0 : rows.length;
  const moves = rows.flatMap(row => Object.values(row.exercises));
  const stats = [['Sessions', count], ['Completed reps', moves.reduce((n, m) => n + (m.reps || 0), 0)], ['Plank seconds', Math.round(moves.reduce((n, m) => n + (m.holdSeconds || 0), 0))]];
  return <JournalLayout title="Progress">
    <label className="guide-period" id="progress-period">Period
      <select className="journal-field" value={monthly?'month':'all'} onChange={e=>setParams(e.target.value==='month'?{period:'month'}:{})}>
        <option value="all">Recent activity</option><option value="month">This month</option>
      </select>
    </label>
    <section className="ath-review"><h2>Training</h2>
      <SyncNotice journal={journal}/>
      <p>{history.length} finished workouts · {total} sets including active work</p>
      {monthly && total>0 && <div className="guide-bars">{[1,8,15,22,29].filter(day=>day<=now.getDate()).map(day=>{
        const count=logs.filter(at=>{const d=new Date(at).getDate();return d>=day && d<day+7;}).length;
        return <label key={day}>From {day}<progress value={count} max={total}/>{count} sets</label>;
      })}</div>}
      {!monthly && session.exercises.map(row => <p key={row.id} className="ath-move"><span>{row.name}</span><b>{row.logs.length}/{row.sets} sets{row.partial ? ` · ${row.partial}/${row.reps} ${unit(row.name)}` : ''}</b></p>)}
      <Link to="/workout" className="journal-secondary">Open training</Link>
    </section>
    <section className="ath-review"><h2>Form Coach</h2>
      <p className="journal-muted">Camera reports are separate from the training log. Their counts aren’t added twice.</p>
      {notice ?? (rows.length ? <>
        <p className="journal-muted">{monthly?'This month ·':'Your latest'} {count} saved {count === 1 ? 'session' : 'sessions'}</p>
        <dl>{stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <h3>By movement</h3>
        {[...new Set(rows.flatMap(row => Object.keys(row.exercises)))].map(id => {
          const isHold = id === 'plank';
          const count = rows.reduce((n, row) => n + (row.exercises[id]?.[isHold ? 'holdSeconds' : 'reps'] || 0), 0);
          return <p className="ath-move" key={id}><span>{id.replaceAll('-', ' ')}</span><b>{number(count)} {isHold ? 's' : 'reps'}</b></p>;
        })}
      </> : <p>Save a coaching session to see your reps and hold times here.</p>)}
      <Link className="journal-action" to="/workout?coach=1">Open Form Coach <FiVideo /></Link>
    </section>
    {!monthly && <CoachHistory owner={owner} />}
  </JournalLayout>;
}

function Today({ owner }) {
  const today = new Date();
  const index = (today.getDay() + 6) % 7;
  const key = `fitlife-week:${owner}`;
  const [plan, setPlan] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(stored) && stored.length === 7 && stored.every(v => v === '' || options.includes(v))) return stored;
    } catch { /* Storage may be unavailable. */ }
    return week.map(() => '');
  });
  const [editing, setEditing] = useState(false);
  const [temporary, setTemporary] = useState(false);
  const journal = useJournal(owner);
  const session = journal.session;
  const finished = session.history.filter(entry => localDay(new Date(entry.finishedAt)) === localDay(today));
  const logged = finished.reduce((sum,entry) => sum + setProgress(entry).completed,0);
  const { completed, total } = sessionProgress(session);
  const next = session?.exercises.find(move => !move.completed);
  function save(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget).getAll('focus');
    setPlan(values);
    try { localStorage.setItem(key, JSON.stringify(values)); setTemporary(false); } catch { setTemporary(true); }
    setEditing(false);
  }
  return <JournalLayout title="Today">
    <div className="ath-spread">
      <section className="ath-photo">
        <p className="journal-kicker">{total ? `${completed} of ${total} exercises complete` : logged ? `${logged} sets finished today` : 'Training'}</p>
        <h2>{next?.name || (total || logged ? 'Session complete' : plan[index] || 'Build your workout')}</h2>
        {next && <p>{next.logs.length}/{next.sets} sets · {next.partial || 0}/{next.reps} {unit(next.name)}</p>}
        <div><Link className="journal-action" to="/workout">{next ? 'Continue workout' : total ? 'Review workout' : plan[index] === 'Rest' ? 'View training' : 'Build a session'} <FiArrowRight /></Link>
          <Link className="journal-secondary" to="/workout?coach=1"><FiVideo /> Form Coach</Link></div>
      </section>
      <Intake />
    </div>
    <SyncNotice journal={journal}/>
    <section className="ath-calendar">
      <div><h2>This week</h2><button className="journal-secondary" onClick={() => setEditing(true)}>Plan week</button></div>
      <ol>{week.map((day, i) => <li key={day} aria-current={index === i ? 'date' : undefined}><span>{day.slice(0,3)}</span><b>{new Date(today.getFullYear(), today.getMonth(), today.getDate() - index + i).getDate()}</b><span>{plan[i] || '—'}</span></li>)}</ol>
      {temporary && <p role="alert">Storage is unavailable. Your changes apply to this visit only.</p>}
    </section>
    {editing && <JournalDialog title="Plan week" onClose={() => setEditing(false)}><form className="journal-stack" onSubmit={save}>
      <p className="journal-muted">This weekly routine repeats on this device. It won’t change your workout log.</p>
      {week.map((day, i) => <label key={day} className="ath-option">{day}<select className="journal-field" name="focus" defaultValue={plan[i]}><option value="">Unplanned</option>{options.map(value => <option key={value}>{value}</option>)}</select></label>)}
      <button className="journal-action">Save week</button>
    </form></JournalDialog>}
  </JournalLayout>;
}

export default function Daily({ user, progress }) {
  const owner = user.id || user._id;
  return <div className="journal-app">{progress ? <Progress owner={owner} /> : <Today owner={owner} />}</div>;
}