import { migrate } from '../config/postgres.js';

try {
  const applied = await migrate(process.env.DATABASE_URL);
  console.log(`FitLife PostgreSQL migrations present: ${applied.join(', ')}`);
} catch (error) {
  const code = typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? ` (${error.code})` : '';
  console.error(`FitLife PostgreSQL migration failed${code}; check database configuration and migration ownership.`);
  process.exitCode = 1;
}
