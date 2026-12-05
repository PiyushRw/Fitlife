import { createPool } from '../config/postgres.js';

export { migrate } from '../config/postgres.js';

export class DatabaseUnavailable extends Error {
  constructor() {
    super('Database service is currently unavailable. Please try again later.');
  }
}

export function createDatabase(connectionString) {
  let pool;
  return {
    async query(text, values) {
      try {
        pool ??= createPool(connectionString);
        return await pool.query({ text, values, query_timeout: 5000 });
      } catch {
        throw new DatabaseUnavailable();
      }
    },
    async close() {
      const current = pool;
      pool = undefined;
      await current?.end();
    },
  };
}

export const database = createDatabase();
export const closeDatabase = () => database.close();