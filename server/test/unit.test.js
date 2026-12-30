import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateDate,
  validateReading,
  validateAccount,
  checkSlot,
  reportRanges,
  buildReports,
  summarize,
  todayInZone,
  positiveInt
} from '../src/domain.js';
const today = '2026-10-15';
const reading = { date: today, slot: 'morning', value: 100 };

test('glucose validation accepts inclusive limits and whole numeric strings', () => {
  for (const value of [40, 600, ' 105 '])
    assert.equal(validateReading({ ...reading, value }, today).value, Number(value));
});
test('missing glucose values have a clear error', () => {
  for (const value of [undefined, null, '', '  '])
    assert.throws(
      () => validateReading({ ...reading, value }, today),
      /Please enter a glucose value/
    );
});
test('glucose rejects fractions, out-of-range numbers and non-numeric values', () => {
  for (const value of [39, 601, 100.5, '100.5', '1e2', true, {}, 'abc', NaN, Infinity])
    assert.throws(() => validateReading({ ...reading, value }, today), {
      message: 'Value must be between 40 and 600 mg/dl.'
    });
});
test('invalid dates, future dates and unknown time slots are rejected', () => {
  assert.throws(() => validateDate('2026-10-16', today), /future/);
  for (const value of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-1-1', '0000-01-01', null])
    assert.throws(() => validateDate(value, today), /valid date/);
  assert.equal(validateDate('2024-02-29', today), '2024-02-29');
  assert.throws(() => validateReading({ ...reading, slot: 'toString' }, today), /time slot/);
});
test('one reading per slot per day; edit excludes own ID', () => {
  const rows = [{ ...reading, id: 1 }];
  assert.throws(() => checkSlot(rows, today, 'morning'), /already have a Morning/);
  assert.doesNotThrow(() => checkSlot(rows, today, 'morning', 1));
  assert.doesNotThrow(() => checkSlot(rows, '2026-10-14', 'morning'));
});
test('fifth reading is rejected; existing reading can still be edited', () => {
  const rows = ['morning', 'after_breakfast', 'after_lunch', 'after_dinner'].map((slot, index) => ({
    ...reading,
    id: index + 1,
    slot
  }));
  assert.throws(() => checkSlot(rows, today, 'morning'), /only 4 readings/);
  assert.doesNotThrow(() => checkSlot(rows, today, 'morning', 1));
  assert.throws(() => checkSlot(rows, today, 'after_lunch', 1), /already have an After lunch/);
});
test('reports use the selected day, month-to-date, and whole previous month', () => {
  assert.deepEqual(reportRanges(today), {
    daily: { start: today, end: today },
    monthToDate: { start: '2026-10-01', end: today },
    monthly: { start: '2026-09-01', end: '2026-09-30' }
  });
});
test('previous month handles year boundaries and leap years', () => {
  assert.deepEqual(reportRanges('2026-01-01').monthly, { start: '2025-12-01', end: '2025-12-31' });
  assert.deepEqual(reportRanges('2024-03-31').monthly, { start: '2024-02-01', end: '2024-02-29' });
  assert.deepEqual(reportRanges('2025-03-01').monthly, { start: '2025-02-01', end: '2025-02-28' });
  assert.deepEqual(reportRanges('0001-01-01').monthly, { start: null, end: null });
});
test('aggregates round average to one decimal and have null empty values', () => {
  assert.deepEqual(summarize([{ value: 100 }, { value: 101 }, { value: 104 }]), {
    highest: 104,
    lowest: 100,
    average: 101.7,
    count: 3
  });
  assert.deepEqual(summarize([]), { highest: null, lowest: null, average: null, count: 0 });
});
test('report filters boundaries, excludes later readings and sorts daily slots', () => {
  const rows = [
    ['2026-10-15', 'after_lunch', 145],
    ['2026-10-15', 'morning', 95],
    ['2026-10-01', 'morning', 110],
    ['2026-09-01', 'morning', 90],
    ['2026-09-30', 'morning', 100],
    ['2026-10-16', 'morning', 600],
    ['2026-08-31', 'morning', 40]
  ].map(([date, slot, value]) => ({ date, slot, value }));
  const reports = buildReports(rows, today);
  assert.deepEqual(
    reports.daily.readings.map((r) => r.slot),
    ['morning', 'after_lunch']
  );
  assert.equal(reports.daily.average, 120);
  assert.equal(reports.monthToDate.average, 116.7);
  assert.equal(reports.monthly.average, 95);
  assert.equal(reports.monthly.count, 2);
});
test('account validation normalizes emails, rejects short and oversized passwords', () => {
  assert.deepEqual(
    validateAccount({ name: ' Demo ', email: ' TEST@EXAMPLE.COM ', password: 'Password123' }, true),
    { name: 'Demo', email: 'test@example.com', password: 'Password123' }
  );
  assert.throws(
    () => validateAccount({ name: 'Demo', email: 'test@example.com', password: '123' }, true),
    /at least 8/
  );
  assert.throws(
    () =>
      validateAccount({ name: 'Demo', email: 'test@example.com', password: '😀'.repeat(19) }, true),
    /72 UTF-8/
  );
});
test('date uses application time zone at midnight and pagination is validated', () => {
  const instant = new Date('2026-10-14T20:00:00Z');
  assert.equal(todayInZone('Asia/Kolkata', instant), '2026-10-15');
  assert.equal(todayInZone('UTC', instant), '2026-10-14');
  assert.equal(positiveInt(undefined, 20, 100), 20);
  assert.equal(positiveInt('100', 20, 100), 100);
  for (const value of ['0', '-1', '1.5', '101', 'abc', ['1']])
    assert.throws(() => positiveInt(value, 20, 100), /positive integer/);
});
