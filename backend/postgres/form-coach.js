import express from 'express';
import asyncHandler from 'express-async-handler';
import AppError from '../utils/appError.js';
import { createVideoSearch } from './form-coach-videos.js';

const exercises = new Map([
  ['squat', 'squat'], ['push-up', 'push up'], ['bicep-curl', 'bicep curl'],
  ['lunge', 'lunge'], ['shoulder-press', 'shoulder press'], ['plank', 'plank'],
]);
const counters = ['reps', 'incompleteReps', 'issueReps', 'sets'];
const metricKeys = [...counters, 'holdSeconds', 'issues'];
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const exactKeys = (value, keys) => record(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const count = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
const contextText = value => typeof value === 'string' && value.length <= 80 && value === value.trim() &&
  /^[\p{L}\p{N}][\p{L}\p{N} _'’().,\-–—/]*$/u.test(value);
const badSession = () => new AppError('Invalid form coach session metrics', 400);

function validateSession(input) {
  if (!exactKeys(input, ['durationSeconds', 'exercises']) || !count(input.durationSeconds, 14400) || !record(input.exercises)) {
    throw badSession();
  }
  const entries = Object.entries(input.exercises);
  if (!entries.length || entries.length > exercises.size) throw badSession();
  for (const [exercise, value] of entries) {
    if (!exercises.has(exercise) || !exactKeys(value, metricKeys) || !counters.every(key => count(value[key], 2000)) ||
        !Number.isFinite(value.holdSeconds) || value.holdSeconds < 0 || value.holdSeconds > input.durationSeconds ||
        !record(value.issues)) throw badSession();
    const issues = Object.entries(value.issues);
    if (issues.length > 16 || issues.some(([cue, total]) => !contextText(cue) || !count(total, 2000))) throw badSession();
  }
}

function queryParams(req, allowed) {
  const params = new Map();
  const start = req.originalUrl.indexOf('?');
  if (start === -1) return params;
  for (const [key, value] of new URLSearchParams(req.originalUrl.slice(start + 1))) {
    if (!allowed.includes(key) || params.has(key)) throw new AppError('Invalid form coach query', 400);
    params.set(key, value);
  }
  return params;
}

function pageValue(params, key, fallback, min, max) {
  if (!params.has(key)) return fallback;
  const value = params.get(key);
  if (!/^\d{1,4}$/.test(value) || Number(value) < min || Number(value) > max) {
    throw new AppError('Invalid history pagination', 400);
  }
  return Number(value);
}

const columns = 'id, duration_seconds AS "durationSeconds", exercises, created_at AS "createdAt"';

export function formCoachRouter(db, { protect, youtube }) {
  const router = express.Router();
  const search = createVideoSearch(youtube);

  router.post('/sessions', protect, asyncHandler(async (req, res) => {
    validateSession(req.body);
    const { rows: [data] } = await db.query(`INSERT INTO fitlife.form_coach_sessions (user_id, duration_seconds, exercises)
      VALUES ($1, $2, $3) RETURNING ${columns}`, [req.user.id, req.body.durationSeconds, req.body.exercises]);
    res.status(201).json({ success: true, data });
  }));

  router.get('/sessions/period', protect, asyncHandler(async (req,res) => {
    const params=queryParams(req,['start','end']);
    const start=Number(params.get('start')),end=Number(params.get('end'));
    if (![start,end].every(v=>Number.isSafeInteger(v) && v>0 && v<4102444800000) || end<=start || end-start>32*86400000) {
      throw new AppError('Invalid reporting period',400);
    }
    const {rows}=await db.query(`SELECT movement.key,
      SUM((movement.value->>'reps')::int)::int AS reps,
      SUM((movement.value->>'holdSeconds')::float) AS "holdSeconds",
      (SELECT count(*)::int FROM fitlife.form_coach_sessions WHERE user_id=$1 AND created_at >= $2 AND created_at < $3) AS sessions
      FROM fitlife.form_coach_sessions s CROSS JOIN LATERAL jsonb_each(s.exercises) movement
      WHERE s.user_id=$1 AND s.created_at >= $2 AND s.created_at < $3 GROUP BY movement.key`,
    [req.user.id,new Date(start),new Date(end)]);
    res.json({success:true,data:{sessions:rows[0]?.sessions || 0,exercises:Object.fromEntries(rows.map(({key,reps,holdSeconds})=>[key,{reps,holdSeconds}]))}});
  }));

  router.get('/sessions', protect, asyncHandler(async (req, res) => {
    const params = queryParams(req, ['limit', 'offset']);
    const limit = pageValue(params, 'limit', 20, 1, 50);
    const offset = pageValue(params, 'offset', 0, 0, 5000);
    const { rows: data } = await db.query(`SELECT ${columns} FROM fitlife.form_coach_sessions WHERE user_id = $1
      ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`, [req.user.id, limit, offset]);
    res.json({ success: true, data });
  }));

  router.get('/videos', asyncHandler(async (req, res) => {
    const params = queryParams(req, ['exercise', 'equipment', 'cue']);
    const text = key => params.get(key)?.trim().replace(/\s+/g, ' ').toLowerCase();
    const exercise = text('exercise');
    const equipment = text('equipment');
    const cue = text('cue');
    if (!contextText(exercise) || [equipment, cue].some(value => value && !contextText(value)) ||
        [...params.values()].some(value => value.length > 80)) {
      throw new AppError('Invalid form coach video context', 400);
    }
    const query = [equipment, exercises.get(exercise) ?? exercise, 'proper form', cue === 'proper form' ? '' : cue].filter(Boolean).join(' ');
    res.json({ success: true, data: await search(query) });
  }));

  return router;
}