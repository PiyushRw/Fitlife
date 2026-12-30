import { lazy, Suspense, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/journal.css';

const FormCoach = lazy(() => import('../src/form-coach/FormCoach.jsx'));

export function Fixture() {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(null);
  return <>
    <button onClick={() => setOpen(true)}>Open coach</button>
    <output data-saved={saved?.id} />
    <Suspense fallback="Loading coach">
      {open && <FormCoach onClose={() => setOpen(false)} onSaved={setSaved} />}
    </Suspense>
  </>;
}

createRoot(document.getElementById('root')).render(<Fixture />);
