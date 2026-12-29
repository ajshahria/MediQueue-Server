// Fills the database with sample tutors, lessons and reviews. Only ever replaces its own sample data.
const { DateTime } = require('luxon');
const { ObjectId } = require('mongodb');
const { connect, ensureIndexes } = require('../src/db');
const { computeSlots, cellsFor, LESSON_MINUTES } = require('../src/services/slots');
const { rankScore, slugify } = require('../src/services/tutors');
const { tutors, students, comments } = require('./seed-data');

const { MONGO_URI = '', DB_NAME, CLIENT_URI } = process.env;
const DAY = 24 * 60 * 60 * 1000;

// These two logins are public on purpose: the login page offers them as one-click demos.
const DEMO_PASSWORD = 'MediQueue-demo-2026';
const DEMO = {
  student: { name: 'Samira Ali', email: 'student@demo.mediqueue.app' },
  tutor: { name: 'Nadia Rahman', email: 'tutor@demo.mediqueue.app' },
};

/** Small seeded random generator, so every run produces the same people and reviews. */
function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

async function demoUser(db, { name, email }) {
  const find = () => db.collection('user').findOne({ email });
  if (!(await find())) {
    // Sign up through the client app, so the password is stored exactly as Better Auth expects.
    const response = await fetch(new URL('/api/auth/sign-up/email', CLIENT_URI), {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: CLIENT_URI },
      body: JSON.stringify({ name, email, password: DEMO_PASSWORD }),
    }).catch(() => null);
    if (!response?.ok) throw new Error(`Could not create ${email}. Is the client running at ${CLIENT_URI}?`);
  }
  const user = await find();
  if (!user) throw new Error('The client and this script use different databases.');
  return { id: String(user._id), name };
}

async function main() {
  const isLocal = /^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(MONGO_URI);
  if (!isLocal && !process.argv.includes('--allow-remote')) {
    throw new Error('This is not a local database. Add --allow-remote only if you really want sample data there.');
  }
  const { client, db } = connect(MONGO_URI, DB_NAME);
  try {
    await ensureIndexes(db);
    const demoStudent = await demoUser(db, DEMO.student);
    const demoTutor = await demoUser(db, DEMO.tutor);
    const demoIds = [demoStudent.id, demoTutor.id];

    await db.collection('reviews').deleteMany({ $or: [{ isDemo: true }, { studentId: { $in: demoIds } }] });
    await db.collection('lessons').deleteMany({ $or: [{ isDemo: true }, { studentId: { $in: demoIds } }, { tutorUserId: { $in: demoIds } }] });
    await db.collection('favorites').deleteMany({ userId: { $in: demoIds } });
    await db.collection('notifications').deleteMany({ userId: { $in: demoIds } });
    await db.collection('tutorProfiles').deleteMany({ $or: [{ isDemo: true }, { userId: { $in: demoIds } }] });

    const now = new Date();
    const lessons = [];
    const reviews = [];
    const lessonFor = (tutor, student, type, startAt, changes) => ({
      _id: new ObjectId(), tutorId: tutor._id, tutorUserId: tutor.userId,
      tutor: { name: tutor.name, slug: tutor.slug, photo: tutor.photo, mode: tutor.mode },
      studentId: student.id, studentName: student.name, type, startAt,
      endAt: new Date(startAt.getTime() + LESSON_MINUTES[type] * 60 * 1000), cells: cellsFor(startAt, LESSON_MINUTES[type]),
      active: true, status: 'confirmed', price: type === 'trial' ? tutor.trial.price : tutor.hourlyRate,
      phone: '+880 1700 000000', note: '', reviewed: false, isDemo: true, createdAt: new Date(startAt.getTime() - 3 * DAY), ...changes,
    });

    const profiles = tutors.map(({ profile, quality, reviews: count }, index) => {
      const random = randomFrom(index + 11);
      const pick = (list) => list[Math.floor(random() * list.length)];
      const tutor = {
        _id: new ObjectId(), userId: index === 0 ? demoTutor.id : `demo-tutor-${index}`, slug: slugify(profile.name), ...profile,
        daysOff: [], status: 'verified', isDemo: true, createdAt: new Date(now.getTime() - (400 - index * 13) * DAY),
      };
      // Past lessons sit at times when this tutor really teaches.
      const teachingDays = new Map();
      for (const window of tutor.weekly) teachingDays.set(window.day, window.start);
      let day = DateTime.fromJSDate(now, { zone: tutor.timezone }).startOf('day').minus({ days: 2 });
      const used = new Set();
      for (let made = 0; made < count; day = day.minus({ days: 1 })) {
        if (!teachingDays.has(day.weekday) || random() < 0.45) continue;
        const [hour, minute] = teachingDays.get(day.weekday).split(':').map(Number);
        const startAt = day.set({ hour, minute }).toJSDate();
        const student = Math.floor(random() * students.length);
        const chance = (5 - quality) * 1.0;
        const roll = random();
        const rating = roll < chance * 0.12 ? 3 : roll < chance ? 4 : 5;
        const unused = comments[rating].filter((text) => !used.has(text));
        const comment = pick(unused.length ? unused : comments[rating]);
        used.add(comment);
        const lesson = lessonFor(tutor, { id: `demo-student-${student}`, name: students[student] }, 'regular', startAt, { active: false, reviewed: true });
        lessons.push(lesson);
        // Some extra lessons without a review, as in real life.
        if (random() < 0.6) lessons.push(lessonFor(tutor, { id: `demo-student-${student}`, name: students[student] }, 'regular', new Date(startAt.getTime() - 14 * DAY), { active: false }));
        reviews.push({
          lessonId: lesson._id, tutorId: tutor._id, studentId: lesson.studentId, studentName: lesson.studentName, rating,
          text: comment.replaceAll('{subject}', tutor.subjects[0] === 'ICT' ? 'ICT' : tutor.subjects[0].toLowerCase().replace('english', 'English').replace('bangla', 'Bangla')),
          createdAt: new Date(startAt.getTime() + 5 * 60 * 60 * 1000), isDemo: true,
        });
        made += 1;
      }
      const own = reviews.filter((r) => r.tutorId === tutor._id);
      const average = own.reduce((sum, r) => sum + r.rating, 0) / own.length;
      return { ...tutor, ratingAvg: Math.round(average * 10) / 10, ratingCount: own.length, rankScore: rankScore(average, own.length) };
    });

    // The demo accounts get a lesson in every state worth trying.
    const [nadia, tanvir, farhana, , sumaiya] = profiles;
    const nextSlots = (tutor, type, skipDays) => computeSlots({
      ...tutor, booked: new Set(), minutes: LESSON_MINUTES[type], now,
      from: new Date(now.getTime() + skipDays * DAY), to: new Date(now.getTime() + 30 * DAY),
    }).map((iso) => new Date(iso));
    const past = (days, hour) => DateTime.fromJSDate(now, { zone: 'Asia/Dhaka' }).minus({ days }).set({ hour, minute: 0, second: 0, millisecond: 0 }).toJSDate();
    const link = 'https://meet.example.com/mediqueue-demo';
    lessons.push(
      lessonFor(tanvir, demoStudent, 'regular', nextSlots(tanvir, 'regular', 2)[0], { meetingInfo: link, note: 'React state and props' }),
      lessonFor(farhana, demoStudent, 'trial', nextSlots(farhana, 'trial', 4)[1], { status: 'pending', trialLock: true, note: 'I need band 7 by June.' }),
      lessonFor(sumaiya, demoStudent, 'regular', past(3, 16), { meetingInfo: link, active: false, note: 'Reaction mechanisms' }),
      lessonFor(nadia, { id: 'demo-student-3', name: students[3] }, 'trial', nextSlots(nadia, 'trial', 3)[2], { status: 'pending', trialLock: true, note: 'I am in class 12 and struggling with integration.' }),
      lessonFor(nadia, { id: 'demo-student-6', name: students[6] }, 'regular', nextSlots(nadia, 'regular', 5)[4], { status: 'pending', note: 'Newtonian mechanics, past paper 2024.' }),
      lessonFor(nadia, { id: 'demo-student-0', name: students[0] }, 'regular', nextSlots(nadia, 'regular', 1)[3], { meetingInfo: link, note: 'Vectors' })
    );

    await db.collection('tutorProfiles').insertMany(profiles);
    await db.collection('lessons').insertMany(lessons);
    await db.collection('reviews').insertMany(reviews);
    await db.collection('favorites').insertOne({ userId: demoStudent.id, tutorId: nadia._id, createdAt: now });
    await db.collection('notifications').insertMany([
      { userId: demoStudent.id, text: 'Tanvir Hasan accepted your lesson.', link: '/dashboard/lessons', read: false, createdAt: now },
      { userId: demoTutor.id, text: `${students[3]} requested a trial lesson.`, link: '/dashboard/teaching', read: false, createdAt: now },
    ]);
    console.log(`Added ${profiles.length} tutors, ${lessons.length} lessons and ${reviews.length} reviews.`);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
