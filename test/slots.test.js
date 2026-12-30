const { test } = require('node:test');
const assert = require('node:assert/strict');
const { computeSlots, cellsFor } = require('../src/services/slots');

// Monday 5 January 2026, 00:00 UTC
const NOW = new Date('2026-01-05T00:00:00Z');
const everyDay = (start, end) => [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, start, end }));
const base = {
  weekly: [], daysOff: [], timezone: 'UTC', booked: new Set(), now: NOW,
  from: new Date('2026-01-05T00:00:00Z'), to: new Date('2026-01-12T00:00:00Z'), minutes: 60,
};

test('offers half-hour starts that fit fully inside the window', () => {
  const slots = computeSlots({ ...base, weekly: [{ day: 3, start: '09:00', end: '11:00' }] });
  assert.deepEqual(slots, ['2026-01-07T09:00:00.000Z', '2026-01-07T09:30:00.000Z', '2026-01-07T10:00:00.000Z']);
});

test('converts tutor local time to UTC, including across midnight', () => {
  // 02:00 Wednesday in Dhaka is 20:00 Tuesday in UTC
  const slots = computeSlots({ ...base, timezone: 'Asia/Dhaka', weekly: [{ day: 3, start: '02:00', end: '03:00' }] });
  assert.deepEqual(slots, ['2026-01-06T20:00:00.000Z']);
});

test('a window may end at midnight', () => {
  const slots = computeSlots({ ...base, weekly: [{ day: 3, start: '23:00', end: '24:00' }] });
  assert.deepEqual(slots, ['2026-01-07T23:00:00.000Z']);
});

test('skips days off, using the tutor local date', () => {
  const slots = computeSlots({ ...base, weekly: [{ day: 3, start: '09:00', end: '10:00' }], daysOff: ['2026-01-07'] });
  assert.deepEqual(slots, []);
});

test('hides starts that overlap a booked lesson', () => {
  const booked = new Set(cellsFor(new Date('2026-01-07T10:00:00Z'), 60).map(Number));
  const slots = computeSlots({ ...base, booked, weekly: [{ day: 3, start: '09:00', end: '12:00' }] });
  assert.deepEqual(slots, ['2026-01-07T09:00:00.000Z', '2026-01-07T11:00:00.000Z']);
  const trials = computeSlots({ ...base, booked, minutes: 30, weekly: [{ day: 3, start: '09:00', end: '12:00' }] });
  assert.deepEqual(trials.map((s) => s.slice(11, 16)), ['09:00', '09:30', '11:00', '11:30']);
});

test('needs at least 12 hours of notice', () => {
  const slots = computeSlots({ ...base, to: new Date('2026-01-06T00:00:00Z'), weekly: everyDay('00:00', '24:00') });
  assert.equal(slots[0], '2026-01-05T12:00:00.000Z');
});

test('never offers more than 30 days ahead', () => {
  const slots = computeSlots({ ...base, to: new Date('2026-06-01T00:00:00Z'), weekly: everyDay('09:00', '10:00') });
  assert.equal(slots.at(-1), '2026-02-03T09:00:00.000Z');
});

test('daylight saving: local time stays the same and missing hours are skipped', () => {
  // New York moves 02:00 to 03:00 on Sunday 8 March 2026
  const range = { ...base, timezone: 'America/New_York', now: new Date('2026-03-01T00:00:00Z'),
    from: new Date('2026-03-07T00:00:00Z'), to: new Date('2026-03-10T00:00:00Z') };
  assert.deepEqual(
    computeSlots({ ...range, weekly: [{ day: 6, start: '09:00', end: '10:00' }, { day: 7, start: '09:00', end: '10:00' }] }),
    ['2026-03-07T14:00:00.000Z', '2026-03-08T13:00:00.000Z']
  );
  assert.deepEqual(
    computeSlots({ ...range, minutes: 30, weekly: [{ day: 7, start: '01:30', end: '03:30' }] }),
    ['2026-03-08T06:30:00.000Z', '2026-03-08T07:00:00.000Z']
  );
});

test('overlapping windows do not produce duplicates', () => {
  const slots = computeSlots({ ...base, weekly: [{ day: 3, start: '09:00', end: '10:30' }, { day: 3, start: '09:30', end: '10:30' }] });
  assert.equal(new Set(slots).size, slots.length);
});
