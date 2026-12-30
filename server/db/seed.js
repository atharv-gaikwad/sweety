import bcrypt from 'bcrypt';
import '../src/config.js';
import { createPool, transaction } from '../src/db.js';
import { todayInZone, reportRanges } from '../src/domain.js';
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const pool = createPool(process.env.DATABASE_URL);
const email = 'demo@sweety.example';
const password = 'SweetyDemo2026!';
const date = todayInZone(process.env.APP_TIME_ZONE || 'Asia/Kolkata');
const ranges = reportRanges(date);
const samples = [
  [date, 'morning', 96],
  [date, 'after_breakfast', 122],
  [date, 'after_lunch', 145],
  [date, 'after_dinner', 118],
  [ranges.monthToDate.start, 'morning', 102],
  [ranges.monthToDate.start, 'after_lunch', 137],
  [ranges.monthly.start, 'morning', 98],
  [ranges.monthly.end, 'after_dinner', 127]
];
try {
  const hash = await bcrypt.hash(password, 12);
  await transaction(pool, async (client) => {
    const {
      rows: [user]
    } = await client.query(
      'INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3) ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name,password_hash=EXCLUDED.password_hash RETURNING id',
      ['Demo Patient', email, hash]
    );
    for (const [day, slot, value] of samples)
      if (day)
        await client.query(
          'INSERT INTO readings(user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4) ON CONFLICT(user_id,reading_date,slot) DO NOTHING',
          [user.id, day, slot, value]
        );
  });
  console.log(`Demo user: ${email} / ${password} (local development only)`);
} finally {
  await pool.end();
}
