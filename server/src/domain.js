export const SLOTS = Object.freeze({
  morning: 'Morning (fasting)',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner'
});
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const invalid = (message) => {
  throw new HttpError(400, message);
};
export function todayInZone(zone = 'Asia/Kolkata', now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function validateDate(value, today) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000'))
    invalid('Please enter a valid date.');
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value)
    invalid('Please enter a valid date.');
  if (value > today) invalid('Date cannot be in the future.');
  return value;
}
export function validateReading(body, today) {
  const { date, slot, value } = body ?? {};
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim()))
    invalid('Please enter a glucose value.');
  let number = value;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) number = Number(value);
  if (!Number.isInteger(number) || number < 40 || number > 600)
    invalid('Value must be between 40 and 600 mg/dl.');
  if (typeof slot !== 'string' || !Object.hasOwn(SLOTS, slot))
    invalid('Please select a valid time slot.');
  return { date: validateDate(date, today), slot, value: number };
}
export function validateAccount(body, registering) {
  const { name, email, password } = body ?? {};
  if (registering && (typeof name !== 'string' || !name.trim() || name.trim().length > 100))
    invalid('Please enter a name (1–100 characters).');
  if (
    typeof email !== 'string' ||
    email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  )
    invalid('Please enter a valid email address.');
  if (typeof password !== 'string' || !password.length) invalid('Please enter a password.');
  if (registering && (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72))
    invalid('Password must have at least 8 characters and at most 72 UTF-8 bytes.');
  if (!registering && Buffer.byteLength(password, 'utf8') > 72)
    throw new HttpError(401, 'Invalid email or password.');
  return {
    name: registering ? name.trim() : undefined,
    email: email.trim().toLowerCase(),
    password
  };
}
export function checkSlot(existing, date, slot, excludeId = null) {
  const other = existing.filter((r) => r.id !== excludeId && r.date === date);
  if (other.length >= 4) throw new HttpError(409, 'You can add only 4 readings per day.');
  if (other.some((r) => r.slot === slot))
    throw new HttpError(
      409,
      `You already have an ${SLOTS[slot]} reading for this date.`.replace('an Morning', 'a Morning')
    );
}
export function reportRanges(date) {
  const start = `${date.slice(0, 7)}-01`;
  const end = new Date(`${start}T00:00:00Z`);
  end.setUTCDate(0);
  const previousEnd = end.toISOString().slice(0, 10);
  const monthly = previousEnd.startsWith('0000')
    ? { start: null, end: null }
    : { start: `${previousEnd.slice(0, 7)}-01`, end: previousEnd };
  return { daily: { start: date, end: date }, monthToDate: { start, end: date }, monthly };
}
export function summarize(rows) {
  if (!rows.length) return { highest: null, lowest: null, average: null, count: 0 };
  const values = rows.map((r) => r.value);
  return {
    highest: Math.max(...values),
    lowest: Math.min(...values),
    average: Math.round((values.reduce((a, b) => a + b, 0) * 10) / values.length) / 10,
    count: values.length
  };
}
export function buildReports(rows, date) {
  const reports = {};
  for (const [key, range] of Object.entries(reportRanges(date))) {
    const matching = range.start
      ? rows.filter((r) => r.date >= range.start && r.date <= range.end)
      : [];
    reports[key] = { ...range, ...summarize(matching) };
    if (key === 'daily')
      reports[key].readings = matching.sort(
        (a, b) => Object.keys(SLOTS).indexOf(a.slot) - Object.keys(SLOTS).indexOf(b.slot)
      );
  }
  return reports;
}
export function positiveInt(value, fallback, max = 2147483647) {
  if (value === undefined && fallback !== undefined) return fallback;
  if (
    typeof value !== 'string' ||
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < 1 ||
    Number(value) > max
  )
    invalid('Invalid positive integer parameter.');
  return Number(value);
}
