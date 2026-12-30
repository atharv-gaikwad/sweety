import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  HttpError,
  todayInZone,
  validateDate,
  validateReading,
  validateAccount,
  checkSlot,
  reportRanges,
  buildReports,
  positiveInt
} from './domain.js';
import { transaction } from './db.js';

const columns = "id, to_char(reading_date, 'YYYY-MM-DD') AS date, slot, value";
const order =
  "reading_date DESC, CASE slot WHEN 'morning' THEN 1 WHEN 'after_breakfast' THEN 2 WHEN 'after_lunch' THEN 3 ELSE 4 END, id";
const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve()
    .then(() => fn(req, res))
    .catch(next);
const notFound = () => new HttpError(404, 'Reading not found.');

export function createApp({
  pool,
  jwtSecret,
  timeZone = 'Asia/Kolkata',
  clock = () => new Date(),
  logger = console
}) {
  const app = express();
  const today = () => todayInZone(timeZone, clock());
  const tokenFor = (user) =>
    jwt.sign({ sub: String(user.id) }, jwtSecret, {
      algorithm: 'HS256',
      expiresIn: '8h',
      jwtid: randomUUID()
    });
  const auth = async (req, res, next) => {
    try {
      const header = req.get('authorization') || '';
      const match = /^Bearer (\S+)$/.exec(header);
      if (!match) throw new Error('Missing token');
      const claims = jwt.verify(match[1], jwtSecret, { algorithms: ['HS256'] });
      req.userId = positiveInt(claims.sub);
      if (!claims.jti || !claims.exp) throw new Error('Missing session details');
      req.sessionId = claims.jti;
      req.expiresAt = claims.exp;
    } catch {
      return next(new HttpError(401, 'Please log in to continue.'));
    }
    try {
      const revoked = await pool.query('SELECT 1 FROM revoked_tokens WHERE token_id=$1', [
        req.sessionId
      ]);
      if (revoked.rowCount) return next(new HttpError(401, 'Please log in to continue.'));
      next();
    } catch (error) {
      next(error);
    }
  };
  // Lock the owning user row before any write, so validation and writes are atomic per user.
  const write = (userId, fn) =>
    transaction(pool, async (client) => {
      const user = await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
      if (!user.rowCount) throw new HttpError(401, 'Please log in to continue.');
      return fn(client);
    });
  const sameDay = async (client, userId, date) =>
    (
      await client.query(`SELECT ${columns} FROM readings WHERE user_id=$1 AND reading_date=$2`, [
        userId,
        date
      ])
    ).rows;
  app.disable('x-powered-by');
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '32kb' }));
  app.get('/api/meta', (req, res) => res.json({ today: today(), timeZone }));
  app.get(
    '/api/health',
    asyncRoute(async (req, res) => {
      await pool.query('SELECT 1');
      res.json({ status: 'ok' });
    })
  );

  app.post(
    '/api/auth/register',
    asyncRoute(async (req, res) => {
      const { name, email, password } = validateAccount(req.body, true);
      const passwordHash = await bcrypt.hash(password, 12);
      try {
        const {
          rows: [user]
        } = await pool.query(
          'INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3) RETURNING id,name,email',
          [name, email, passwordHash]
        );
        res.status(201).json({ user, token: tokenFor(user) });
      } catch (error) {
        if (error.code === '23505')
          throw new HttpError(409, 'An account with this email already exists.');
        throw error;
      }
    })
  );
  app.post(
    '/api/auth/login',
    asyncRoute(async (req, res) => {
      const { email, password } = validateAccount(req.body, false);
      const {
        rows: [record]
      } = await pool.query('SELECT id,name,email,password_hash FROM users WHERE email=$1', [email]);
      // A valid dummy hash limits timing differences for unknown emails.
      const hash =
        record?.password_hash ?? '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxW2RVpIlDH2wdGMGV3JfJhL5NW';
      const matched = await bcrypt.compare(password, hash);
      if (!record || !matched) throw new HttpError(401, 'Invalid email or password.');
      const { id, name, email: normalized } = record;
      const user = { id, name, email: normalized };
      res.json({ user, token: tokenFor(user) });
    })
  );
  app.post(
    '/api/auth/logout',
    auth,
    asyncRoute(async (req, res) => {
      await pool.query('DELETE FROM revoked_tokens WHERE expires_at <= now()');
      await pool.query(
        'INSERT INTO revoked_tokens(token_id, expires_at) VALUES ($1, to_timestamp($2)) ON CONFLICT DO NOTHING',
        [req.sessionId, req.expiresAt]
      );
      res.sendStatus(204);
    })
  );
  app.get(
    '/api/auth/me',
    auth,
    asyncRoute(async (req, res) => {
      const {
        rows: [user]
      } = await pool.query('SELECT id,name,email FROM users WHERE id=$1', [req.userId]);
      if (!user) throw new HttpError(401, 'Please log in to continue.');
      res.json({ user });
    })
  );
  app.get(
    '/api/readings',
    auth,
    asyncRoute(async (req, res) => {
      const page = positiveInt(req.query.page, 1, 1000000);
      const limit = positiveInt(req.query.limit, 20, 100);
      const params = [req.userId];
      let where = 'user_id=$1';
      if (req.query.date !== undefined) {
        params.push(validateDate(req.query.date, today()));
        where += ' AND reading_date=$2';
      }
      const {
        rows: [{ total }]
      } = await pool.query(`SELECT count(*)::int AS total FROM readings WHERE ${where}`, params);
      const { rows } = await pool.query(
        `SELECT ${columns} FROM readings WHERE ${where} ORDER BY ${order} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, (page - 1) * limit]
      );
      res.json({ readings: rows, page, limit, total, totalPages: Math.ceil(total / limit) });
    })
  );
  app.post(
    '/api/readings',
    auth,
    asyncRoute(async (req, res) => {
      const reading = validateReading(req.body, today());
      const result = await write(req.userId, async (client) => {
        checkSlot(await sameDay(client, req.userId, reading.date), reading.date, reading.slot);
        const {
          rows: [row]
        } = await client.query(
          `INSERT INTO readings (user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4) RETURNING ${columns}`,
          [req.userId, reading.date, reading.slot, reading.value]
        );
        return row;
      });
      res.status(201).json(result);
    })
  );
  app.put(
    '/api/readings/:id',
    auth,
    asyncRoute(async (req, res) => {
      const id = positiveInt(req.params.id);
      const reading = validateReading(req.body, today());
      const result = await write(req.userId, async (client) => {
        const owned = await client.query('SELECT id FROM readings WHERE id=$1 AND user_id=$2', [
          id,
          req.userId
        ]);
        if (!owned.rowCount) throw notFound();
        checkSlot(await sameDay(client, req.userId, reading.date), reading.date, reading.slot, id);
        const {
          rows: [row]
        } = await client.query(
          `UPDATE readings SET reading_date=$1,slot=$2,value=$3,updated_at=now() WHERE id=$4 AND user_id=$5 RETURNING ${columns}`,
          [reading.date, reading.slot, reading.value, id, req.userId]
        );
        return row;
      });
      res.json(result);
    })
  );
  app.delete(
    '/api/readings/:id',
    auth,
    asyncRoute(async (req, res) => {
      const id = positiveInt(req.params.id);
      await write(req.userId, async (client) => {
        const result = await client.query('DELETE FROM readings WHERE id=$1 AND user_id=$2', [
          id,
          req.userId
        ]);
        if (!result.rowCount) throw notFound();
      });
      res.status(204).end();
    })
  );
  app.get(
    '/api/reports',
    auth,
    asyncRoute(async (req, res) => {
      const date = validateDate(req.query.date ?? today(), today());
      const ranges = reportRanges(date);
      const { rows } = await pool.query(
        `SELECT ${columns} FROM readings WHERE user_id=$1 AND reading_date BETWEEN $2 AND $3 ORDER BY ${order}`,
        [req.userId, ranges.monthly.start ?? ranges.monthToDate.start, date]
      );
      res.json({ date, ...buildReports(rows, date) });
    })
  );
  app.use('/api', (req, res, next) => next(new HttpError(404, 'API route not found.')));
  const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  if (existsSync(dist + 'index.html')) {
    app.use(express.static(dist));
    app.get('*', (req, res) => res.sendFile(dist + 'index.html'));
  }
  app.use((req, res, next) => next(new HttpError(404, 'Not found.')));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    if (error.type === 'entity.parse.failed')
      return res.status(400).json({ error: 'Invalid JSON request.' });
    if (error.type === 'entity.too.large')
      return res.status(413).json({ error: 'Request is too large.' });
    if (error.code === '23505')
      return res.status(409).json({ error: 'You already have a reading for this date and slot.' });
    logger.error('Unexpected API error:', error.code || error.name);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });
  return app;
}
