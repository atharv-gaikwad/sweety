import pg from 'pg';
import { readFile } from 'node:fs/promises';
export const createPool = (connectionString) => new pg.Pool({ connectionString });
export async function initializeSchema(pool) {
  await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
}
export async function transaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
