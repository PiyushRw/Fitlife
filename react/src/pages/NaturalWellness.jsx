import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FiChevronDown, FiSearch } from 'react-icons/fi';
import guides from '../wellness/natural.json';
import './NaturalWellness.css';

const categories = ['All', ...new Set(guides.flatMap(guide => guide.categories))];
const safety = [
  ['Allergies', 'allergies'], ['When to avoid', 'avoid'], ['Drug interactions', 'interactions'],
  ['When to get medical advice', 'clinician'], ['Emergency signs', 'emergency'],
];

function matches(guide, query) {
  const index = [guide.id, guide.title, ...guide.keywords, ...guide.categories, guide.use].join(' ').toLowerCase();
  return query.toLowerCase().split(/[^\p{L}\p{N}]+/u).every(word => index.includes(word));
}

function Guide({ guide, selected }) {
  const disclosure = useRef(null);
  useLayoutEffect(() => {
    if (!selected) return;
    disclosure.current.open = true;
    const summary = disclosure.current.querySelector('summary');
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'start' });
  }, [selected]);

  return (
    <details ref={disclosure} id={`natural-${guide.id}`}>
      <summary>
        <span><strong>{guide.title}</strong><small>{guide.categories.join(' · ')}</small></span>
        <span className="nw-grade">{guide.grade}</span><FiChevronDown aria-hidden="true" />
      </summary>
      <div className="nw-body">
        <h2>What to try</h2><p>{guide.use}</p>
        <h2>Evidence and limits</h2><p>{guide.limits}</p>
        <dl>{safety.map(([label, key]) => (
          <div key={key}><dt>{label}</dt><dd>{guide[key]}</dd></div>
        ))}</dl>
        <h2>Sources</h2>
        <ul>{guide.sources.map(source => (
          <li key={source.url}><a href={source.url} rel="noopener noreferrer" target="_blank">{source.title}</a></li>
        ))}</ul>
      </div>
    </details>
  );
}

export default function NaturalWellness() {
  const location = useLocation();
  const navigate = useNavigate();
  const input = useRef(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [selected, setSelected] = useState(null);

  useLayoutEffect(() => {
    // Consume legacy search links once. Never copy free text into router state or storage.
    if (!location.search && location.state?.naturalLocal) return;
    const params = new URLSearchParams(location.search);
    const target = guides.find(g => g.id === params.get('concern'));
    setSelected(target?.id || null);
    setCategory('All');
    setQuery(target ? '' : (params.get('q') || '').slice(0, 160));
    if (!target && params.has('q')) input.current.focus();
    const clean = target ? `?concern=${target.id}` : '';
    if (location.search !== clean) {
      navigate({ pathname: location.pathname, search: clean }, { replace: true, state: { naturalLocal: true } });
    }
  }, [location, navigate]);

  function filter(text, group) {
    if (selected) navigate(location.pathname, { replace: true, state: { naturalLocal: true } });
    setSelected(null);
    setQuery(text);
    setCategory(group);
  }

  const results = guides.filter(g => selected ? selected === g.id :
    (category === 'All' || g.categories.includes(category)) && matches(g, query));

  return (
    <main className="journal-wrap nw-page">
      <header>
        <h1>Natural Wellness</h1>
        <p>Explore food, drinks and daily habits for adults. These guides don’t diagnose symptoms or replace prescribed care.</p>
      </header>
      <div className="nw-layout">
        <section aria-label="Find a guide">
          <label htmlFor="natural-search">Search by concern or symptom</label>
          <div className="nw-field"><FiSearch aria-hidden="true" />
            <input ref={input} id="natural-search" type="search" autoComplete="off" spellCheck={false} maxLength={160}
              placeholder="Try high BP, bloating or ginger" value={query} onChange={e => filter(e.target.value, category)} />
          </div>
          <small>What you type stays on this page.</small>
          <div className="nw-filters" role="group" aria-label="Categories">
            {categories.map(c => <button type="button" key={c} aria-pressed={!selected && c === category}
              onClick={() => filter(query, c)}>{c}</button>)}
          </div>
          <p className="nw-note">For severe trouble breathing, sudden throat swelling or persistent chest pain, call local emergency services now.</p>
        </section>
        <section id="natural-results" aria-label="Wellness guides">
          <div className="nw-count">
            <span role="status">{results.length} {results.length === 1 ? 'guide' : 'guides'}</span>
            {(selected || query || category !== 'All') && <button type="button" onClick={() => { filter('', 'All'); input.current.focus(); }}>Show all guides</button>}
          </div>
          {results.map(guide => <Guide key={selected ? `${guide.id}-${location.key}` : guide.id} guide={guide} selected={guide.id === selected} />)}
          {!results.length && <p className="nw-note">No guides match. Try a shorter term or clear the filters.</p>}
          <p className="nw-key"><b>Evidence key:</b> Strong means research supports the approach. Guidance means recommended self-care. Limited means the benefit is uncertain. These are editorial labels, not clinical ratings.</p>
        </section>
      </div>
    </main>
  );
}
