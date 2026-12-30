const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, profile } = require('./helpers');

let ctx;
before(async () => {
  ctx = await setup();
  await ctx.newTutor('Anika', { hourlyRate: 10, subjects: ['Mathematics', 'Physics'] });
  await ctx.newTutor('Babul', { hourlyRate: 30, subjects: ['English'], mode: 'in-person', city: 'Sylhet', trial: { enabled: false, price: 0 } });
  await ctx.newTutor('Chitra', { hourlyRate: 20, mode: 'both' });
});
after(() => ctx.close());

const names = async (query) => (await ctx.public.get(`/tutors?${query}`).expect(200)).body.tutors.map((t) => t.name).sort();

test('public tutor data never contains private fields', async () => {
  const { body } = await ctx.public.get('/tutors').expect(200);
  const { body: one } = await ctx.public.get(`/tutors/${body.tutors[0].slug}`).expect(200);
  for (const text of [JSON.stringify(body), JSON.stringify(one)]) {
    assert.doesNotMatch(text, /private\.test|userId|email|phone/i);
  }
});

test('filters by subject, price, mode, city, trial and free text', async () => {
  assert.deepEqual(await names('subject=Physics'), ['Anika']);
  assert.deepEqual(await names('minPrice=15&maxPrice=25'), ['Chitra']);
  assert.deepEqual(await names('mode=in-person'), ['Babul', 'Chitra']);
  assert.deepEqual(await names('city=sylhet'), ['Babul']);
  assert.deepEqual(await names('trial=1'), ['Anika', 'Chitra']);
  assert.deepEqual(await names('q=english'), ['Babul']);
});

test('filters by weekday and time of day', async () => {
  const early = await ctx.newTutor('Dipu');
  await early.put('/me/tutor/availability', { timezone: 'UTC', daysOff: [], weekly: [{ day: 6, start: '18:00', end: '20:00' }] }).expect(200);
  assert.deepEqual(await names('time=evening'), ['Dipu']);
  assert.deepEqual(await names('day=1&time=evening'), []);
  assert.ok((await names('day=6&time=morning')).includes('Anika'));
  assert.ok(!(await names('day=6&time=morning')).includes('Dipu'));
  await ctx.db.collection('tutorProfiles').deleteOne({ slug: early.slug });
});

test('search text is treated as plain text, not as a pattern', async () => {
  assert.deepEqual(await names('q=.*'), []);
  await ctx.public.get('/tutors?q=(((').expect(200);
});

test('sorts by price and pages results', async () => {
  const { body } = await ctx.public.get('/tutors?sort=price_desc').expect(200);
  assert.deepEqual(body.tutors.map((t) => t.hourlyRate), [30, 20, 10]);
  assert.equal(body.total, 3);
  assert.equal((await ctx.public.get('/tutors?page=2')).body.tutors.length, 0);
});

test('rejects invalid filters with a readable error', async () => {
  const { body } = await ctx.public.get('/tutors?subject=Magic').expect(400);
  assert.equal(body.error.code, 'invalid_input');
});

test('a new profile stays hidden until an admin approves it', async () => {
  const user = await ctx.newUser('Eshan');
  const admin = await ctx.newUser('Boss', 'admin');
  const { body } = await user.put('/me/tutor', { ...profile, name: 'Eshan', status: 'verified', ratingAvg: 5, userId: 'x' }).expect(200);
  assert.equal(body.tutor.status, 'pending');
  assert.equal(body.tutor.ratingAvg, 0);
  await ctx.public.get(`/tutors/${body.tutor.slug}`).expect(404);
  // The test token claims role "admin"; only the database role counts.
  await user.patch(`/admin/tutors/${body.tutor.id}/status`, { status: 'verified' }).expect(403);
  await user.get('/admin/tutors').expect(403);
  await admin.patch(`/admin/tutors/${body.tutor.id}/status`, { status: 'verified' }).expect(200);
  await ctx.public.get(`/tutors/${body.tutor.slug}`).expect(200);
  assert.equal((await user.get('/notifications')).body.items.length, 1);
});

test('saving a profile twice keeps one profile with the same address', async () => {
  const user = await ctx.newUser('Farah');
  const first = (await user.put('/me/tutor', { ...profile, name: 'Farah' })).body.tutor;
  const second = (await user.put('/me/tutor', { ...profile, name: 'Farah K' })).body.tutor;
  assert.equal(first.slug, second.slug);
  assert.equal(second.name, 'Farah K');
});

test('rejects unsafe or invalid profile data', async () => {
  const user = await ctx.newUser('Gita');
  await user.put('/me/tutor', { ...profile, photo: 'javascript:alert(1)' }).expect(400);
  await user.put('/me/tutor', { ...profile, hourlyRate: -5 }).expect(400);
  await user.put('/me/tutor', { ...profile, videoUrl: 'https://evil.test/watch' }).expect(400);
  await user.put('/me/tutor', profile).expect(200);
  const overlap = [{ day: 1, start: '09:00', end: '12:00' }, { day: 1, start: '11:00', end: '13:00' }];
  await user.put('/me/tutor/availability', { timezone: 'UTC', daysOff: [], weekly: overlap }).expect(400);
  await user.put('/me/tutor/availability', { timezone: 'Mars/Base', daysOff: [], weekly: [] }).expect(400);
});

test('signed-in routes need a token and unknown routes return 404', async () => {
  await ctx.public.get('/me').expect(401);
  await ctx.public.get('/lessons').set('Authorization', 'Bearer nonsense').expect(401);
  await ctx.public.get('/nope').expect(404);
});

test('favourites can be saved, listed and removed', async () => {
  const user = await ctx.newUser('Hasan');
  const { slug } = (await ctx.public.get('/tutors')).body.tutors[0];
  await user.put(`/favorites/${slug}`).expect(200);
  await user.put(`/favorites/${slug}`).expect(200);
  assert.deepEqual((await user.get('/favorites')).body.tutors.map((t) => t.slug), [slug]);
  await user.delete(`/favorites/${slug}`).expect(200);
  assert.equal((await user.get('/favorites')).body.tutors.length, 0);
});

test('stats are counted from real data', async () => {
  const { body } = await ctx.public.get('/stats').expect(200);
  assert.ok(body.tutors >= 3);
  assert.equal(body.lessons, 0);
  assert.equal(body.subjects.find((s) => s.name === 'Physics').tutors, 1);
});

test('the shared demo tutor keeps its public text, but can change hours', async () => {
  const demo = await ctx.newTutor('DemoTutor');
  await ctx.db.collection('tutorProfiles').updateOne({ slug: demo.slug }, { $set: { isDemo: true } });
  assert.equal((await demo.put('/me/tutor', { ...profile, name: 'Changed' }).expect(403)).body.error.code, 'forbidden');
  await demo.put('/me/tutor/availability', { timezone: 'UTC', daysOff: [], weekly: [] }).expect(200);
});
