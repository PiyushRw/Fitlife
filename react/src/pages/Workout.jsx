import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FiVideo } from 'react-icons/fi';
import JournalLayout from '../components/JournalLayout';
import JournalDialog from '../components/JournalDialog';
import CustomDropdown from '../components/CustomDropdown';
import { useAuth } from '../contexts/AuthContext';
import { generateWorkoutPlan, getExerciseRecommendations } from '../utils/aiTools';
import ApiService from '../utils/api';
import CoachHistory from './CoachHistory';
import WorkoutVideos, { CuratedVideos } from './WorkoutVideos';
import { localDay, movement, unit, credit, undoCredit, setProgress } from './journalSession';
import { useJournal } from './journalSync';
import SyncNotice from './SyncNotice';
import TrainingSession, { TrainingHistory } from './TrainingSession';
import './JournalRefresh.css';
import './Training.css';

const FormCoach = lazy(() => import('../form-coach/FormCoach.jsx'));
const quickPicks = ['Push-Ups', 'Bench Press', 'Barbell Squat', 'Pull Ups', 'Plank', 'Bicep Curl', 'Lunges', 'Tricep Dips'];
const subgroupOptions = {
  'Chest': ['General Chest', 'Upper Chest', 'Lower Chest', 'Inner Chest', 'Outer Chest'],
  'Back': ['Upper Back', 'Lower Back', 'Lats', 'Traps'],
  'Legs': ['Quads', 'Hamstrings', 'Calves', 'Glutes'],
  'Arms': ['Biceps', 'Triceps', 'Forearms'],
  'Shoulders': ['Front Delts', 'Side Delts', 'Rear Delts'],
  'Core': ['Abs', 'Obliques', 'Lower Abs'],
  'Full Body': ['General']
};

const exerciseOptions = {
  'General Chest': ['Push-Ups', 'Bench Press'],
  'Upper Chest': ['Incline Dumbbell Press', 'Incline Barbell Press', 'Incline Push Ups'],
  'Lower Chest': ['Decline Bench Press', 'Decline Push Ups'],
  'Inner Chest': ['Close-Grip Push Ups', 'Pec Deck'],
  'Outer Chest': ['Wide Grip Bench Press', 'Cable Fly'],
  'Upper Back': ['Face Pull', 'Reverse Fly', 'Seated Row'],
  'Lower Back': ['Back Extension', 'Superman', 'Good Morning'],
  'Lats': ['Lat Pulldown', 'Pull Ups', 'Straight-Arm Pulldown'],
  'Traps': ['Barbell Shrug', 'Dumbbell Shrug', 'Upright Row'],
  'Quads': ['Barbell Squat', 'Leg Press', 'Lunges'],
  'Hamstrings': ['Leg Curl', 'Romanian Deadlift', 'Glute Ham Raise'],
  'Calves': ['Standing Calf Raise', 'Seated Calf Raise', 'Donkey Calf Raise'],
  'Glutes': ['Hip Thrust', 'Glute Bridge', 'Cable Kickback'],
  'Biceps': ['Bicep Curl', 'Hammer Curl', 'Concentration Curl'],
  'Triceps': ['Tricep Dips', 'Tricep Pushdown', 'Overhead Tricep Extension'],
  'Forearms': ['Wrist Curl', 'Reverse Curl', 'Farmer\'s Walk'],
  'Front Delts': ['Front Raise', 'Overhead Press', 'Arnold Press'],
  'Side Delts': ['Lateral Raise', 'Cable Lateral Raise'],
  'Rear Delts': ['Reverse Fly', 'Rear Delt Row', 'Face Pull'],
  'Abs': ['Crunches', 'Plank', 'Leg Raise', 'Bicycle Crunch'],
  'Obliques': ['Side Plank', 'Russian Twist', 'Woodchopper'],
  'Lower Abs': ['Reverse Crunch', 'Hanging Leg Raise', 'Mountain Climbers'],
  'General': ['Burpees', 'Mountain Climbers', 'Jumping Jacks', 'Bear Crawl']
};
const allExercises = [...new Set([...quickPicks, ...Object.values(exerciseOptions).flat()])].sort();
const emptyPreferences = { goals: [], experience: 'Beginner', equipment: [], timeAvailable: '30-45 minutes', bodyParts: [], frequency: '3-4 times per week' };

class CoachBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    return this.state.failed ? <JournalDialog title="Form Coach is unavailable" onClose={this.props.onClose}>
      <p role="alert">Could not open Form Coach. Close this window to continue logging manually, or reload to try again.</p>
    </JournalDialog> : this.props.children;
  }
}

function matches(query, names = allExercises) {
  const normalize = text => text.toLowerCase().replace(/[\s-]/g, '');
  return names.filter(name => normalize(name).includes(normalize(query)));
}

function WorkoutJournal({ owner }) {
  const journal = useJournal(owner);
  const {session} = journal;
  const [target, setTarget] = useState(null);
  const [focused, setFocused] = useState(false);

  const [params, setParams] = useSearchParams();
  const coachOpen = params.get('coach') === '1';
  const [query, setQuery] = useState(params.get('library') === 'open' ? '' : (params.get('library') || '').slice(0,40));
  const [notice, setNotice] = useState('');
  const [addOpen, setAddOpen] = useState(params.has('add'));
  const [adding, setAdding] = useState(false);
  const [exerciseName, setExerciseName] = useState(params.get('add') === 'open' ? '' : (params.get('add') || '').slice(0,40));
  const [historyRevision, setHistoryRevision] = useState(0);
  const coachButton = useRef(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [muscle, setMuscle] = useState('');
  const [subgroup, setSubgroup] = useState('');
  const [exercise, setExercise] = useState('');
  const [details, setDetails] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [preferences, setPreferences] = useState(emptyPreferences);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState('');

  const filtered = subgroup ? exerciseOptions[subgroup] : muscle ? [...new Set(subgroupOptions[muscle].flatMap(key => exerciseOptions[key]))] : allExercises;
  const results = query || muscle ? matches(query, filtered) : quickPicks;
  const update = (next, message = '') => {
    journal.change(next);
    setNotice(message);
  };
  const openCoach = (id = null) => {
    setTarget(id);
    setParams(next => { next.set('coach', '1'); return next; }, { replace: true });
  };
  function applyCredit(id, amount, name) {
    let current = journal.get().session;
    if (name && !current.exercises.some(row => movement(row.name) === id)) {
      const row = {id: crypto.randomUUID(), name, sets:1, reps:Math.min(999,amount), logs:[]};
      current = {...current, exercises:[...current.exercises,row]};
    }
    const next = credit(current,id,amount);
    if (next === current) return false;
    update(next, 'Coach progress added to training.');
    return setProgress(next).completed > setProgress(current).completed;
  }
  const openAdd = (name = '') => {
    setExerciseName(name);
    setAddOpen(true);
  };
  useEffect(() => {
    if (focused) document.getElementById('workout-session')?.scrollIntoView({ block: 'nearest' });
  }, [focused]);
  const closeCoach = () => {
    setTarget(null);
    const next = new URLSearchParams(params);
    next.delete('coach');
    setParams(next, { replace: true });
    requestAnimationFrame(() => coachButton.current?.focus());
  };
  const showExercise = (name, data = null) => {
    setExercise(name);
    setDetails(data);
  };
  const changePreference = (key, value) => setPreferences(previous => ({
    ...previous,
    [key]: Array.isArray(previous[key]) ? previous[key].includes(value) ? previous[key].filter(item => item !== value) : [...previous[key], value] : value,
  }));

  const runAi = async (mode) => {
    setAiBusy(true);
    setAiStatus('Loading workout ideas…');
    try {
      const isPlan = mode === 'plan';
      const result = isPlan ? await generateWorkoutPlan(preferences)
        : await getExerciseRecommendations(muscle.toLowerCase(), preferences.equipment, preferences.experience.toLowerCase());
      const items = (isPlan ? result.workoutPlan?.exercises : result.exercises) || [];
      setRecommendations(items);
      if (items.length) showExercise(items[0].name, items[0]);
      setAiStatus(items.length ? 'Workout ideas ready.' : 'No workout ideas were returned.');
      if (isPlan && items.length) {
        const exercises = items.map(item => ({
          name: item.name,
          description: item.instructions || `${item.name} exercise`,
          muscleGroups: item.targetMuscles || ['full-body'],
          equipment: Array.isArray(item.equipment) ? item.equipment : ['bodyweight'],
          difficulty: preferences.experience || 'intermediate',
          sets: item.sets || 3,
          reps: Number.parseInt(item.reps) || 10,
          rest: Number.parseInt(item.restTime) || 60,
          instructions: Array.isArray(item.instructions) ? item.instructions : [item.instructions || `Perform ${item.name}`],
          estimatedDuration: 5,
          notes: item.tips || '',
        }));
        try { await ApiService.generateAIWorkout(preferences, { exercises }); }
        catch { setAiStatus('Workout ideas ready, but the plan could not be saved.'); }
      }
    } catch {
      setAiStatus('Could not load workout ideas. Please try again.');
    } finally {
      setAiBusy(false);
    }
  };

  const addExercise = async (event) => {
    event.preventDefault();
    if (!exerciseName.trim() || adding) return;
    const form = new FormData(event.currentTarget);
    const sets = Number(form.get('sets'));
    const reps = Number(form.get('reps'));
    setAdding(true);
    let exerciseId;
    if (owner) {
      try {
        const result = await ApiService.createExercise({ name: exerciseName, description: `${exerciseName} exercise with ${sets} sets and ${reps} ${unit(exerciseName)}`, category: 'strength', muscleGroups: ['full-body'], equipment: ['bodyweight'], difficulty: 'beginner', instructions: [`Perform ${exerciseName}`, `Complete ${sets} sets`, `Do ${reps} ${unit(exerciseName)} per set`, 'Focus on controlled movements'], estimatedDuration: 5 });
        if (result.success) exerciseId = result.data?._id ?? result.data?.id;
      } catch { /* keep the manual workout available */ }
    }
    const row = { id: crypto.randomUUID(), name: exerciseName.trim(), sets, reps, exerciseId, logs: [] };
    const current = journal.get().session;
    update({ ...current, day: localDay(), exercises: [...current.exercises, row] }, `Added ${row.name}${owner && !exerciseId ? ' on this device' : ''}.`);
    setFocused(true);
    setAdding(false);
    setAddOpen(false);
  };

  return <div className="journal-app training-page">
    <JournalLayout title="Training" description={owner ? '' : 'Sign in to save your workout history.'}>
      <SyncNotice journal={journal} />
      <TrainingSession openCoach={openCoach} session={session} update={update} notice={notice} focused={focused} setFocused={setFocused} add={() => openAdd()}/>
      <section id="form-coach" tabIndex={-1} className="journal-panel journal-coach-callout" aria-labelledby="form-coach-entry-title">
        <div><h2 id="form-coach-entry-title">Form Coach</h2><p className="journal-muted">Get live cues for six movements. The camera stays off until you start it, and video isn’t saved.</p></div>
        <button type="button" ref={coachButton} className="journal-secondary" onClick={() => openCoach()}><FiVideo aria-hidden="true" /> Open Form Coach</button>
      </section>
      <div hidden={focused} className="training-resources">
      <details id="exercise-library" open={params.has('library') || undefined} className="journal-panel journal-disclosure-panel" onToggle={e => setLibraryOpen(e.currentTarget.open)}>
        <summary>Exercise library</summary>
        <p className="journal-muted">Choose an exercise to find videos for your equipment and the cue you want to practice.</p>
        <div className="journal-subsection journal-stack">
          <label>Search exercises<input className="journal-field" type="search" value={query} onChange={e => { setQuery(e.target.value); showExercise(''); }} placeholder="Try squat or press"/></label>
          <div className="journal-two-fields">
            <CustomDropdown label="Muscle Group" options={Object.keys(subgroupOptions)} value={muscle} placeholder="Select Muscle Group" onChange={value => { setMuscle(value); setSubgroup(''); showExercise(''); }} />
            <CustomDropdown label="Subgroup" options={subgroupOptions[muscle] || []} value={subgroup} placeholder="Select Subgroup" onChange={value => { setSubgroup(value); showExercise(''); }} />
          </div>
          <div className="journal-tools journal-choice-list" aria-label="Matching exercises" role="group">
            {!results.length && <p className="journal-muted">No matches. Try a different name or clear the filters.</p>}
            {results.map(name => <button type="button" key={name} className="journal-secondary" aria-pressed={exercise === name} onClick={() => showExercise(name)}>{name}</button>)}
          </div>
        </div>
        {(query || muscle) && <button className="training-link" onClick={() => { setMuscle(''); setSubgroup(''); setQuery(''); showExercise(''); }}>Clear filters</button>}
        {libraryOpen && exercise && <>
          <button className="journal-action" onClick={() => openAdd(exercise)}>Add {exercise}</button>
          <WorkoutVideos key={exercise} exercise={exercise} details={details} />
        </>}
        <details className="journal-inner-disclosure">
          <summary>AI workout ideas</summary>
          <div className="journal-tools">
            <button type="button" disabled={aiBusy} className="journal-secondary" onClick={() => setPreferencesOpen(true)}>AI Preferences</button>
            <button type="button" disabled={aiBusy || !muscle} className="journal-secondary" onClick={() => runAi('ideas')}>AI Recommendations</button>
          </div>
          {!muscle && <p className="journal-muted">Select a muscle group for recommendations.</p>}
          <p role="status" className="journal-notice">{aiStatus}</p>
          {recommendations.length > 0 && <div className="journal-tools journal-choice-list">{recommendations.map((item, index) => <button type="button" key={`${item.name}-${index}`} aria-pressed={exercise === item.name} className="journal-secondary" onClick={() => showExercise(item.name, item)}>{item.name}</button>)}</div>}
          {details?.instructions && <div className="journal-subsection"><h3>{exercise}: instructions</h3><p className="journal-muted">{Array.isArray(details.instructions) ? details.instructions.join(' ') : details.instructions}</p></div>}
          {Array.isArray(details?.commonMistakes) && !!details.commonMistakes.length && <ul className="plan-meals">{details.commonMistakes.map((item, index) => <li key={index}>{item}</li>)}</ul>}
        </details>
      </details>
      <TrainingHistory history={session.history}/>
      <CoachHistory owner={owner} revision={historyRevision} />
      <CuratedVideos />
      </div>
    </JournalLayout>
    {coachOpen && <CoachBoundary onClose={closeCoach}><Suspense fallback={<JournalDialog title="Opening Form Coach" onClose={closeCoach}><p role="status">Loading Form Coach…</p></JournalDialog>}>
      <FormCoach training={session} target={target} onCredit={applyCredit}
        onUndo={id => update(undoCredit(journal.get().session,id),'Coach count corrected.')}
        onSkip={() => update({...journal.get().session,restUntil:null})} onClose={closeCoach} onSaved={() => { setHistoryRevision(previous => previous + 1); setNotice('Coach session saved.'); }} />
    </Suspense></CoachBoundary>}
    {preferencesOpen && <JournalDialog title="AI workout preferences" onClose={() => setPreferencesOpen(false)}>
      <div className="journal-stack">
        {[
          ['goals', 'Fitness goals', ['Muscle Building', 'Weight Loss', 'Strength', 'Endurance', 'Flexibility', 'General Fitness']],
          ['experience', 'Experience level', ['Beginner', 'Intermediate', 'Advanced']],
          ['equipment', 'Available equipment', ['Dumbbells', 'Barbell', 'Resistance Bands', 'Pull-up Bar', 'Kettlebells', 'Bodyweight Only']],
          ['bodyParts', 'Focus areas', ['Chest', 'Back', 'Legs', 'Arms', 'Shoulders', 'Core', 'Full Body', 'Cardio']],
        ].map(([key, label, options]) => <fieldset key={key} className="journal-stack">
          <legend>{label}</legend><div className="journal-tools journal-choice-list">{options.map(value => <button key={value} type="button" className="journal-secondary" aria-pressed={Array.isArray(preferences[key]) ? preferences[key].includes(value) : preferences[key] === value} onClick={() => changePreference(key, value)}>{value}</button>)}</div>
        </fieldset>)}
        <div className="journal-tools"><button type="button" className="journal-secondary" onClick={() => setPreferencesOpen(false)}>Cancel</button><button type="button" className="journal-action" onClick={() => { setPreferencesOpen(false); runAi('plan'); }}>Generate AI Workout</button></div>
      </div>
    </JournalDialog>}
    {addOpen && <JournalDialog title="Add exercise" onClose={() => { if (!adding) setAddOpen(false); }}>
      <form className="journal-stack" onSubmit={addExercise}>
        <label>Exercise name<input id="exercise-editor" className="journal-field" type="search" placeholder="Search or enter your own" required maxLength={80} value={exerciseName} onChange={e => setExerciseName(e.target.value)}/></label>
        <div className="journal-tools journal-choice-list">{(exerciseName ? matches(exerciseName) : quickPicks).slice(0, 6).map(name => <button key={name} type="button" className="journal-secondary" aria-pressed={name === exerciseName} onClick={() => setExerciseName(name)}>{name}</button>)}</div>
        <div className="journal-two-fields">
          <label>Sets<input type="number" name="sets" className="journal-field" min="1" max="20" defaultValue="3" required /></label>
          <label>{movement(exerciseName) === 'plank' ? 'Seconds' : 'Reps'}<input type="number" name="reps" className="journal-field" min="1" max="999" defaultValue="10" required /></label>
        </div>
        <div className="journal-tools"><button type="button" disabled={adding} className="journal-secondary" onClick={() => setAddOpen(false)}>Cancel</button><button type="submit" disabled={!exerciseName.trim() || adding} className="journal-action">{adding ? 'Adding…' : 'Add to workout'}</button></div>
      </form>
    </JournalDialog>}
  </div>;
}

export default function Workout() {
  const { user, loading } = useAuth();
  const [view] = useSearchParams();
  const owner = user?.id || user?._id || null;
  if (loading) return <div className="journal-app"><JournalLayout title="Training" description="Log your training by hand or open Form Coach for camera-based feedback."><div className="journal-panel" role="status">Loading your workout…</div></JournalLayout></div>;
  return <WorkoutJournal key={JSON.stringify([owner,view.get('library'),view.get('add')])} owner={owner} />;
}