import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';

const url = new URL(process.env.FITLIFE_TEST_DATABASE_URL);
assert.equal(url.pathname, '/fitlife_test');
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));

test('migrations install a private relational schema in disposable PostgreSQL', async () => {
  const postgres = await import('../config/postgres.js');
  const pool = new pg.Pool({ connectionString: url.href });
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  let migrated = false;
  try {
    const applied = await postgres.migrate(url.href);
    migrated = true;
    assert.ok(applied.includes('202612060001_fitlife.sql'));
    assert.ok(applied.includes('202612060002_testimonial_moderation.sql'));
    assert.ok(applied.includes('202612060003_admin_audit.sql'));
    assert.ok(applied.includes('202612060004_form_coach.sql'));
    assert.ok(applied.includes('202612170001_workout_journals.sql'));
    assert.deepEqual(await postgres.migrate(url.href), applied);
    const result = await pool.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'fitlife' AND rowsecurity ORDER BY tablename`);
    assert.deepEqual(result.rows.map(row => row.tablename), [
      'admin_audit', 'chats', 'contact_messages', 'daily_intakes', 'exercises', 'food_items', 'form_coach_sessions', 'meal_foods', 'meals',
      'nutrition_plan_meals', 'nutrition_plans', 'schema_migrations', 'testimonials', 'users',
      'wellbeing_days', 'wellbeing_profiles', 'workout_exercises', 'workout_journals', 'workouts',
    ]);
    const email = `${ids[0]}@example.test`;
    await pool.query(`INSERT INTO fitlife.users (id, email, first_name, password_hash) VALUES ($1, $2, 'Fixture', 'fixture-hash')`, [ids[0], email]);
    await assert.rejects(pool.query(`INSERT INTO fitlife.users (email, first_name, password_hash) VALUES ($1, 'Fixture', 'fixture-hash')`, [email.toUpperCase()]), { code: '23505' });
    await assert.rejects(pool.query(`INSERT INTO fitlife.daily_intakes (user_id, intake_date) VALUES ($1, '2026-01-01')`, [ids[1]]), { code: '23503' });
    await pool.query(`INSERT INTO fitlife.daily_intakes (user_id, intake_date) VALUES ($1, '2026-01-01')`, [ids[0]]);
    await assert.rejects(pool.query(`INSERT INTO fitlife.daily_intakes (user_id, intake_date) VALUES ($1, '2026-01-01')`, [ids[0]]), { code: '23505' });
    const { rows: [grants] } = await pool.query(`SELECT count(*)::int AS exposed FROM information_schema.table_privileges WHERE table_schema = 'fitlife' AND grantee IN ('PUBLIC', 'anon', 'authenticated')`);
    assert.equal(grants.exposed, 0);
    const { rows: [schema] } = await pool.query(`SELECT EXISTS (SELECT 1 FROM pg_namespace n CROSS JOIN LATERAL aclexplode(n.nspacl) a WHERE n.nspname = 'fitlife' AND a.grantee = 0) AS exposed`);
    assert.equal(schema.exposed, false);
  } finally {
    try {
      if (migrated) await pool.query('DELETE FROM fitlife.users WHERE id = $1', [ids[0]]);
    } finally {
      await pool.end();
    }
  }
});