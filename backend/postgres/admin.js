import express from 'express';
import asyncHandler from 'express-async-handler';
import AppError from '../utils/appError.js';
import { isObject } from './profile.js';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const adminRequired = () => new AppError('Administrator access required', 403);
const userFields = `id, first_name AS "firstName", last_name AS "lastName", email,
  is_active AS "isActive", is_admin AS "isAdmin", created_at AS "createdAt", last_login AS "lastLogin"`;

function pageParameters({ limit = '25', offset = '0' }) {
  if (![limit, offset].every(value => typeof value === 'string' && /^\d{1,9}$/.test(value)) || +limit < 1 || +limit > 100) {
    throw new AppError('Invalid pagination', 400);
  }
  return [+limit, +offset];
}

export function adminRouter(db, protect) {
  const router = express.Router();
  router.use(protect, (req, res, next) => {
    if (req.user.isAdmin !== true) return next(adminRequired());
    next();
  });
  const send = (res, data) => res.json({ success: true, data });

  router.get('/summary', asyncHandler(async (req, res) => {
    const { rows: [summary] } = await db.query(`SELECT
      count(*)::int AS users,
      count(*) FILTER (WHERE is_active)::int AS "activeUsers",
      count(*) FILTER (WHERE NOT is_active)::int AS "disabledUsers",
      (SELECT count(*)::int FROM fitlife.workouts) AS workouts,
      (SELECT count(*)::int FROM fitlife.nutrition_plans) AS "nutritionPlans",
      (SELECT count(*)::int FROM fitlife.contact_messages) AS "contactMessages"
      FROM fitlife.users`);
    send(res, summary);
  }));

  router.get('/users', asyncHandler(async (req, res) => {
    const { rows: [page] } = await db.query(`SELECT
      (SELECT count(*)::int FROM fitlife.users) AS total,
      COALESCE(json_agg(entries ORDER BY entries."createdAt" DESC, entries.id DESC), '[]'::json) AS users
      FROM (SELECT ${userFields} FROM fitlife.users ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2) entries`,
    pageParameters(req.query));
    send(res, page);
  }));

  router.get('/audit', asyncHandler(async (req, res) => {
    const { rows: [page] } = await db.query(`SELECT
      (SELECT count(*)::int FROM fitlife.admin_audit) AS total,
      COALESCE(json_agg(entries ORDER BY entries."createdAt" DESC, entries.id::bigint DESC), '[]'::json) AS events
      FROM (SELECT audit.id::text AS id, audit.actor_id AS "actorId", audit.target_id AS "targetId",
        actor.email AS "actorEmail", target.email AS "targetEmail", audit.before_active AS "beforeActive",
        audit.after_active AS "afterActive", audit.created_at AS "createdAt"
        FROM fitlife.admin_audit audit
        LEFT JOIN fitlife.users actor ON actor.id = audit.actor_id
        LEFT JOIN fitlife.users target ON target.id = audit.target_id
        ORDER BY audit.created_at DESC, audit.id DESC LIMIT $1 OFFSET $2) entries`, pageParameters(req.query));
    send(res, page);
  }));

  router.patch('/users/:id/status', asyncHandler(async (req, res) => {
    if (!uuid.test(req.params.id) || !isObject(req.body) || Object.keys(req.body).length !== 1 || typeof req.body.isActive !== 'boolean') {
      throw new AppError('A valid account ID and boolean isActive are required', 400);
    }
    const isActive = req.body.isActive;
    const targetId = req.params.id.toLowerCase();
    const actorId = req.user.id;
    if (actorId === targetId) throw new AppError('Administrator accounts cannot be modified here', 403);
    const user = await db.transaction(async client => {
      // Recheck the actor and target under lock; stable lock order also prevents
      // two admins attempting to change each other's status from deadlocking.
      const { rows } = await client.query(`SELECT ${userFields} FROM fitlife.users
        WHERE id = ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE`, [[actorId, targetId]]);
      const actor = rows.find(row => row.id === actorId);
      if (!actor?.isActive || !actor.isAdmin) throw adminRequired();
      const target = rows.find(row => row.id === targetId);
      if (!target) throw new AppError('User not found', 404);
      if (target.isAdmin) throw new AppError('Administrator accounts cannot be modified here', 403);
      if (target.isActive === isActive) return target;
      const { rows: [updated] } = await client.query(`UPDATE fitlife.users SET is_active = $2, updated_at = now()
        WHERE id = $1 RETURNING ${userFields}`, [targetId, isActive]);
      await client.query(`INSERT INTO fitlife.admin_audit (actor_id, target_id, before_active, after_active)
        VALUES ($1, $2, $3, $4)`, [actorId, targetId, target.isActive, isActive]);
      return updated;
    });
    send(res, { user });
  }));
  return router;
}
