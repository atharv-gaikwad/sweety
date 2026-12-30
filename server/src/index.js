import { getConfig } from './config.js';
import { createPool } from './db.js';
import { createApp } from './app.js';
const config = getConfig();
const pool = createPool(config.databaseUrl);
try {
  await pool.query('SELECT 1 FROM users LIMIT 1');
  await pool.query('SELECT 1 FROM readings LIMIT 1');
  await pool.query('SELECT 1 FROM revoked_tokens LIMIT 1');
} catch (error) {
  console.error('Database unavailable or not initialized. Run npm run db:init.');
  await pool.end();
  process.exit(1);
}
const host = process.env.HOST || '127.0.0.1';
const server = createApp({ pool, ...config }).listen(config.port, host, () =>
  console.log(`Sweety API: http://${host}:${config.port}`)
);
function shutdown() {
  server.close(async () => {
    await pool.end();
  });
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
