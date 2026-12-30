const prefix = 'fitlife_manual_session_v1:';

export function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-');
}

const validCount = n => Number.isInteger(n) && n > 0;
const validWeight = n => Number.isFinite(n) && n >= 0;

function cleanRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap(item => {
    if (typeof item?.id !== 'string' || !item.id || typeof item.name !== 'string' || !item.name.trim() ||
        !validCount(item.sets) || item.sets > 20 || !validCount(item.reps)) return [];
    // Older journals stored a single completion and load for all sets.
    let logs = [];
    if (Array.isArray(item.logs)) {
      logs = item.logs.filter(log => validCount(log?.reps) && (validWeight(log.weight) || (log.source === 'coach' && log.weight === null))).slice(0, item.sets);
    } else if (item.completed === true && validWeight(item.weight)) {
      logs = Array.from({ length: item.sets }, () => ({ reps: item.reps, weight: item.weight }));
    } else if (item.completed !== undefined && item.completed !== false) return [];
    const { id, name, sets, reps, exerciseId } = item;
    const partial = item.partial > 0 && Number.isInteger(item.partial) && item.partial < reps && logs.length < sets ? item.partial : 0;
    return [{ id, name, sets, reps, ...(exerciseId ? { exerciseId } : {}), partial, logs, completed: logs.length === sets }];
  });
}

export function readSession(owner, day) {
  if (!owner) return null;
  try {
    const record = JSON.parse(localStorage.getItem(prefix + owner));
    if (!Array.isArray(record?.exercises) || (day && record.day !== day)) return null;
    const exercises = cleanRows(record.exercises);
    const history = Array.isArray(record.history) ? record.history.flatMap(entry => {
      const rows = cleanRows(entry?.exercises).filter(row => row.logs.length);
      return rows.length && Number.isFinite(entry.finishedAt) ? [{ finishedAt: entry.finishedAt, exercises: rows }] : [];
    }) : [];
    if (record.exercises.length && !exercises.length && !history.length) return null;
    return { day: record.day, exercises, history,
      restSeconds: [0, 30, 60, 90, 120, 180].includes(record.restSeconds) ? record.restSeconds : 60,
      restUntil: Number.isFinite(record.restUntil) && record.restUntil > Date.now() ? record.restUntil : null };
  } catch {
    return null;
  }
}

export function writeSession(owner, session) {
  if (!owner) return false;
  try {
    localStorage.setItem(prefix + owner, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

// Today reports exercises; the active logger reports individual sets.
export function sessionProgress(session) {
  const rows = session?.exercises ?? [];
  return { total: rows.length, completed: rows.filter(row => row.completed).length };
}

export function setProgress(session) {
  const rows = session?.exercises ?? [];
  return { total: rows.reduce((sum, row) => sum + row.sets, 0),
    completed: rows.reduce((sum, row) => sum + row.logs.length, 0) };
}

export function nextExercise(session) {
  return session.exercises.find(row => row.logs.length < row.sets);
}

export function logSet(session, reps, weight, now = Date.now()) {
  const current = nextExercise(session);
  if (!current || !validCount(reps) || !validWeight(weight)) return session;
  const exercises = session.exercises.map(row => row === current ? { ...row, partial: 0, completed: row.logs.length + 1 === row.sets, logs: [...row.logs, { reps, weight, at: now, source: 'manual' }] } : row);
  const restUntil = session.restSeconds && nextExercise({ exercises }) ? now + session.restSeconds * 1000 : null;
  return { ...session, day: localDay(new Date(now)), exercises, restUntil };
}

export function undoSet(session) {
  const last = session.exercises.filter(row => row.logs.length).sort((a,b) => (a.logs.at(-1).at || 0) - (b.logs.at(-1).at || 0)).at(-1);
  if (!last) return session;
  return { ...session, restUntil: null, exercises: session.exercises.map(row =>
    row === last ? { ...row, completed: false, logs: row.logs.slice(0, -1) } : row) };
}

export function finishSession(session, finishedAt = Date.now()) {
  const exercises = session.exercises.filter(row => row.logs.length);
  if (!exercises.length) return session;
  const history = [{ finishedAt, exercises }, ...session.history].slice(0, 100);
  return { ...session, day: localDay(), history, exercises: [], restUntil: null };
}
const aliases = new Map(Object.entries({
  squat: ['squat','squats','barbellsquat','barbellsquats','bodyweightsquat','bodyweightsquats'],
  'push-up': ['pushup','pushups'], lunge: ['lunge','lunges'], plank: ['plank','planks'],
  'bicep-curl': ['bicepcurl','bicepcurls','bicepscurl','bicepscurls','dumbbellcurl','dumbbellcurls','dumbbellbicepcurl'],
  'shoulder-press': ['shoulderpress','shoulderpresses','dumbbellshoulderpress','overheadpress'],
}).flatMap(([id, names]) => names.map(name => [name,id])));
export const movement = name => aliases.get(name.toLowerCase().replace(/[\s-]/g,''));
export const unit = name => movement(name) === 'plank' ? 'seconds' : 'reps';
export function createCounter() {
  const seen = new Map();
  return (id, metric) => {
    const count = Math.floor(id === 'plank' ? metric?.holdSeconds : metric?.reps);
    const previous = seen.get(id) || 0;
    if (!Number.isSafeInteger(count) || count <= previous) return 0;
    seen.set(id, count);
    return count - previous;
  };
}

export function credit(session, id, amount, now = Date.now()) {
  if (!id || !validCount(amount) || session.restUntil > now) return session;
  const row = session.exercises.find(r => movement(r.name) === id && r.logs.length < r.sets);
  if (!row) return session;
  let partial = (row.partial || 0) + amount;
  const logs = [...row.logs];
  while (partial >= row.reps && logs.length < row.sets) {
    logs.push({ reps: row.reps, weight: null, source: 'coach', at: now });
    partial -= row.reps;
    if (session.restSeconds) { partial = 0; break; }
  }
  const completed = logs.length === row.sets;
  const exercises = session.exercises.map(r => r !== row ? r : { ...r, logs, completed, partial: completed ? 0 : partial });
  const restUntil = logs.length > row.logs.length && session.restSeconds && nextExercise({exercises}) ? now + session.restSeconds * 1000 : null;
  return { ...session, day: localDay(new Date(now)), exercises, restUntil };
}

export function undoCredit(session, id) {
  const rows = session.exercises.filter(r => movement(r.name) === id);
  const row = rows.find(r => r.partial) || rows.findLast(r => r.logs.at(-1)?.source === 'coach');
  if (!row) return session;
  const logs = row.partial ? row.logs : row.logs.slice(0,-1);
  const partial = (row.partial || row.reps) - 1;
  return { ...session, restUntil: null, exercises: session.exercises.map(r => r === row ? {...r, completed:false, logs, partial} : r) };
}