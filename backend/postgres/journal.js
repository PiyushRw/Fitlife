import express from 'express';
import asyncHandler from 'express-async-handler';
import AppError from '../utils/appError.js';

const fields = (value, allowed) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).every(key => allowed.includes(key));
const count = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => count(value) && value > 0;
const timestamp = value => count(value) && value <= 8640000000000000;
const label = value => typeof value === 'string' && value.length <= 160 && value.trim().length > 0
  && !/[\p{Cc}\p{Cs}]|(?:data|blob):|https?:\/\/|bearer\s|eyJ[\w-]+\.[\w-]+\./iu.test(value);

function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{1,2}-\d{1,2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function validLog(log) {
  return fields(log, ['reps', 'weight', 'source', 'at']) && positive(log.reps)
    && (log.weight === null || (Number.isFinite(log.weight) && log.weight >= 0))
    && (log.source === undefined || log.source === 'manual' || (log.source === 'coach' && log.weight === null))
    && (log.at === undefined || timestamp(log.at));
}

function validExercises(rows) {
  return Array.isArray(rows) && rows.length <= 100 && rows.every(row =>
    fields(row, ['id', 'name', 'sets', 'reps', 'logs', 'partial', 'completed', 'exerciseId'])
    && label(row.id) && label(row.name) && positive(row.sets) && row.sets <= 20 && positive(row.reps)
    && Array.isArray(row.logs) && row.logs.length <= row.sets && row.logs.every(validLog)
    && (row.partial === undefined || count(row.partial))
    && (row.completed === undefined || typeof row.completed === 'boolean')
    && (row.exerciseId == null || label(row.exerciseId)));
}

function validJournal(journal) {
  return fields(journal, ['day', 'restSeconds', 'restUntil', 'exercises', 'history'])
    && validDay(journal.day) && count(journal.restSeconds) && journal.restSeconds <= 86400
    && (journal.restUntil === null || timestamp(journal.restUntil)) && validExercises(journal.exercises)
    && Array.isArray(journal.history) && journal.history.length <= 100
    && journal.history.every(entry => fields(entry, ['finishedAt', 'exercises'])
      && timestamp(entry.finishedAt) && validExercises(entry.exercises));
}

export function journalRouter(db, protect) {
  const router = express.Router();
  router.use(protect, (req, res, next) => {
    if (Object.keys(req.query).length) return next(new AppError('Unexpected journal parameters', 400));
    next();
  });
  router.get('/', asyncHandler(async (req, res) => {
    const { rows: [data] } = await db.query(
      'SELECT revision, journal FROM fitlife.workout_journals WHERE user_id = $1', [req.user.id]);
    res.json({ success: true, data: data ?? { revision: 0, journal: null } });
  }));
  router.put('/', asyncHandler(async (req, res) => {
    if (!fields(req.body, ['revision', 'journal']) || !count(req.body.revision) || !validJournal(req.body.journal)) {
      throw new AppError('Invalid workout journal', 400);
    }
    const { revision, journal } = req.body;
    // A stale update must never recreate a missing snapshot. Both branches compare atomically.
    const result = revision === 0
      ? await db.query(`INSERT INTO fitlife.workout_journals (user_id, journal) VALUES ($1, $2)
          ON CONFLICT (user_id) DO NOTHING RETURNING revision, journal`, [req.user.id, journal])
      : await db.query(`UPDATE fitlife.workout_journals SET journal = $2, revision = revision + 1
          WHERE user_id = $1 AND revision = $3::bigint RETURNING revision, journal`, [req.user.id, journal, revision]);
    if (!result.rowCount) throw new AppError('Workout journal changed. Reload before saving.', 409);
    res.json({ success: true, data: result.rows[0] });
  }));
  return router;
}
