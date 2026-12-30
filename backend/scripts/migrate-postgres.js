import { migrate } from '../config/postgres.js';

if (!process.env.DATABASE_URL?.trim()) {
  console.error('DATABASE_URL is not set in this shell. Set it to the intended PostgreSQL database before running migrations. This command does not load .env.');
  process.exit(1);
}

try {
  const applied = await migrate(process.env.DATABASE_URL);
  console.log(`FitLife PostgreSQL migrations present: ${applied.join(', ')}`);
} catch (error) {
  const code = typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? ` (${error.code})` : '';
  console.error(`FitLife PostgreSQL migration failed${code}; check database configuration and migration ownership.`);
  process.exitCode = 1;
}
