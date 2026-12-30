const { MongoClient, ServerApiVersion } = require('mongodb');

/** Creates the indexes the app relies on. Safe to run repeatedly. */
async function ensureIndexes(db) {
  await Promise.all([
    db.collection('tutorProfiles').createIndexes([
      { key: { userId: 1 }, unique: true },
      { key: { slug: 1 }, unique: true },
      { key: { status: 1, subjects: 1, rankScore: -1 } },
    ]),
    db.collection('lessons').createIndexes([
      // These two make double booking impossible, even for simultaneous requests.
      { name: 'tutor_time', key: { tutorId: 1, cells: 1 }, unique: true, partialFilterExpression: { active: true } },
      { name: 'student_time', key: { studentId: 1, cells: 1 }, unique: true, partialFilterExpression: { active: true } },
      { name: 'one_trial', key: { tutorId: 1, studentId: 1 }, unique: true, partialFilterExpression: { trialLock: true } },
      { key: { studentId: 1, startAt: -1 } },
      { key: { tutorId: 1, startAt: -1 } },
    ]),
    db.collection('reviews').createIndexes([
      { key: { lessonId: 1 }, unique: true },
      { key: { tutorId: 1, createdAt: -1 } },
    ]),
    db.collection('favorites').createIndex({ userId: 1, tutorId: 1 }, { unique: true }),
    db.collection('notifications').createIndex({ userId: 1, createdAt: -1 }),
  ]);
}

function connect(uri, name = 'mediQueueDB') {
  const client = new MongoClient(uri, {
    serverApi: { version: ServerApiVersion.v1, strict: true, deprecationErrors: true },
  });
  return { client, db: client.db(name) };
}

module.exports = { connect, ensureIndexes };
