import { createPool } from '../config/postgres.js';
import AppError from '../utils/appError.js';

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
    async transaction(work) {
      let client;
      let discard;
      try {
        pool ??= createPool(connectionString);
        client = await pool.connect();
        await client.query('BEGIN');
        await client.query("SET LOCAL statement_timeout = '5s'");
        const result = await work(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        if (client) {
          try { await client.query('ROLLBACK'); }
          catch (rollbackError) { discard = rollbackError; }
        }
        if (error instanceof AppError) throw error;
        throw new DatabaseUnavailable();
      } finally {
        client?.release(discard);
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