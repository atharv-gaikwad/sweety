import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import bcrypt from 'bcrypt';
import '../src/config.js';
import { createApp } from '../src/app.js';
import { initializeSchema } from '../src/db.js';

// Real PostgreSQL, isolated schema, never truncate or reset the application database.
const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith('_test') || url === process.env.DATABASE_URL)
  throw new Error(
    'Set TEST_DATABASE_URL to a separate PostgreSQL database whose name ends in _test. See README.'
  );

test('HTTP API + PostgreSQL: auth, constraints, CRUD, isolation, reports and concurrent writes', async (t) => {
  const schema = `test_${randomBytes(8).toString('hex')}`;
  const admin = new pg.Pool({ connectionString: url });
  let pool, server;
  t.after(async () => {
    try {
      if (server)
        await new Promise((resolve, reject) =>
          server.close((err) => (err ? reject(err) : resolve()))
        );
      if (pool) await pool.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    } finally {
      await admin.end();
    }
  });
  await admin.query(`CREATE SCHEMA ${schema}`);
  pool = new pg.Pool({ connectionString: url, options: `-c search_path=${schema}` });
  await initializeSchema(pool);
  server = createApp({
    pool,
    jwtSecret: randomBytes(48).toString('hex'),
    timeZone: 'UTC',
    clock: () => new Date('2026-10-15T12:00:00Z')
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function call(path, method = 'GET', body, token) {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    return { status: res.status, data: res.status === 204 ? null : await res.json() };
  }
  const account = { name: 'Alice', email: 'alice@example.test', password: 'StrongPassword123' };
  let a, b, first;
  const create = (date, slot, value, token = a) =>
    call('/readings', 'POST', { date, slot, value }, token);
  const date = '2026-10-15';
  await t.test(
    'registration hashes passwords, login works, authentication is mandatory',
    async () => {
      const signup = await call('/auth/register', 'POST', account);
      assert.equal(signup.status, 201);
      a = signup.data.token;
      assert.equal(signup.data.user.email, account.email);
      assert.equal('password_hash' in signup.data.user, false);
      const {
        rows: [stored]
      } = await pool.query('SELECT password_hash FROM users WHERE email=$1', [account.email]);
      assert.notEqual(stored.password_hash, account.password);
      assert.equal(await bcrypt.compare(account.password, stored.password_hash), true);
      assert.equal((await call('/auth/register', 'POST', account)).status, 409);
      assert.equal(
        (await call('/auth/login', 'POST', { email: account.email, password: 'wrong' })).status,
        401
      );
      assert.equal(
        (await call('/auth/login', 'POST', { email: account.email, password: account.password }))
          .status,
        200
      );
      assert.equal((await call('/auth/me', 'GET', undefined, a)).data.user.name, 'Alice');
      assert.equal((await call('/readings')).status, 401);
      assert.equal((await call('/reports', 'GET', undefined, 'invalid')).status, 401);
      const second = await call('/auth/register', 'POST', {
        ...account,
        name: 'Bob',
        email: 'bob@example.test'
      });
      assert.equal(second.status, 201);
      b = second.data.token;
    }
  );
  await t.test('validation, duplicate slots, max four and edit own slot', async () => {
    assert.match((await create(date, 'morning', '')).data.error, /Please enter/);
    for (const value of [39, 601, 100.5])
      assert.equal((await create(date, 'morning', value)).status, 400);
    assert.match((await create('2026-10-16', 'morning', 100)).data.error, /future/);
    assert.equal((await create(date, 'invalid', 100)).status, 400);
    const added = await create(date, 'morning', 100);
    assert.equal(added.status, 201);
    first = added.data.id;
    assert.match((await create(date, 'morning', 110)).data.error, /already have/);
    for (const [slot, value] of [
      ['after_breakfast', 120],
      ['after_lunch', 140],
      ['after_dinner', 110]
    ])
      assert.equal((await create(date, slot, value)).status, 201);
    assert.match((await create(date, 'morning', 110)).data.error, /only 4/);
    const edited = await call(
      `/readings/${first}`,
      'PUT',
      { date, slot: 'morning', value: 105 },
      a
    );
    assert.equal(edited.status, 200);
    assert.equal(edited.data.value, 105);
    assert.equal(
      (await call(`/readings/${first}`, 'PUT', { date, slot: 'after_lunch', value: 105 }, a))
        .status,
      409
    );
    // Also prove the SQL constraint protects against writes outside the API.
    const {
      rows: [owner]
    } = await pool.query('SELECT id FROM users WHERE email=$1', [account.email]);
    await assert.rejects(
      pool.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES($1,$2,$3,$4)', [
        owner.id,
        date,
        'morning',
        100
      ]),
      { code: '23505' }
    );
    await assert.rejects(
      pool.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES($1,$2,$3,$4)', [
        owner.id,
        date,
        'extra',
        100
      ]),
      { code: '23514' }
    );
  });
  await t.test('isolation, report periods, pagination and deletion', async () => {
    assert.equal((await call('/readings', 'GET', undefined, b)).data.total, 0);
    assert.equal(
      (await call(`/readings/${first}`, 'PUT', { date, slot: 'morning', value: 110 }, b)).status,
      404
    );
    assert.equal((await call(`/readings/${first}`, 'DELETE', undefined, b)).status, 404);
    assert.equal((await create(date, 'morning', 500, b)).status, 201);
    assert.equal((await create('2026-10-01', 'morning', 100)).status, 201);
    assert.equal((await create('2026-09-01', 'morning', 90)).status, 201);
    assert.equal((await create('2026-09-30', 'after_dinner', 110)).status, 201);
    assert.equal((await create('2026-08-31', 'morning', 600)).status, 201);
    const result = await call(`/reports?date=${date}`, 'GET', undefined, a);
    assert.equal(result.status, 200);
    assert.deepEqual(
      [
        result.data.daily.highest,
        result.data.daily.lowest,
        result.data.daily.average,
        result.data.daily.count
      ],
      [140, 105, 118.8, 4]
    );
    assert.equal(result.data.monthToDate.average, 115);
    assert.equal(result.data.monthToDate.count, 5);
    assert.equal(result.data.monthly.average, 100);
    assert.equal(result.data.monthly.count, 2);
    assert.equal(
      (await call(`/reports?date=${date}`, 'GET', undefined, b)).data.daily.average,
      500
    );
    const list = await call('/readings?page=2&limit=2', 'GET', undefined, a);
    assert.equal(list.data.total, 8);
    assert.equal(list.data.readings.length, 2);
    assert.equal(list.data.totalPages, 4);
    assert.equal((await call(`/readings/${first}`, 'DELETE', undefined, a)).status, 204);
    assert.equal((await call(`/readings/${first}`, 'DELETE', undefined, a)).status, 404);
    assert.equal((await call(`/reports?date=${date}`, 'GET', undefined, a)).data.daily.count, 3);
    const empty = (await call('/reports?date=2025-01-01', 'GET', undefined, a)).data.daily;
    assert.equal(empty.count, 0);
    assert.equal(empty.average, null);
    assert.deepEqual(empty.readings, []);
  });
  await t.test('concurrent duplicate writes result in one success and one conflict', async () => {
    const results = await Promise.all([
      create('2026-10-14', 'morning', 100),
      create('2026-10-14', 'morning', 120)
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  });
  await t.test(
    'only four concurrent inserts succeed and invalid edits leave the original intact',
    async () => {
      const day = '2024-02-29';
      const slots = ['morning', 'after_breakfast', 'after_lunch', 'after_dinner'];
      const requests = [...slots, ...slots].map((slot) => create(day, slot, 40));
      const results = await Promise.all(requests);
      assert.equal(results.filter((r) => r.status === 201).length, 4);
      assert.equal(results.filter((r) => r.status === 409).length, 4);
      const added = await create('2024-03-01', 'after_lunch', 600);
      const edit = (date, value) =>
        call('/readings/' + added.data.id, 'PUT', { date, slot: 'after_lunch', value }, a);
      assert.equal((await edit(day, 100)).data.error, 'You can add only 4 readings per day.');
      assert.equal((await edit(date, null)).data.error, 'Please enter a glucose value.');
      assert.equal((await edit(date, 99.9)).data.error, 'Value must be between 40 and 600 mg/dl.');
      assert.equal((await edit('2026-10-16', 100)).data.error, 'Date cannot be in the future.');
      const report = (await call('/reports?date=2024-03-01', 'GET', undefined, a)).data;
      assert.equal(report.monthly.count, 4);
      assert.equal(report.daily.average, 600);
    }
  );
  await t.test('logout revokes only the current session', async () => {
    const session = await call('/auth/login', 'POST', account);
    const token = session.data.token;
    assert.equal((await call('/auth/logout', 'POST', undefined, token)).status, 204);
    assert.equal((await call('/reports', 'GET', undefined, token)).status, 401);
    assert.equal((await call('/auth/me', 'GET', undefined, a)).status, 200);
  });
  await t.test('moving a reading between dates succeeds and collision is rejected', async () => {
    const added = await create('2026-10-13', 'after_dinner', 115);
    assert.equal(added.status, 201);
    const path = `/readings/${added.data.id}`;
    assert.equal(
      (await call(path, 'PUT', { date: '2026-10-14', slot: 'morning', value: 115 }, a)).status,
      409
    );
    assert.equal(
      (await call(path, 'PUT', { date: '2026-10-14', slot: 'after_dinner', value: 115 }, a)).status,
      200
    );
    assert.equal((await call('/readings?date=2026-10-13', 'GET', undefined, a)).data.total, 0);
    assert.equal((await call('/readings?date=2026-10-14', 'GET', undefined, a)).data.total, 2);
  });
});
