import AppError from '../utils/appError.js';

const one = async (db, sql, params) => (await db.query(sql, params)).rows[0];
const timestamps = a => `${a}.created_at AS "createdAt", ${a}.updated_at AS "updatedAt"`;
const newest = '"createdAt" DESC, "_id"';
const creator = `jsonb_build_object('_id', p.user_id, 'firstName', u.first_name, 'lastName', u.last_name)`;
const jsonRow = fields => `(SELECT row_to_json(item) FROM (SELECT ${fields}) item)`;
const matchesText = (param, ...fields) => `(${param}::text IS NULL OR ${fields.map(field =>
  `strpos(lower(${field}), lower(${param})) > 0`).join(' OR ')})`;

async function paginate(db, { query, values, order = newest }, { page, limit }) {
  const { total, data } = await one(db, `WITH items AS (${query}), page_items AS (
    SELECT * FROM items ORDER BY ${order} LIMIT $${values.length + 1} OFFSET $${values.length + 2}
  ) SELECT (SELECT count(*)::int FROM items) AS total,
    (SELECT COALESCE(jsonb_agg(page_items ORDER BY ${order}), '[]') FROM page_items) AS data`,
  [...values, limit, (page - 1) * limit]);
  return { data, count: data.length, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

const foodSummary = 'f.id AS "_id", f.name, f.category, f.nutrients';
const foodFields = `${foodSummary}, f.details->>'description' AS description, f.serving_size AS "servingSize",
  f.details->>'imageUrl' AS "imageUrl", f.user_id AS "createdBy", (f.user_id IS NOT NULL) AS "isCustom", ${timestamps('f')}`;
const mealFields = summary => `m.id AS "_id", m.user_id AS "createdBy", m.name, m.type, m.total_nutrients AS "totalNutrients",
  m.details->>'notes' AS notes, m.details->'preparationTime' AS "preparationTime", m.details->'cookingTime' AS "cookingTime",
  COALESCE(m.details->>'difficulty', 'easy') AS difficulty, COALESCE(m.details->'tags', '[]') AS tags, ${timestamps('m')},
  COALESCE((SELECT jsonb_agg(jsonb_build_object('food', CASE WHEN f.id IS NOT NULL THEN ${jsonRow(summary ? foodSummary : foodFields)} END,
    'quantity', mf.quantity, 'unit', mf.unit) ORDER BY mf.position)
    FROM fitlife.meal_foods mf LEFT JOIN fitlife.food_items f ON f.id = mf.food_id AND (f.user_id IS NULL OR f.user_id = m.user_id)
    WHERE mf.meal_id = m.id), '[]') AS foods`;

const planFields = (withCreator, meals, visibility = 'true') => `p.id AS "_id", p.id, p.title, p.description, p.goal,
  p.target_calories AS "targetCalories", p.macro_split AS "macroSplit", p.restrictions,
  p.is_public AS "isPublic", p.is_template AS "isTemplate", p.days_count AS "daysCount",
  COALESCE(p.details->'rating', '{"average":0,"count":0}') AS rating, ${timestamps('p')},
  ${withCreator ? creator : 'p.user_id'} AS "createdBy"${meals ? `,
  CASE WHEN ${visibility} THEN p.details->'mealDays' END AS "mealDays",
  CASE WHEN ${visibility} THEN COALESCE((SELECT jsonb_agg(to_jsonb(days) ORDER BY days.day) FROM (
    SELECT pm.day, jsonb_agg(${meals === 'populated' ? jsonRow(mealFields(false)) : 'm.id'} ORDER BY pm.position) AS meals
    FROM fitlife.nutrition_plan_meals pm JOIN fitlife.meals m ON m.id = pm.meal_id AND m.user_id = p.user_id
    WHERE pm.plan_id = p.id AND pm.user_id = p.user_id GROUP BY pm.day
  ) days), '[]') END AS meals` : ''}`;

function planView(row) {
  if (!row) return row;
  const { meals: groups, mealDays, ...plan } = row;
  if (!groups) return { ...plan, totalMeals: 0, totalDailyCalories: 0 };
  // Store day order (including empty days) separately; actual meal references live in the joins.
  const byDay = new Map(groups.map(group => [group.day, group.meals]));
  const meals = (mealDays ?? [...byDay.keys()]).map(day => ({ day, meals: byDay.get(day) ?? [] }));
  const entries = meals.flatMap(day => day.meals);
  return { ...plan, meals, totalMeals: entries.length, totalDailyCalories: entries.reduce((sum, meal) =>
    sum + (meal?.totalNutrients?.calories ?? 0), 0) / Math.max(meals.length, 1) };
}

async function insertPlan(client, userId, input) {
  const { title, description, goal, targetCalories, macroSplit, restrictions, isPublic, daysCount, meals } = input;
  const { id } = await one(client, `INSERT INTO fitlife.nutrition_plans
    (user_id, title, description, goal, target_calories, macro_split, restrictions, is_public, days_count, details)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
  [userId, title, description, goal, targetCalories, macroSplit, restrictions, isPublic, daysCount, { mealDays: meals.map(group => group.day) }]);
  const entries = meals.flatMap(({ day, meals }) => meals.map((mealId, position) => ({ day, position, meal_id: mealId })));
  if (entries.length) {
    const { rowCount } = await client.query(`INSERT INTO fitlife.nutrition_plan_meals (plan_id, meal_id, user_id, day, position)
      SELECT $1, m.id, m.user_id, ref.day, ref.position
      FROM jsonb_to_recordset($3::jsonb) AS ref(meal_id uuid, day integer, position integer)
      JOIN fitlife.meals m ON m.id = ref.meal_id AND m.user_id = $2`, [id, userId, JSON.stringify(entries)]);
    if (rowCount !== entries.length) throw new AppError('One or more meals are unavailable', 400);
  }
  return planView(await one(client, `SELECT ${planFields(false, 'ids')} FROM fitlife.nutrition_plans p WHERE p.id = $1 AND p.user_id = $2`, [id, userId]));
}

const intakeFields = 'total_nutrients AS "totalNutrients", target_nutrients AS "targetNutrients", consumed_foods AS "consumedFoods"';

export function nutritionStore(db) {
  return {
    async listPlans({ goal, search, ...page }) {
      const result = await paginate(db, { query: `SELECT ${planFields(true)} FROM fitlife.nutrition_plans p
        JOIN fitlife.users u ON u.id = p.user_id WHERE p.is_public AND ($1::text IS NULL OR p.goal = $1)
        AND ${matchesText('$2', 'p.title', 'p.description')}`, values: [goal, search] }, page);
      return { ...result, data: result.data.map(planView) };
    },
    async getPlan(id, userId) {
      return planView(await one(db, `SELECT ${planFields(true, 'populated', 'p.user_id = $2')}
        FROM fitlife.nutrition_plans p JOIN fitlife.users u ON u.id = p.user_id
        WHERE p.id = $1 AND (p.is_public OR p.user_id = $2)`, [id, userId]));
    },
    createPlan: (userId, input) => db.transaction(client => insertPlan(client, userId, input)),
    deletePlan: (id, userId) => one(db, 'DELETE FROM fitlife.nutrition_plans WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]),
    async myPlans(userId, aiOnly) {
      const { rows } = await db.query(`SELECT ${planFields(false, 'ids')} FROM fitlife.nutrition_plans p
        WHERE p.user_id = $1 AND (NOT $2::boolean OR lower(left(p.title, 2)) = 'ai') ORDER BY ${newest}`, [userId, aiOnly]);
      return rows.map(planView);
    },
    async latestPlan(userId) {
      return planView(await one(db, `SELECT ${planFields(false, 'populated')} FROM fitlife.nutrition_plans p
        WHERE p.user_id = $1 ORDER BY ${newest} LIMIT 1`, [userId]));
    },
    async planHistory(userId, page) {
      const result = await paginate(db, { query: `SELECT ${planFields(false, 'ids')} FROM fitlife.nutrition_plans p
        WHERE p.user_id = $1`, values: [userId] }, page);
      return { ...result, data: result.data.map(planView) };
    },
    listFoods(userId, { category, search, ...page }) {
      return paginate(db, { query: `SELECT ${foodFields} FROM fitlife.food_items f WHERE
        ${userId ? 'f.user_id = $3' : 'f.user_id IS NULL'} AND ($1::text IS NULL OR f.category = $1)
        AND ${matchesText('$2', 'f.name', "f.details->>'description'")}`,
      values: userId ? [category, search, userId] : [category, search], order: userId ? newest : 'name, "_id"' }, page);
    },
    createFood(userId, { name, category, nutrients, servingSize, details }) {
      return one(db, `INSERT INTO fitlife.food_items AS f (user_id, name, category, nutrients, serving_size, details)
        VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${foodFields}`, [userId, name, category, nutrients, servingSize, details]);
    },
    myMeals(userId, { type, search, ...page }) {
      return paginate(db, { query: `SELECT ${mealFields(true)} FROM fitlife.meals m
        WHERE m.user_id = $1 AND ($2::text IS NULL OR m.type = $2) AND ${matchesText('$3', 'm.name', "m.details->>'notes'")}`,
      values: [userId, type, search] }, page);
    },
    getIntake: (userId, date) => one(db, `SELECT ${intakeFields} FROM fitlife.daily_intakes WHERE user_id = $1 AND intake_date = $2`, [userId, date]),
    addFood(userId, date, entry) {
      // Conflict updates use the current locked row, not an application-side read/modify/write.
      return one(db, `INSERT INTO fitlife.daily_intakes AS d (user_id, intake_date, consumed_foods, total_nutrients)
        VALUES ($1, $2, jsonb_build_array($3::jsonb), $4::jsonb)
        ON CONFLICT (user_id, intake_date) DO UPDATE SET consumed_foods = d.consumed_foods || EXCLUDED.consumed_foods,
          total_nutrients = d.total_nutrients || (SELECT jsonb_object_agg(key,
            COALESCE((d.total_nutrients->>key)::numeric, 0) + value::numeric) FROM jsonb_each_text($4::jsonb)),
          updated_at = now() RETURNING ${intakeFields}`, [userId, date, entry, entry.nutrients]);
    },
    updateTargets(userId, date, patch, defaults) {
      return one(db, `INSERT INTO fitlife.daily_intakes AS d (user_id, intake_date, target_nutrients)
        VALUES ($1, $2, $4::jsonb || $3::jsonb)
        ON CONFLICT (user_id, intake_date) DO UPDATE SET target_nutrients = d.target_nutrients || $3::jsonb,
          updated_at = now() RETURNING ${intakeFields}`, [userId, date, patch, defaults]);
    },
  };
}
