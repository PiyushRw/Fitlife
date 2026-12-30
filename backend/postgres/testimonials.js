import { Router } from 'express';
import asyncHandler from 'express-async-handler';
import AppError from '../utils/appError.js';
import { cleanText } from './profile.js';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const fields = 'id AS "_id", id, user_id AS "user", content, rating, name, role, status, created_at AS "createdAt"';
const one = async (db, sql, params) => (await db.query(sql, params)).rows[0];
const notFound = () => new AppError('No testimonial found with that ID', 404);
const item = (res, testimonial, code = 200) => {
  if (!testimonial) throw notFound();
  res.status(code).json({ status: 'success', data: { testimonial } });
};
const defaults = [
  ['Sarah Johnson', 'Fitness Enthusiast', 5, '2024-06-15', 'FitLife has completely transformed my fitness journey! The personalized workout plans and nutrition guidance are top-notch.'],
  ['Michael Chen', 'Beginner', 5, '2024-06-10', 'As a beginner, I was intimidated by the gym. FitLife made it easy to get started with clear instructions and progress tracking.'],
  ['Emma Davis', 'Yoga Instructor', 4, '2024-06-05', 'The community support and expert advice have kept me motivated throughout my fitness journey. Highly recommended!'],
].map(([name, role, rating, date, content], i) => ({
  _id: `default${i + 1}`, name, role, rating, content, status: 'approved', user: null, createdAt: new Date(date),
}));

function values(input) {
  const content = input.content === undefined ? null : cleanText(input.content);
  const rating = input.rating === undefined ? null : typeof input.rating === 'number' || typeof input.rating === 'string' ? Number(input.rating) : NaN;
  const name = input.name === undefined ? null : cleanText(input.name);
  const role = input.role === undefined ? null : cleanText(input.role);
  if ((content !== null && (!content || content.length > 1000)) ||
      (rating !== null && !(rating >= 1 && rating <= 5)) || name === '' || role === '') {
    throw new AppError('Invalid testimonial content, rating, name or role', 400);
  }
  return { content, rating, name, role };
}

export function testimonialRouter(db, protect) {
  const router = Router();
  router.get('/', asyncHandler(async (req, res) => {
    // The existing browser feed is capped at three cards. Count matching approved rows in the same snapshot.
    const { total, rows } = await one(db, `WITH matches AS (
      SELECT ${fields} FROM fitlife.testimonials WHERE status = 'approved'
        AND ($1::text IS NULL OR name = $1) AND ($2::text IS NULL OR role = $2)
        AND ($3::text IS NULL OR rating::text = $3) AND ($4::text IS NULL OR content = $4)
        AND ($5::text IS NULL OR user_id::text = $5) AND ($6::text IS NULL OR id::text = $6)
    ), latest AS (SELECT * FROM matches ORDER BY "createdAt" DESC, id DESC LIMIT 3)
    SELECT (SELECT count(*)::int FROM matches) AS total,
      (SELECT COALESCE(jsonb_agg(latest ORDER BY "createdAt" DESC, id DESC), '[]') FROM latest) AS rows`,
    ['name', 'role', 'rating', 'content', 'user', '_id'].map(key => typeof req.query[key] === 'string' ? req.query[key] : null));
    const testimonials = [...rows, ...defaults.filter(row => !rows.some(real => real.content === row.content))].slice(0, 3);
    res.json({ status: 'success', results: testimonials.length, total: Math.max(total, testimonials.length),
      isDefault: rows.length < testimonials.length, data: { testimonials } });
  }));
  router.post('/', protect, asyncHandler(async (req, res) => {
    const { content, rating, name, role } = values(req.body ?? {});
    if (!content || rating === null) throw new AppError('Please provide testimonial content and rating', 400);
    // The existing submission endpoint auto-approves; only operators can change moderation status.
    item(res, await one(db, `INSERT INTO fitlife.testimonials (user_id, content, rating, name, role, status)
      VALUES ($1,$2,$3,$4,$5,'approved') RETURNING ${fields}`,
    [req.user.id, content, rating, name ?? (cleanText(req.user.name) || 'Anonymous'), role ?? 'Member']), 201);
  }));
  router.get('/my-testimonials', protect, asyncHandler(async (req, res) => {
    const { rows: testimonials } = await db.query(`SELECT ${fields} FROM fitlife.testimonials
      WHERE user_id = $1 ORDER BY created_at DESC, id DESC`, [req.user.id]);
    res.json({ status: 'success', results: testimonials.length, data: { testimonials } });
  }));

  const moderate = asyncHandler(async (req, res, next) => {
    if (!await one(db, 'SELECT id FROM fitlife.users WHERE id = $1 AND is_active AND is_admin', [req.user.id])) {
      throw new AppError('You do not have permission to perform this action', 403);
    }
    if (!uuid.test(req.params.id)) throw notFound();
    next();
  });
  router.route('/:id').all(protect, moderate)
    .get(asyncHandler(async (req, res) => item(res, await one(db,
      `SELECT ${fields} FROM fitlife.testimonials WHERE id = $1`, [req.params.id]))))
    .patch(asyncHandler(async (req, res) => {
      const input = req.body ?? {};
      const { content, rating, name, role } = values(input);
      if (input.status !== undefined && !['pending', 'approved', 'rejected'].includes(input.status)) {
        throw new AppError('Invalid testimonial status', 400);
      }
      // Ownership and createdAt are immutable via moderation.
      item(res, await one(db, `UPDATE fitlife.testimonials SET content = COALESCE($2, content), rating = COALESCE($3, rating),
        name = COALESCE($4, name), role = COALESCE($5, role), status = COALESCE($6, status) WHERE id = $1 RETURNING ${fields}`,
      [req.params.id, content, rating, name, role, input.status ?? null]));
    }))
    .delete(asyncHandler(async (req, res) => {
      if (!await one(db, 'DELETE FROM fitlife.testimonials WHERE id = $1 RETURNING id', [req.params.id])) throw notFound();
      res.status(204).end();
    }));
  return router;
}
