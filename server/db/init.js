import '../src/config.js';
import { createPool, initializeSchema } from '../src/db.js';
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const pool = createPool(process.env.DATABASE_URL);
try {
  await initializeSchema(pool);
  console.log('Database schema ready.');
} finally {
  await pool.end();
}
