export default function SyncNotice({ journal }) {
  if (!journal.owner) return null;
  if (journal.status === 'conflict') return <div className="journal-tools">
    <p>Training changed on another device. Sync paused. Loading the server copy discards unsynced changes.</p>
    <button className="journal-secondary" onClick={() => journal.sync(true,true)}>Load server copy</button>
  </div>;
  if (journal.status === 'offline') return <div className="journal-tools">
    <p>{journal.volatile ? 'Not saved. Keep this page open.' : 'Training on this device only. Sync unavailable.'}</p>
    <button className="journal-secondary" onClick={() => journal.sync(true)}>Retry sync</button>
  </div>;
  return <p className="journal-muted">{journal.status === 'saved' ? 'Training synced' : 'Syncing training…'}</p>;
}
