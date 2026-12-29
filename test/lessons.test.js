const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { setup, booking, HOUR, START } = require('./helpers');

let ctx;
before(async () => { ctx = await setup(); });
beforeEach(() => { ctx.clock.now = START; });
after(() => ctx.close());

const TEN = '2026-01-07T10:00:00.000Z';
const ELEVEN = '2026-01-07T11:00:00.000Z';
const people = async (name) => Promise.all([ctx.newTutor(`${name}T`), ctx.newUser(`${name}S`)]);
const book = async (student, tutor, at = TEN, changes) => (await student.post('/lessons', booking(tutor, at, changes)).expect(201)).body.lesson;
const slots = async (tutor, type = 'regular') =>
  (await ctx.public.get(`/tutors/${tutor.slug}/slots?from=2026-01-07T00:00:00Z&to=2026-01-08T00:00:00Z&type=${type}`).expect(200)).body.slots;

test('20 students booking the same time: exactly one succeeds', async () => {
  const tutor = await ctx.newTutor('Race');
  const students = await Promise.all(Array.from({ length: 20 }, (_, i) => ctx.newUser(`Racer${i}`)));
  const results = await Promise.all(students.map((s) => s.post('/lessons', booking(tutor, TEN))));
  const statuses = results.map((r) => r.status);
  assert.equal(statuses.filter((s) => s === 201).length, 1);
  assert.equal(statuses.filter((s) => s === 409).length, 19);
  assert.equal(results.find((r) => r.status === 409).body.error.code, 'slot_taken');
});

test('partly overlapping lessons are rejected and disappear from free times', async () => {
  const [tutor, student] = await people('Overlap');
  await book(student, tutor);
  const other = await ctx.newUser('OverlapOther');
  await other.post('/lessons', booking(tutor, '2026-01-07T10:30:00.000Z')).expect(409);
  const free = await slots(tutor);
  assert.ok(!free.includes(TEN) && !free.includes('2026-01-07T09:30:00.000Z'));
  assert.ok(free.includes('2026-01-07T09:00:00.000Z') && free.includes(ELEVEN));
});

test('a student cannot be in two lessons at once', async () => {
  const [tutor, student] = await people('Two');
  const second = await ctx.newTutor('TwoOther');
  await book(student, tutor);
  const { body } = await student.post('/lessons', booking(second, TEN)).expect(409);
  assert.equal(body.error.code, 'student_busy');
});

test('rejects times outside opening hours, with short notice, or in the past', async () => {
  const [tutor, student] = await people('Bad');
  for (const at of ['2026-01-07T03:00:00.000Z', '2026-01-07T10:07:00.000Z', '2026-01-05T09:00:00.000Z', '2025-12-01T10:00:00.000Z', '2026-03-01T10:00:00.000Z']) {
    const { body } = await student.post('/lessons', booking(tutor, at)).expect(409);
    assert.equal(body.error.code, 'slot_unavailable');
  }
  await tutor.post('/lessons', booking(tutor, TEN)).expect(403);
});

test('price comes from the tutor profile, not from the browser', async () => {
  const [tutor, student] = await people('Price');
  const lesson = await book(student, tutor, TEN, { price: 0, status: 'confirmed', studentId: 'x' });
  assert.equal(lesson.price, 20);
  assert.equal(lesson.status, 'pending');
});

test('one trial per tutor, available again if the tutor declines', async () => {
  const [tutor, student] = await people('Trial');
  const lesson = await book(student, tutor, TEN, { type: 'trial' });
  assert.equal(lesson.price, 0);
  const { body } = await student.post('/lessons', booking(tutor, ELEVEN, { type: 'trial' })).expect(409);
  assert.equal(body.error.code, 'trial_used');
  await tutor.post(`/lessons/${lesson.id}/decline`, { reason: 'Busy that day' }).expect(200);
  await book(student, tutor, ELEVEN, { type: 'trial' });
});

test('phone and meeting details appear only after the tutor accepts', async () => {
  const [tutor, student] = await people('Contact');
  const lesson = await book(student, tutor);
  const asTutor = async () => (await tutor.get('/lessons?as=tutor')).body.lessons[0];
  assert.equal((await asTutor()).phone, undefined);
  await tutor.post(`/lessons/${lesson.id}/accept`, { meetingInfo: 'https://meet.example.com/abc' }).expect(200);
  assert.equal((await asTutor()).phone, '+880 1700 000000');
  const mine = (await student.get('/lessons')).body.lessons[0];
  assert.equal(mine.status, 'confirmed');
  assert.equal(mine.meetingInfo, 'https://meet.example.com/abc');
});

test('sample tutors have a shared login, so phone numbers sent to them are never stored', async () => {
  const tutor = await ctx.newTutor('Sample');
  await ctx.db.collection('tutorProfiles').updateOne({ _id: tutor.tutorId }, { $set: { isDemo: true } });
  const student = await ctx.newUser('Visitor');
  const { body } = await student.post('/lessons', booking(tutor, '2026-01-06T10:00:00Z')).expect(201);
  const saved = await ctx.db.collection('lessons').findOne({ tutorId: tutor.tutorId });
  assert.equal(saved.phone, '');
  await tutor.post(`/lessons/${body.lesson.id}/accept`, { meetingInfo: 'https://meet.example.com/x' }).expect(200);
  assert.equal((await tutor.get('/lessons?as=tutor')).body.lessons[0].phone, '');
});

test('only the people in a lesson can see or change it', async () => {
  const [tutor, student] = await people('Perm');
  const [otherTutor, stranger] = await people('PermOther');
  const lesson = await book(student, tutor);
  for (const person of [otherTutor, stranger]) {
    for (const [action, body] of [['accept', { meetingInfo: 'here' }], ['decline', {}], ['cancel', { reason: 'no reason' }], ['reschedule', { startAt: ELEVEN }], ['review', { rating: 1, text: 'Never met this tutor' }]]) {
      await person.post(`/lessons/${lesson.id}/${action}`, body).expect(403);
    }
    assert.equal((await person.get('/lessons')).body.lessons.length, 0);
  }
  await student.post(`/lessons/${lesson.id}/accept`, { meetingInfo: 'here' }).expect(403);
  await tutor.post(`/lessons/${lesson.id}/reschedule`, { startAt: ELEVEN }).expect(403);
  await student.post('/lessons/not-an-id/cancel', {}).expect(404);
});

test('cancelling frees the time once, and cannot be repeated', async () => {
  const [tutor, student] = await people('Cancel');
  const lesson = await book(student, tutor);
  const results = await Promise.all([1, 2, 3].map(() => student.post(`/lessons/${lesson.id}/cancel`, {})));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409]);
  assert.ok((await slots(tutor)).includes(TEN));
});

test('confirmed lessons: students need 12 hours notice, tutors need a reason', async () => {
  const [tutor, student] = await people('Late');
  const lesson = await book(student, tutor);
  await tutor.post(`/lessons/${lesson.id}/accept`, { meetingInfo: 'https://meet.example.com/x' }).expect(200);
  ctx.clock.now = new Date(new Date(TEN) - 3 * HOUR);
  assert.equal((await student.post(`/lessons/${lesson.id}/cancel`, {}).expect(409)).body.error.code, 'too_late');
  await tutor.post(`/lessons/${lesson.id}/cancel`, {}).expect(400);
  await tutor.post(`/lessons/${lesson.id}/cancel`, { reason: 'I am ill today' }).expect(200);
});

test('rescheduling moves the lesson, frees the old time and asks the tutor again', async () => {
  const [tutor, student] = await people('Move');
  const lesson = await book(student, tutor);
  await tutor.post(`/lessons/${lesson.id}/accept`, { meetingInfo: 'https://meet.example.com/x' }).expect(200);
  // Overlapping its own old time is allowed
  const { body } = await student.post(`/lessons/${lesson.id}/reschedule`, { startAt: '2026-01-07T10:30:00.000Z' }).expect(200);
  assert.equal(body.lesson.status, 'pending');
  const free = await slots(tutor, 'trial');
  assert.ok(free.includes(TEN) && !free.includes('2026-01-07T10:30:00.000Z'));
  const other = await ctx.newUser('MoveOther');
  await book(other, tutor, '2026-01-07T13:00:00.000Z');
  await student.post(`/lessons/${lesson.id}/reschedule`, { startAt: '2026-01-07T13:00:00.000Z' }).expect(409);
});

test('unanswered requests expire and cannot be accepted', async () => {
  const [tutor, student] = await people('Expire');
  const lesson = await book(student, tutor, TEN, { type: 'trial' });
  ctx.clock.now = new Date('2026-01-07T12:00:00Z');
  assert.equal((await student.get('/lessons')).body.lessons[0].status, 'expired');
  await tutor.post(`/lessons/${lesson.id}/accept`, { meetingInfo: 'https://meet.example.com/x' }).expect(409);
  await book(student, tutor, '2026-01-09T10:00:00.000Z', { type: 'trial' });
});

test('reviews: only after the lesson, only once, and they update the rating', async () => {
  const [tutor, student] = await people('Review');
  const lesson = await book(student, tutor);
  const review = { rating: 4, text: 'Explained everything clearly.' };
  await tutor.post(`/lessons/${lesson.id}/accept`, { meetingInfo: 'https://meet.example.com/x' }).expect(200);
  await student.post(`/lessons/${lesson.id}/review`, review).expect(409);
  ctx.clock.now = new Date('2026-01-07T11:00:00Z');
  assert.deepEqual((await student.get('/lessons')).body.lessons[0].actions, ['review']);
  await tutor.post(`/lessons/${lesson.id}/review`, review).expect(403);
  const results = await Promise.all([1, 2].map(() => student.post(`/lessons/${lesson.id}/review`, review)));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const { tutor: shown } = (await ctx.public.get(`/tutors/${tutor.slug}`)).body;
  assert.deepEqual([shown.ratingAvg, shown.ratingCount, shown.lessonCount], [4, 1, 1]);
  const { reviews } = (await ctx.public.get(`/tutors/${tutor.slug}/reviews`)).body;
  assert.equal(reviews[0].text, review.text);
  assert.equal(reviews[0].studentId, undefined);
});

test('both sides are notified', async () => {
  const [tutor, student] = await people('Notify');
  const lesson = await book(student, tutor);
  assert.equal((await tutor.get('/notifications')).body.unread, 1);
  await tutor.post(`/lessons/${lesson.id}/accept`, { meetingInfo: 'https://meet.example.com/x' }).expect(200);
  assert.equal((await student.get('/notifications')).body.unread, 1);
  await student.post('/notifications/read', {}).expect(200);
  assert.equal((await student.get('/notifications')).body.unread, 0);
});
