const { MongoMemoryServer } = require('mongodb-memory-server');
const { ObjectId } = require('mongodb');
const request = require('supertest');
const { connect, ensureIndexes } = require('../src/db');
const { createApp } = require('../src/app');

const HOUR = 60 * 60 * 1000;
const START = new Date('2026-01-05T00:00:00Z'); // a Monday

/** Starts an isolated database and app. Tests control the clock through `clock.now`. */
async function setup() {
  const server = await MongoMemoryServer.create({ binary: { version: '7.0.24' } });
  const { client, db } = connect(server.getUri(), 'test');
  await client.connect();
  await ensureIndexes(db);
  const clock = { now: START };
  const app = createApp({
    db,
    clientUri: 'http://localhost:3000',
    now: () => clock.now,
    verifyToken: async (token) => JSON.parse(Buffer.from(token, 'base64url').toString()),
  });

  const newUser = (name, role) => {
    const _id = new ObjectId();
    const user = { id: String(_id), name };
    const token = Buffer.from(JSON.stringify({ ...user, sub: user.id, email: `${name}@private.test`, role: 'admin' })).toString('base64url');
    const call = (method) => (path, body) => {
      const req = request(app)[method](path).set('Authorization', `Bearer ${token}`);
      return body === undefined ? req : req.send(body);
    };
    return db.collection('user').insertOne({ _id, name, email: `${name}@private.test`, ...(role && { role }) })
      .then(() => ({ ...user, get: call('get'), post: call('post'), put: call('put'), patch: call('patch'), delete: call('delete') }));
  };

  /** A listed tutor who teaches 09:00–17:00 UTC every day. */
  const newTutor = async (name, changes = {}) => {
    const user = await newUser(name);
    await user.put('/me/tutor', { ...profile, name, ...changes }).expect(200);
    await user.put('/me/tutor/availability', {
      timezone: 'UTC', daysOff: [], weekly: [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, start: '09:00', end: '17:00' })),
    }).expect(200);
    await db.collection('tutorProfiles').updateOne({ userId: user.id }, { $set: { status: 'verified' } });
    const { slug, _id } = await db.collection('tutorProfiles').findOne({ userId: user.id });
    return { ...user, slug, tutorId: _id };
  };

  return { app, db, clock, newUser, newTutor, public: request(app), close: async () => { await client.close(); await server.stop(); } };
}

const profile = {
  name: 'Tutor', photo: null, headline: 'Clear maths lessons for school students', bio: 'I explain ideas step by step. '.repeat(5),
  videoUrl: null, subjects: ['Mathematics'], levels: ['Secondary'], languages: ['English'], mode: 'online', city: 'Dhaka',
  hourlyRate: 20, trial: { enabled: true, price: 0 },
};
const booking = (tutor, startAt, changes = {}) => ({ tutor: tutor.slug, type: 'regular', startAt, phone: '+880 1700 000000', note: 'Algebra', ...changes });

module.exports = { setup, profile, booking, HOUR, START };
