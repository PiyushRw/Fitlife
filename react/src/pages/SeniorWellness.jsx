import { createElement, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FaWalking, FaAppleAlt, FaTint, FaMoon, FaListUl } from 'react-icons/fa';
import { useAuth } from '../contexts/AuthContext';
import ApiService from '../utils/api';
import guidance from '../wellness/senior.json';
import './SeniorWellness.css';

const endpoint = '/api/v1/wellbeing';
const topics = [
  ['senior-exercises', 'Movement', FaWalking], ['senior-nutrition', 'Nutrition', FaAppleAlt],
  ['hydration', 'Hydration', FaTint], ['sleep', 'Sleep', FaMoon], ['routine', 'Routine', FaListUl],
];
const sources = {
  'senior-exercises': [['NHS seated exercises', 'https://www.nhs.uk/live-well/exercise/strength-and-flexibility-exercises/sitting-exercises/'], ['NHS balance exercises', 'https://www.nhs.uk/live-well/exercise/balance-exercises/']],
  'senior-nutrition': [['MedlinePlus nutrition for older adults', 'https://medlineplus.gov/nutritionforolderadults.html'], ['CDC diabetes meal planning', 'https://www.cdc.gov/diabetes/healthy-eating/diabetes-meal-planning.html'], ['NHS salt guidance', 'https://www.nhs.uk/live-well/eat-well/food-types/salt-in-your-diet/']],
  hydration: [['NHS hydration', 'https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/water-drinks-nutrition/']],
  sleep: [['CDC sleep habits', 'https://www.cdc.gov/sleep/about/']],
  routine: [['NIMH mental health care', 'https://www.nimh.nih.gov/health/topics/caring-for-your-mental-health']],
};
const kidneySource = ['NIDDK kidney care and nutrition', 'https://www.niddk.nih.gov/health-information/kidney-disease/chronic-kidney-disease-ckd/healthy-eating-adults-chronic-kidney-disease'];
const activities = [['move', 'Morning · Try a comfortable movement'], ['meal', 'Midday · Enjoy a meal'], ['call', 'Call a friend'], ['rest', 'Evening · Switch off screens']];
const toggle = (values = [], item) => values.includes(item) ? values.filter(x => x !== item) : [...values, item];
const localDay = date => [date.getFullYear(), ...[date.getMonth()+1, date.getDate()].map(n => String(n).padStart(2, '0'))].join('-');

function Preferences({ profile, change, save, signedIn }) {
  const reminders = profile.reminders || [];
  const updateReminder = (index, value) => change({ reminders: reminders.map((item,i) => i === index ? {...item,...value} : item) });
  return <details className="sw-box">
    <summary>Personal settings</summary>
    <form className="sw-stack" onSubmit={e => { e.preventDefault(); save('profile', profile, 'Settings'); }}>
      <p>Optional. Your choices preview suggestions below. {signedIn ? 'Save settings to keep your choices and large text on this account.' : 'Sign in to save preferences and set reminders.'}</p>
      <div className="sw-grid">
        <label>Age in years<input type="number" min="18" max="120" value={profile.age ?? ''} onChange={e => change({age:e.target.value ? Number(e.target.value) : undefined})}/></label>
        <label>Lifestyle<select value={profile.lifestyle || ''} onChange={e => change({lifestyle:e.target.value || undefined})}>
          <option value="">Choose if helpful</option>
          {['Mostly seated', 'Regularly active', 'Living alone'].map(x => <option key={x}>{x}</option>)}
        </select></label>
        {Object.entries({conditions:['Diabetes','High blood pressure','Kidney disease','Arthritis'], limitations:['Seated only','Unsteady balance','Difficulty chewing','Limited cooking','Fluid restriction']}).map(([key,choices]) =>
          <fieldset key={key}><legend>{key === 'conditions' ? 'Health conditions' : 'Daily limitations'}</legend>
            {choices.map(x => <label className="sw-check" key={x}><input type="checkbox" checked={profile[key]?.includes(x) || false} onChange={() => change({[key]: toggle(profile[key],x)})}/>{x}</label>)}
          </fieldset>)}
      </div>
      {signedIn && <>
        <h3>Daily reminders</h3>
        <p>Saved reminders appear here at the chosen local time only while this page is open. Not for urgent alerts.</p>
        {reminders.map(({label,time},i) => <div className="sw-grid" key={i}>
          <label>Reminder name<input required pattern=".*\S.*" maxLength={100} value={label} onChange={e => updateReminder(i,{label:e.target.value})}/></label>
          <label>Reminder time<input type="time" required value={time} onChange={e => updateReminder(i,{time:e.target.value})}/></label>
          <button type="button" onClick={() => change({reminders:reminders.filter((_,n) => n !== i)})}>Remove reminder {i+1}</button>
        </div>)}
        <div className="sw-row">
          {reminders.length < 16 && <button type="button" onClick={() => change({reminders:[...reminders,{label:'',time:''}]})}>Add reminder</button>}
          <button className="sw-primary">Save settings</button>
        </div>
      </>}
    </form>
  </details>;
}

function Suggestions({ section, profile }) {
  const { age, lifestyle, conditions = [], limitations = [] } = profile;
  const has = name => conditions.includes(name) || limitations.includes(name);
  const seated = has('Seated only') || has('Unsteady balance');
  const restricted = has('Kidney disease') || has('Fluid restriction');
  const tips = [];
  if (section === 'senior-exercises') {
    if (seated) tips.push('Stay seated. Ask a physiotherapist about safe balance practice before trying standing exercises.');
    if (has('Arthritis')) tips.push('Use smaller movements on stiff days and skip any painful joint motion.');
    if (lifestyle === 'Mostly seated') tips.push('Start with ankle movements during a seated break.');
    if (age >= 65) tips.push('If you have fallen recently, review balance support with your care team first.');
  }
  if (section === 'senior-nutrition') {
    if (age >= 65) tips.push('At 65 and over, ask whether your meals provide enough protein, calcium and vitamin D.');
    else if (age) tips.push('Build a varied plate with colourful vegetables and whole grains.');
    if (lifestyle === 'Living alone') tips.push('Schedule a shared lunch with a neighbour or a local meal group.');
    if (lifestyle === 'Mostly seated') tips.push('Keep an easy snack, such as a piece of fruit, near your usual seat.');
    if (lifestyle === 'Regularly active') tips.push('Plan a regular meal around your activity so it does not get skipped.');
    if (has('Diabetes')) tips.push('For diabetes, ask whether filling half your plate with non-starchy vegetables fits your meal plan.');
    if (has('High blood pressure')) tips.push('Compare salt on labels and try herbs instead of extra salt.');
    if (has('Difficulty chewing')) tips.push('If chewing is difficult, ask your dentist about the cause. Ask a clinician about safe textures if swallowing is difficult.');
    if (has('Limited cooking') || seated || has('Arthritis')) tips.push('Consider a meal delivery service or help with chopping and shopping.');
  }
  if (['hydration','senior-nutrition'].includes(section) && restricted) tips.push('Follow your care team’s individual fluid and food plan before these examples. Ask about your sodium and protein needs.');
  if (section === 'hydration' && !restricted && lifestyle === 'Regularly active') tips.push('Take water with you on active days, especially in hot weather.');
  if (section === 'routine' && lifestyle === 'Living alone') tips.push('Choose someone to check in with and agree on a regular time together.');
  const links = [...sources[section]];
  if (section==='senior-exercises') links.push(['CDC arthritis and activity','https://www.cdc.gov/arthritis/prevention/index.html']);
  if (section==='routine') links.push(['NIA cognitive health','https://www.nia.nih.gov/health/brain-health/cognitive-health-and-older-adults']);
  if (section==='routine' || section==='senior-exercises') links.push(['CDC activity after 65','https://www.cdc.gov/physical-activity-basics/health-benefits/older-adults.html']);
  if (['hydration','senior-nutrition'].includes(section)) links.push(kidneySource);
  return <>
    {section === 'senior-exercises' && <p className="sw-note"><strong>Before you move:</strong> Clear the floor. Use a sturdy chair without wheels. Check with a clinician if unsure. Stop for pain, dizziness or unusual breathlessness. Seek emergency help for chest pain or severe breathing trouble.</p>}
    {tips.length > 0 && <aside className="sw-note"><strong>For your settings</strong><ul>{tips.map(t => <li key={t}>{t}</li>)}</ul></aside>}
    <div className="sw-grid">
      {guidance.filter(doc => doc.section === section && !(seated && doc.id === 'senior-balance')).map(doc =>
        <article className="sw-box" key={doc.id}><h3>{doc.title}</h3><p>{doc.text}</p></article>)}
    </div>
    <div className="sw-row">Sources: {links.map(([label,url]) => <a key={url} href={url} target="_blank" rel="noreferrer">{label}</a>)}</div>
  </>;
}

function DayBook({ signedIn, day, time }) {
  const [params] = useSearchParams();
  const [section,title] = topics.find(([id]) => id === params.get('section')) || topics[0];
  const prefill = params.get('water');
  const [water,setWater] = useState('');
  const [hours,setHours] = useState('');
  const [completed,setCompleted] = useState([]);
  const [profile,setProfile] = useState({});
  const [record,setRecord] = useState(null);
  const [busy,setBusy] = useState(false);
  const [failure,setFailure] = useState('');
  const [status,setStatus] = useState('');
  const [retry,setRetry] = useState(0);
  const [token] = useState(() => ApiService.getToken());
  const [changed,setChanged] = useState(false);
  useEffect(() => {
    const check = () => { if (token !== ApiService.getToken()) setChanged(true); };
    window.addEventListener('storage',check);
    return () => window.removeEventListener('storage',check);
  },[token]);
  const change = values => setProfile(prev => ({...prev,...values}));
  const entry = record?.entry || {};
  const due = record?.profile.reminders?.filter(item => item.time === time) || [];

  useEffect(() => {
    if (section === 'hydration') setWater(/^\d{1,4}$/.test(prefill) && Number(prefill) > 0 ? prefill : '');
  },[section,prefill]);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    async function load() {
      try {
        if (ApiService.getToken() !== token) throw new Error();
        const {success,data} = await ApiService.makeRequest(`${endpoint}?day=${day}`);
        if (!active) return;
        if (!success || data.day !== day || !data.entry || !data.profile || token !== ApiService.getToken()) throw new Error();
        setProfile(data.profile);
        setHours(data.entry.sleepHours ?? '');
        setCompleted(data.entry.completed || []);
        setRecord(data);
      } catch {
        if (active) setFailure('Could not load your journal. Check your connection or reload your account.');
      }
    }
    load();
    return () => { active = false; };
  },[day,signedIn,retry,token]);

  async function save(key,value,label) {
    if (!signedIn || !record || busy) return;
    setBusy(true);
    setStatus('Saving…');
    try {
      if (token !== ApiService.getToken() || day !== localDay(new Date())) throw new Error();
      const {success,data} = await ApiService.makeRequest(endpoint,{method:'PUT',body:{day,[key]:value}});
      if (!success || data.day !== day || token !== ApiService.getToken() || !data[key]) throw new Error();
      setRecord(data);
      if (key === 'profile') setProfile(data.profile);
      if (label === 'Water') setWater('');
      setStatus(`${label} saved.`);
    } catch {
      setStatus('Could not save. Check your connection and account before trying again.');
    } finally { setBusy(false); }
  }

  if (changed || token !== ApiService.getToken()) return <main className="journal-wrap journal-page" role="alert">
    Account changed. <button onClick={() => window.location.reload()}>Reload wellbeing</button>
  </main>;
  return <main className={`journal-wrap journal-page sw ${profile.largeText ? 'sw-large' : ''}`}>
    <header className="sw-row">
      <div><time dateTime={day}>{new Date(day+'T12:00').toLocaleDateString(undefined,{dateStyle:'full'})}</time><h1>Senior wellbeing</h1></div>
      <button disabled={busy || (signedIn && !record)} aria-pressed={!!profile.largeText} onClick={() => change({largeText:!profile.largeText})}>Large text</button>
    </header>
    <div role="alert">{due.map((item,i) => <p className="sw-note" key={i}>Reminder: {item.label} · {time}</p>)}</div>
    {!signedIn && <p>Explore the guides freely. <Link to="/login">Sign in</Link> or <Link to="/register">create an account</Link> to keep a journal. <Link to="/contact">Contact our team</Link></p>}
    {failure && <p role="alert">{failure} <button onClick={() => { setFailure(''); setRetry(n => n+1); }}>Retry</button></p>}
    <fieldset disabled={busy || (signedIn && !record)} className="sw-stack">
      <Preferences {...{profile,change,save,signedIn}}/>
      <nav aria-label="Wellbeing sections">{topics.map(([id,label,Icon]) =>
        <Link key={id} to={`?section=${id}`} aria-current={id === section ? 'page' : undefined}>{createElement(Icon, {'aria-hidden':true})}{label}</Link>)}</nav>
      <section id={section} className="sw-stack" aria-labelledby="sw-title">
        <h2 id="sw-title">{title}</h2>
        {section === 'hydration' && <form className="sw-box sw-row" onSubmit={e => {e.preventDefault(); save('entry',{...entry,waterMl:(entry.waterMl ?? 0)+Number(water)},'Water');}}>
          {record && <div>Today’s water<strong>{entry.waterMl ?? 0} ml</strong></div>}
          <label>Water to add (ml)<input type="number" inputMode="numeric" required min="1" max={Math.min(9999,30000-(entry.waterMl ?? 0))} value={water} onChange={e => setWater(e.target.value)}/></label>
          {signedIn ? <button className="sw-primary">Add water</button> : <span>Sign in to log water.</span>}
        </form>}
        {section === 'sleep' && signedIn && <form className="sw-box sw-row" onSubmit={e => {e.preventDefault(); save('entry',{...entry,sleepHours:Number(hours)},'Sleep');}}>
          <label>Hours slept<input type="number" required min="0" max="24" step="0.1" value={hours} onChange={e => setHours(e.target.value)}/></label>
          <button className="sw-primary">Save sleep</button>
        </form>}
        {section === 'routine' && <div className="sw-box">
          <p>Set daily reminders in Personal settings above.</p>
          {activities.map(([id,label]) => <label className="sw-check" key={id}><input type="checkbox" checked={completed.includes(id)} onChange={() => setCompleted(toggle(completed,id))}/>{label}</label>)}
          {signedIn && <button className="sw-primary" onClick={() => save('entry',{...entry,completed},'Routine')}>Save routine</button>}
        </div>}
        <div role="status">{signedIn && !record && !failure ? 'Loading journal…' : status}</div>
        <Suggestions {...{profile,section}}/>
      </section>
    </fieldset>
    {!!record?.history?.length && <details className="sw-box"><summary>Last seven days</summary>
      {record.history.map(({day:date,entry:item}) => <p key={date}>{date} · {item.waterMl ?? '—'} ml water · {item.sleepHours ?? '—'} h sleep · {item.completed?.length ?? 0} tasks</p>)}
    </details>}
  </main>;
}

export default function SeniorWellness() {
  const { user, loading } = useAuth();
  const [now,setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick,15000);
    document.addEventListener('visibilitychange',tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange',tick); };
  },[]);
  const day = localDay(now);
  if (loading) return <main role="status">Loading wellbeing…</main>;
  return <DayBook key={`${user?.id ?? user?._id ?? user?.email ?? 'guest'}:${day}`} signedIn={!!user} day={day} time={now.toTimeString().slice(0,5)}/>;
}