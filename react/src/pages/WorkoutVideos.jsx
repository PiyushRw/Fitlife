import { useEffect, useState } from 'react';
import { FiExternalLink } from 'react-icons/fi';
import ApiService from '../utils/api';

const curated = [
  ['IODxDxX7oi4', 'The Perfect Push Up | Do it right!', 'Calisthenicmovement'],
  ['ultWZbUMPL8', 'The Back Squat', 'CrossFit'],
  ['ASdvN_XEl_c', 'Planks for Beginners', 'BowFlex'],
  ['jEy_czb3RKA', 'How To: Romanian Deadlift', 'Alan Thrall (Untamed Strength)'],
  ['ykJmrZ5v0Oo', 'How to Do a Dumbbell Biceps Curl', 'Howcast'],
  ['eGo4IYlbE5g', 'The Perfect Pull Up', 'Calisthenicmovement'],
];
const equipmentOptions = ['bodyweight', 'barbell', 'dumbbells', 'kettlebell', 'resistance bands', 'machine', 'bench', 'pull-up bar'];
const cues = ['proper form', 'range of motion', 'common mistakes', 'tempo', 'alignment'];

function equipmentFor(name, details) {
  const explicit = Array.isArray(details?.equipment) ? details.equipment.join(' ') : details?.equipment;
  const equipment = `${explicit || ''} ${name}`.toLowerCase();
  return equipmentOptions.slice(1).find(option => equipment.includes(option) || equipment.includes(option.replace(/s$/, '')))
    || (/leg press|leg curl|cable|lat pulldown|pec deck/.test(equipment) ? 'machine' : 'bodyweight');
}

function safeSearchUrl(value, fallback) {
  try {
    const url = new URL(value);
    if (url.origin === 'https://www.youtube.com' && url.pathname === '/results' && url.searchParams.get('search_query')) return url.href;
  } catch { /* use the local search URL */ }
  return fallback;
}

function VideoLink({ id, title, channel }) {
  return <li><a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer">{title}<FiExternalLink aria-hidden="true" /></a><span>{channel}</span></li>;
}

export default function WorkoutVideos({ exercise, details }) {
  const [equipment, setEquipment] = useState(() => equipmentFor(exercise, details));
  const [cue, setCue] = useState(cues[0]);
  const [result, setResult] = useState(null);
  const params = new URLSearchParams({ exercise, equipment, cue }).toString();
  const fallback = `https://www.youtube.com/results?${new URLSearchParams({ search_query: `${exercise} ${equipment} ${cue}` })}`;
  const current = result?.params === params ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    ApiService.makeRequest(`/api/v1/workouts/form-coach/videos?${params}`, { signal: controller.signal })
      .then(response => {
        if (controller.signal.aborted) return;
        if (!response.success || !Array.isArray(response.data?.videos)) throw new Error('Invalid video response');
        setResult({ params, searchUrl: response.data.searchUrl, videos: response.data.videos.filter(item => item && /^[\w-]{11}$/.test(item.id) && typeof item.title === 'string' && item.title.trim()) });
      })
      .catch(() => { if (!controller.signal.aborted) setResult({ params, failed: true }); });
    return () => controller.abort();
  }, [params]);

  return <section className="journal-subsection" aria-label="Exercise videos">
    <h3>Videos for {exercise}</h3>
    <div className="journal-two-fields">
      <label>Video equipment<select className="journal-field" value={equipment} onChange={e => setEquipment(e.target.value)}>{equipmentOptions.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Form cue<select className="journal-field" value={cue} onChange={e => setCue(e.target.value)}>{cues.map(item => <option key={item}>{item}</option>)}</select></label>
    </div>
    <p role="status" className="journal-muted">{!current ? 'Looking for videos…' : current.failed ? 'Video results unavailable. You can still search on YouTube.' : current.videos.length === 0 ? 'No video results here. Try the search on YouTube.' : ''}</p>
    {current?.videos?.length > 0 && <ul className="journal-video-links">{current.videos.map(video => <VideoLink key={video.id} {...video} />)}</ul>}
    <a className="journal-secondary" href={safeSearchUrl(current?.searchUrl, fallback)} target="_blank" rel="noopener noreferrer">Search on YouTube <FiExternalLink aria-hidden="true" /></a>
  </section>;
}

export function CuratedVideos() {
  return <details className="journal-disclosure-panel journal-panel"><summary>Curated technique videos</summary>
    <p className="journal-muted">Previous FitLife picks, separate from your search results.</p>
    <ul className="journal-video-links">{curated.map(([id, title, channel]) => <VideoLink key={id} id={id} title={title} channel={channel} />)}</ul>
  </details>;
}
