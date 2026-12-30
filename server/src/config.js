import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
export function getConfig() {
  const { DATABASE_URL, JWT_SECRET, APP_TIME_ZONE = 'Asia/Kolkata', PORT = '4000' } = process.env;
  if (!DATABASE_URL) throw new Error('DATABASE_URL is required. Copy .env.example to .env.');
  if (!JWT_SECRET || JWT_SECRET.length < 32 || JWT_SECRET.startsWith('replace-with'))
    throw new Error('Set JWT_SECRET to a random secret of at least 32 characters.');
  if (!/^\d+$/.test(PORT) || Number(PORT) < 1 || Number(PORT) > 65535)
    throw new Error('PORT must be between 1 and 65535.');
  new Intl.DateTimeFormat('en', { timeZone: APP_TIME_ZONE });
  return {
    databaseUrl: DATABASE_URL,
    jwtSecret: JWT_SECRET,
    timeZone: APP_TIME_ZONE,
    port: Number(PORT)
  };
}
