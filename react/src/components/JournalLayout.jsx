import { FiArrowDownRight } from 'react-icons/fi';

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

export default function JournalLayout({ title, description, sections = [], children }) {
  const today = new Date();
  return (
    <div className="journal-wrap journal-workspace">
      <main className="journal-main">
        <header className="journal-page-title">
          <h1>{title}</h1>
          <time>{dateFormat.format(today)}</time>
          <p>{description}</p>
        </header>
        {sections.length > 0 && <nav aria-label="On this page" className="journal-jumps">
          {sections.map(([id, label]) => <a key={id} href={`#${id}`}><FiArrowDownRight aria-hidden="true" /> {label}</a>)}
        </nav>}
        {children}
      </main>
    </div>
  );
}