import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ApiService from '../utils/api';
import { AdminSkeleton } from '../components/RouteSkeleton';
import './AdminDashboard.css';

const endpoint = '/api/v1/admin';
const pageSize = 25;
const metrics = [
  ['users', 'Total accounts'], ['activeUsers', 'Active accounts'], ['disabledUsers', 'Disabled accounts'],
  ['workouts', 'Saved workouts'], ['nutritionPlans', 'Nutrition plans'], ['contactMessages', 'Contact messages'],
];
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const date = value => value ? dateTime.format(new Date(value)) : 'Never';
const statusName = active => active ? 'Active' : 'Disabled';

function Pagination({ label, offset, total, onChange, busy }) {
  if (total <= pageSize && offset === 0) return null;
  return (
    <nav aria-label={label} className="admin-pagination">
      <button type="button" className="journal-secondary" disabled={busy || offset === 0}
        onClick={() => onChange(offset - pageSize)}>Previous</button>
      <span>Page {Math.floor(offset / pageSize) + 1}</span>
      <button type="button" className="journal-secondary" disabled={busy || offset + pageSize >= total}
        onClick={() => onChange(offset + pageSize)}>Next</button>
    </nav>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [accountOffset, setAccountOffset] = useState(0);
  const [auditOffset, setAuditOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(null);
  const [notice, setNotice] = useState('');
  const reload = () => setRevision(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    const get = async path => (await ApiService.makeRequest(`${endpoint}${path}`, { signal: controller.signal })).data;
    setLoading(true);
    setLoadError('');
    Promise.all([
      get('/summary'),
      get(`/users?limit=${pageSize}&offset=${accountOffset}`),
      get(`/audit?limit=${pageSize}&offset=${auditOffset}`),
    ]).then(([summary, accounts, audit]) => {
      if (!controller.signal.aborted) setData({ summary, accounts, audit });
    }).catch(error => {
      if (!controller.signal.aborted) {
        if (error.status === 403) {
          setData(null);
          setLoadError('Your account no longer has administrator access.');
        } else {
          setLoadError('Could not load dashboard data.');
        }
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [accountOffset, auditOffset, revision]);

  async function changeStatus(user) {
    if (saving || loading || user.isAdmin) return;
    setSaving(user.id);
    setActionError('');
    setNotice('');
    try {
      await ApiService.makeRequest(`${endpoint}/users/${encodeURIComponent(user.id)}/status`, {
        method: 'PATCH', body: { isActive: !user.isActive },
      });
      setNotice(`${user.email} is now ${statusName(!user.isActive).toLowerCase()}.`);
      setAuditOffset(0);
      setLoading(true);
      reload();
    } catch (error) {
      setActionError(`Could not change ${user.email}. ${error.message}`);
      if (error.status === 403) reload();
    } finally {
      setSaving(null);
    }
  }

  const busy = loading || !!saving;
  return (
    <div className="admin-console">
      <header className="admin-bar">
        <div className="journal-wrap admin-bar-inner">
          <p className="admin-brand">FitLife <span>Administration</span></p>
          <nav aria-label="Account navigation">
            <Link className="journal-secondary" to="/profile">My profile</Link>
            <Link className="journal-secondary" to="/signout">Sign out</Link>
          </nav>
        </div>
      </header>
      <main className="journal-wrap admin-main">
        <p className="journal-kicker">Account operations</p>
        <h1>Admin dashboard</h1>
        <p className="journal-muted">Monitor FitLife activity, manage customer access, and review account changes.</p>
        <p className="journal-notice" role="status">{notice || (loading && data ? 'Updating dashboard…' : '')}</p>
        {loading && !data && <AdminSkeleton />}
        {loadError && <div className="admin-message">
          <p className="auth-error" role="alert">{loadError}</p>
          <button type="button" className="journal-secondary" disabled={busy} onClick={reload}>Retry dashboard</button>
        </div>}
        {data && <>
          <section aria-labelledby="admin-overview" className="admin-block">
            <h2 id="admin-overview">Overview</h2>
            <dl className="admin-metrics">
              {metrics.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{data.summary[key].toLocaleString()}</dd></div>)}
            </dl>
          </section>
          <section aria-labelledby="admin-accounts" className="journal-panel admin-block">
            <h2 id="admin-accounts">Accounts</h2>
            <p className="journal-muted">Disabling a customer blocks sign-in and existing sessions. Administrators cannot be changed here.</p>
            {actionError && <p className="auth-error" role="alert">{actionError}</p>}
            {data.accounts.users.length === 0 && <p className="journal-empty">No accounts on this page.</p>}
            <ul className="admin-list">
              {data.accounts.users.map(user => (
                <li key={user.id} className="admin-account">
                  <div>
                    <p className="admin-label">{[user.firstName, user.lastName].filter(Boolean).join(' ') || 'FitLife member'}</p>
                    <p>{user.email}</p>
                  </div>
                  <div>
                    <p className="admin-label">{statusName(user.isActive)} · {user.isAdmin ? 'Administrator' : 'Customer'}</p>
                    <p>Last sign-in: {date(user.lastLogin)}</p>
                  </div>
                  {!user.isAdmin && <button type="button" className="journal-secondary" aria-disabled={busy}
                    aria-label={`${user.isActive ? 'Disable' : 'Enable'} ${user.email}`} onClick={() => changeStatus(user)}>
                    {saving === user.id ? 'Saving…' : user.isActive ? 'Disable' : 'Enable'}
                  </button>}
                </li>
              ))}
            </ul>
            <Pagination label="Accounts pages" offset={accountOffset} total={data.accounts.total} onChange={setAccountOffset} busy={busy} />
          </section>
          <section aria-labelledby="admin-audit" className="journal-panel admin-block">
            <h2 id="admin-audit">Status audit</h2>
            {data.audit.events.length === 0 && <p className="journal-empty">No status changes recorded on this page.</p>}
            <ul className="admin-list">
              {data.audit.events.map(event => (
                <li key={event.id} className="admin-event">
                  <div>
                    <p className="admin-label">{statusName(event.beforeActive)} → {statusName(event.afterActive)}</p>
                    <p>Account: {event.targetEmail ?? event.targetId}</p>
                  </div>
                  <div>
                    <p>Changed by: {event.actorEmail ?? event.actorId}</p>
                    <time dateTime={event.createdAt}>{date(event.createdAt)}</time>
                  </div>
                </li>
              ))}
            </ul>
            <Pagination label="Audit pages" offset={auditOffset} total={data.audit.total} onChange={setAuditOffset} busy={busy} />
          </section>
        </>}
      </main>
    </div>
  );
}
