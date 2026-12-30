import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiArrowRight, FiEdit2 } from 'react-icons/fi';
import JournalDialog from '../components/JournalDialog';
import { ProfileFrame, ProfileSkeleton } from '../components/RouteSkeleton';
import { useAuth } from '../contexts/AuthContext';
import ApiService from '../utils/api';
import './JournalRefresh.css';

const numericFields = [['rest', 'Rest (hours)', 24], ['heartRate', 'Heart rate (bpm)'], ['caloriesBurnt', 'Calories burned (kcal)'], ['maxBench', 'Max bench press (lbs)'], ['maxSquat', 'Max squat (lbs)']];
const choices = [
  ['goal', 'Goal', ['Lose weight', 'Gain muscle', 'Improve flexibility', 'Stay active', 'Build strength', 'Improve endurance', 'Maintain fitness', 'Rehabilitation']],
  ['activityLevel', 'Activity level', ['Sedentary', 'Lightly active', 'Moderately active', 'Very active', 'Extremely active']],
  ['mood', 'Mood', ['😄 Happy', '😐 Neutral', '😞 Sad']],
];
function metric(value, unit = '') {
  const field = value && typeof value === 'object' ? value.value : value;
  return field != null && field !== '' && (typeof field === 'string' || Number.isFinite(field)) ? `${field}${unit ? ` ${unit}` : ''}` : 'Not entered';
}

function EditProfile({ profile, onClose, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    for (const [key] of choices) if (!fields[key]) delete fields[key];
    for (const [key] of numericFields) {
      if (fields[key] === '') delete fields[key];
      else fields[key] = Number(fields[key]);
    }
    try {
      const response = await ApiService.makeRequest('/api/v1/users/profile', { method: 'PUT', body: fields });
      if (!response.success || !response.data?.user) throw new Error('Missing updated profile');
      onSaved(response.data.user);
    } catch {
      setError('Could not save profile changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  return <JournalDialog title="Edit profile" onClose={() => { if (!saving) onClose(); }}>
    <form onSubmit={save} className="journal-stack">
      <div className="journal-two-fields">
        {choices.map(([key, label, options]) => <label key={key}>{label}
          <select name={key} className="journal-field" defaultValue={profile[key] ?? ''}>
            <option value="">Select {label.toLowerCase()}</option>
            {options.map(option => <option key={option} value={option}>{key === 'mood' ? option.split(' ').slice(1).join(' ') : option}</option>)}
          </select>
        </label>)}
        {numericFields.map(([key, label, max]) => <label key={key}>{label}<input className="journal-field" name={key} type="number" min="0" max={max} step="any" defaultValue={profile[key] ?? ''} /></label>)}
        <label>5K time<input className="journal-field" name="fiveKTime" placeholder="e.g. 22:30" defaultValue={profile.fiveKTime ?? ''} /></label>
      </div>
      {error && <p role="alert" className="journal-empty">{error}</p>}
      <div className="journal-tools"><button type="button" disabled={saving} className="journal-secondary" onClick={onClose}>Cancel</button><button type="submit" disabled={saving} className="journal-action">{saving ? 'Saving…' : 'Save'}</button></div>
    </form>
  </JournalDialog>;
}

function ProfileJournal({ profile, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const name = profile.fullName || profile.name || profile.firstName || 'athlete';
  const metrics = [
    ['Activity level', metric(profile.activityLevel)], ['Rest', metric(profile.rest, 'hours')], ['Heart rate', metric(profile.heartRate, 'bpm')],
    ['Calories burned', metric(profile.caloriesBurnt, 'kcal')], ['Weight', metric(profile.weight, profile.weight?.unit || 'kg')], ['Height', metric(profile.height, profile.height?.unit || 'cm')],
    ['Max bench press', metric(profile.maxBench, 'lbs')], ['Max squat', metric(profile.maxSquat, 'lbs')], ['5K time', metric(profile.fiveKTime)], ['Mood', metric(typeof profile.mood === 'string' ? profile.mood.replace(/^[😄😐😞]\s+/u, '') : null)],
  ];
  return <>
    <section className="ath-identity">
      {profile.profilePicture ? <img src={profile.profilePicture} alt="" /> : <span aria-hidden="true">{name.charAt(0)}</span>}
      <div><h2>{name}</h2><p className="journal-muted">{profile.goal || 'Set a training goal in Edit profile'}</p></div>
      <button type="button" className="journal-secondary" onClick={() => setEditing(true)}><FiEdit2 aria-hidden="true" /> Edit profile</button>
    </section>
    <p role="status" className="journal-notice">{notice}</p>
    <div className="ath-links">
      <Link to="/today">Weekly schedule <FiArrowRight /></Link>
      <Link to="/progress">Training progress <FiArrowRight /></Link>
      <Link to="/preference">Preferences <FiArrowRight /></Link>
      <Link to="/privacy">Privacy <FiArrowRight /></Link>
    </div>
    <details className="journal-panel journal-disclosure-panel">
      <summary>Profile metrics</summary>
      <p className="journal-muted">Values stored in your profile. Update them using Edit profile or Preferences.</p>
      <dl className="journal-profile-ledger">{metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>

    </details>
    {editing && <EditProfile profile={profile} onClose={() => setEditing(false)} onSaved={value => { onSaved(value); setEditing(false); setNotice('Profile updated.'); }} />}
  </>;
}

export default function Profile() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const owner = user?.id || user?._id;
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const current = result?.owner === owner && result?.attempt === attempt ? result : null;
  const profile = current?.profile;
  useEffect(() => {
    if (authLoading) return;
    if (!ApiService.isAuthenticated()) { navigate('/login', { replace: true }); return; }
    let active = true;
    ApiService.getProfile().then(value => {
      if (!value?.id && !value?._id) throw new Error('Missing profile');
      if (active) setResult({ owner, attempt, profile: value });
    }).catch(() => { if (active) setResult({ owner, attempt, failed: true }); });
    return () => { active = false; };
  }, [owner, authLoading, attempt, navigate]);
  return <ProfileFrame>
    {!current ? <ProfileSkeleton /> : current.failed ? <div className="journal-panel journal-empty"><p role="alert">Could not load your profile.</p><button type="button" className="journal-secondary" onClick={() => setAttempt(value => value + 1)}>Retry</button></div>
      : <ProfileJournal key={owner} profile={profile} onSaved={value => setResult({ owner, attempt, profile: value })} />}
  </ProfileFrame>;
}