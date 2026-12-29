const { DateTime } = require('luxon');

const CELL_MINUTES = 15; // fine enough for time zones offset by 15, 30 or 45 minutes
const STEP_MINUTES = 30;
const MIN_NOTICE_HOURS = 12;
const MAX_DAYS_AHEAD = 30;
const LESSON_MINUTES = { trial: 30, regular: 60 };

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const toMinutes = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

/** The 15-minute blocks a lesson occupies. The database keeps these unique per tutor and per student. */
const cellsFor = (startAt, minutes) =>
  Array.from({ length: minutes / CELL_MINUTES }, (_, i) => new Date(startAt.getTime() + i * CELL_MINUTES * MINUTE));

/** The period in which a lesson may start, given the current time. */
const bookingWindow = (now) => ({
  earliest: new Date(now.getTime() + MIN_NOTICE_HOURS * HOUR),
  latest: new Date(now.getTime() + MAX_DAYS_AHEAD * 24 * HOUR),
});

/**
 * Free start times (ISO strings in UTC, ascending) between `from` and `to`.
 * `weekly` is in the tutor's local time; `booked` holds occupied cells as millisecond timestamps.
 */
function computeSlots({ weekly, daysOff, timezone, booked, from, to, minutes, now }) {
  const { earliest, latest } = bookingWindow(now);
  const first = Math.max(from.getTime(), earliest.getTime());
  const last = Math.min(to.getTime() - 1, latest.getTime());
  if (first > last) return [];

  const off = new Set(daysOff);
  const found = new Set();
  const lastDay = DateTime.fromMillis(last, { zone: timezone }).startOf('day');

  for (let day = DateTime.fromMillis(first, { zone: timezone }).startOf('day'); day <= lastDay; day = day.plus({ days: 1 })) {
    if (off.has(day.toISODate())) continue;
    for (const window of weekly) {
      if (window.day !== day.weekday) continue;
      const end = toMinutes(window.end);
      for (let m = toMinutes(window.start); m + minutes <= end; m += STEP_MINUTES) {
        const hour = Math.floor(m / 60);
        const start = day.set({ hour, minute: m % 60 });
        if (start.hour !== hour) continue; // this local time does not exist (clocks went forward)
        const time = start.toMillis();
        if (time < first || time > last || found.has(time)) continue;
        if (cellsFor(new Date(time), minutes).some((cell) => booked.has(cell.getTime()))) continue;
        found.add(time);
      }
    }
  }
  return [...found].sort((a, b) => a - b).map((time) => new Date(time).toISOString());
}

module.exports = { computeSlots, cellsFor, bookingWindow, LESSON_MINUTES, MIN_NOTICE_HOURS, MAX_DAYS_AHEAD };
