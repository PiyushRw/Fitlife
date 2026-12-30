import AppError from '../utils/appError.js';

const tables = 'fitlife.workouts w JOIN fitlife.users u ON u.id = w.user_id';
const creator = `jsonb_build_object('_id', u.id, 'firstName', u.first_name, 'lastName', u.last_name)`;
const rating = details => `jsonb_build_object('count', COALESCE((${details}->>'ratingCount')::integer, 0),
  'average', COALESCE(round((${details}->>'ratingSum')::numeric / NULLIF((${details}->>'ratingCount')::integer, 0), 1), 0))`;
const workoutCard = `w.id AS "_id", w.title, w.type, w.difficulty, w.duration, w.details->>'imageUrl' AS "imageUrl",
  ${rating('w.details')} AS rating, w.created_at AS "createdAt"`;
const exerciseFields = `e.id AS "_id", e.name, e.category, e.difficulty, e.muscle_groups AS "muscleGroups", e.equipment,
  e.details->>'description' AS description, COALESCE(e.details->'instructions', '[]') AS instructions,
  e.details->>'videoUrl' AS "videoUrl", e.details->>'imageUrl' AS "imageUrl", e.details->'estimatedDuration' AS "estimatedDuration",
  e.created_at AS "createdAt", e.updated_at AS "updatedAt"`;
const exerciseRow = `(SELECT row_to_json(fields) FROM (SELECT ${exerciseFields}) fields)`;

const workoutFields = populate => `${workoutCard}, w.id, w.description, w.tags, w.is_public AS "isPublic",
  w.is_template AS "isTemplate", w.completed_count AS "completedCount", w.details->'caloriesBurned' AS "caloriesBurned",
  w.updated_at AS "updatedAt", ${populate ? creator : 'w.user_id'} AS "createdBy",
  COALESCE((SELECT jsonb_agg(we.details || jsonb_build_object('exercise', ${populate ? exerciseRow : 'we.exercise_id'}) ORDER BY we.position)
    FROM fitlife.workout_exercises we JOIN fitlife.exercises e ON e.id = we.exercise_id WHERE we.workout_id = w.id), '[]') AS exercises`;

const workoutView = workout => ({ ...workout, totalExercises: workout.exercises.length,
  totalDuration: workout.exercises.length ? Math.round(workout.exercises.reduce((time, entry) =>
    time + ((entry.duration ?? 0) + entry.rest) * entry.sets, 0) / 60) : workout.duration });
const takeOne = async (db, text, values) => (await db.query(text, values)).rows[0];

// Keep the count and page on one snapshot, including for pages past the end.
async function paginate(db, { select, from, where, order, values }, { page, limit }) {
  const { total, data } = await takeOne(db, `WITH items AS (
    SELECT ${select} FROM ${from} WHERE ${where}
  ), page_items AS (
    SELECT * FROM items ORDER BY ${order} LIMIT $${values.length + 1} OFFSET $${values.length + 2}
  ) SELECT (SELECT count(*)::int FROM items) AS total,
    (SELECT COALESCE(jsonb_agg(page_items ORDER BY ${order}), '[]') FROM page_items) AS data`,
  [...values, limit, (page - 1) * limit]);
  return { data, count: data.length, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

async function insertExercise(db, { name, category, difficulty, muscleGroups, equipment, details }) {
  return takeOne(db, `INSERT INTO fitlife.exercises AS e (name, category, difficulty, muscle_groups, equipment, details)
    VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${exerciseFields}`,
  [name, category, difficulty, muscleGroups, equipment, details]);
}

async function replaceExercises(client, id, exercises) {
  await client.query('DELETE FROM fitlife.workout_exercises WHERE workout_id = $1', [id]);
  if (!exercises.length) return;
  // Insert matching references in order. Any missing catalog ID aborts the whole write.
  const { rowCount } = await client.query(`INSERT INTO fitlife.workout_exercises (workout_id, position, exercise_id, details)
    SELECT $1, (x.position - 1)::integer, e.id, x.item - 'exercise'
    FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS x(item, position)
    JOIN fitlife.exercises e ON e.id = (x.item->>'exercise')::uuid`, [id, JSON.stringify(exercises)]);
  if (rowCount !== exercises.length) throw new AppError('One or more exercises are unavailable', 400);
}

async function readWorkout(db, id, userId, populate) {
  const row = await takeOne(db, `SELECT ${workoutFields(populate)} FROM ${tables}
    WHERE w.id = $1 AND (w.is_public OR w.user_id = $2)`, [id, userId]);
  return row && workoutView(row);
}

async function insertWorkout(client, userId, input, exercises) {
  const { title, description, type, difficulty, duration, tags, isPublic, isTemplate, completedCount, details } = input;
  const { id } = await takeOne(client, `INSERT INTO fitlife.workouts
    (user_id, title, description, type, difficulty, duration, tags, is_public, is_template, completed_count, details)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
  [userId, title, description, type, difficulty, duration, tags, isPublic, isTemplate, completedCount, details]);
  await replaceExercises(client, id, exercises);
  return readWorkout(client, id, userId, false);
}

export function workouts(db) {
  return {
    list({ type, difficulty, search, ...page }) {
      return paginate(db, { select: `${workoutCard}, ${creator} AS "createdBy"`, from: tables,
        order: '"createdAt" DESC, "_id"', values: [type, difficulty, search],
        where: `w.is_public AND ($1::text IS NULL OR w.type = $1) AND ($2::text IS NULL OR w.difficulty = $2)
          AND ($3::text IS NULL OR strpos(lower(w.title), lower($3)) > 0
            OR EXISTS (SELECT FROM unnest(w.tags) tag WHERE strpos(lower(tag), lower($3)) > 0))` }, page);
    },
    async mine(userId) {
      const { rows } = await db.query(`SELECT ${workoutFields(false)} FROM ${tables}
        WHERE w.user_id = $1 ORDER BY w.created_at DESC, w.id`, [userId]);
      return rows.map(workoutView);
    },
    get: (id, userId) => readWorkout(db, id, userId, true),
    create: (userId, input) => db.transaction(client => insertWorkout(client, userId, input, input.exercises)),
    update(id, userId, input) {
      return db.transaction(async client => {
        const { title, description, type, difficulty, duration, tags, isPublic, isTemplate, completedCount, details, exercises } = input;
        const row = await takeOne(client, `UPDATE fitlife.workouts SET title = COALESCE($3, title),
          description = COALESCE($4, description), type = COALESCE($5, type), difficulty = COALESCE($6, difficulty),
          duration = COALESCE($7, duration), tags = COALESCE($8, tags), is_public = COALESCE($9, is_public),
          is_template = COALESCE($10, is_template), completed_count = COALESCE($11, completed_count),
          details = details || $12, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING id`,
        [id, userId, title, description, type, difficulty, duration, tags, isPublic, isTemplate, completedCount, details]);
        if (!row) return undefined;
        if (exercises) await replaceExercises(client, id, exercises);
        return readWorkout(client, id, userId, false);
      });
    },
    delete: (id, userId) => takeOne(db, 'DELETE FROM fitlife.workouts WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]),
    rate(id, userId, value) {
      return takeOne(db, `UPDATE fitlife.workouts SET details = details || jsonb_build_object(
        'ratingCount', COALESCE((details->>'ratingCount')::int, 0) + 1,
        'ratingSum', COALESCE((details->>'ratingSum')::numeric, 0) + $3::numeric), updated_at = now()
        WHERE id = $1 AND (is_public OR user_id = $2) RETURNING ${rating('details')} AS rating`, [id, userId, value]);
    },
    listExercises({ category, difficulty, equipment, muscleGroups, search, ...page }) {
      return paginate(db, { select: exerciseFields, from: 'fitlife.exercises e', order: 'name, "_id"',
        values: [category, difficulty, equipment, muscleGroups, search],
        where: `($1::text IS NULL OR e.category = $1) AND ($2::text IS NULL OR e.difficulty = $2)
          AND ($3::text[] IS NULL OR e.equipment && $3) AND ($4::text[] IS NULL OR e.muscle_groups && $4)
          AND ($5::text IS NULL OR strpos(lower(e.name), lower($5)) > 0 OR strpos(lower(e.details->>'description'), lower($5)) > 0)` }, page);
    },
    getExercise: id => takeOne(db, `SELECT ${exerciseFields} FROM fitlife.exercises e WHERE e.id = $1`, [id]),
    createExercise: input => insertExercise(db, input),
    createTemplate(userId, input, entries) {
      return db.transaction(async client => {
        const exercises = [];
        for (const { catalog, ...entry } of entries) {
          const row = await takeOne(client, `SELECT id AS "_id" FROM fitlife.exercises
            WHERE name = $1 ORDER BY created_at, id LIMIT 1`, [catalog.name]) ?? await insertExercise(client, catalog);
          exercises.push({ ...entry, exercise: row._id });
        }
        return insertWorkout(client, userId, input, exercises);
      });
    },
  };
}
