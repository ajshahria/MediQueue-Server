const { randomBytes } = require('node:crypto');
const { notFound, forbidden } = require('../errors');
const { computeSlots, bookingWindow, LESSON_MINUTES } = require('./slots');

const PAGE_SIZE = 12;
const TIME_BANDS = { morning: ['05:00', '12:00'], afternoon: ['12:00', '17:00'], evening: ['17:00', '24:00'] };
const SORTS = {
  top: { rankScore: -1, _id: 1 },
  price_asc: { hourlyRate: 1, _id: 1 },
  price_desc: { hourlyRate: -1, _id: 1 },
  reviews: { ratingCount: -1, _id: 1 },
  newest: { createdAt: -1, _id: 1 },
};

/** Pulls every rating towards 4.5 until there are enough reviews, so one 5-star review cannot outrank fifty. */
const rankScore = (avg, count) => (avg * count + 4.5 * 5) / (count + 5);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const contains = (value) => ({ $regex: escapeRegex(value), $options: 'i' });

/** The only tutor fields that ever leave the server publicly. */
const publicTutor = (tutor, lessonCount = 0) => ({
  id: String(tutor._id),
  slug: tutor.slug,
  name: tutor.name,
  photo: tutor.photo,
  headline: tutor.headline,
  bio: tutor.bio,
  videoUrl: tutor.videoUrl,
  subjects: tutor.subjects,
  levels: tutor.levels,
  languages: tutor.languages,
  mode: tutor.mode,
  city: tutor.city,
  hourlyRate: tutor.hourlyRate,
  trial: tutor.trial,
  timezone: tutor.timezone,
  ratingAvg: tutor.ratingAvg,
  ratingCount: tutor.ratingCount,
  topRated: tutor.ratingCount >= 10 && tutor.ratingAvg >= 4.8,
  isDemo: Boolean(tutor.isDemo),
  lessonCount,
});

/** What tutors see about their own profile. */
const ownTutor = (tutor) => ({
  ...publicTutor(tutor),
  status: tutor.status,
  weekly: tutor.weekly,
  daysOff: tutor.daysOff,
});

const slugify = (name) => name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tutor';

function createTutorService(db, now) {
  const tutors = db.collection('tutorProfiles');
  const lessons = db.collection('lessons');

  async function bookedCells(tutorIds, from, to, exceptLessonId) {
    const found = await lessons
      .find(
        { tutorId: { $in: tutorIds }, active: true, startAt: { $lt: to }, endAt: { $gt: from }, ...(exceptLessonId && { _id: { $ne: exceptLessonId } }) },
        { projection: { tutorId: 1, cells: 1 } }
      )
      .toArray();
    const byTutor = new Map(tutorIds.map((id) => [String(id), new Set()]));
    for (const lesson of found) {
      for (const cell of lesson.cells) byTutor.get(String(lesson.tutorId)).add(cell.getTime());
    }
    return byTutor;
  }

  async function freeSlots(tutor, { from, to, type, exceptLessonId }) {
    const booked = await bookedCells([tutor._id], from, new Date(to.getTime() + 60 * 60 * 1000), exceptLessonId);
    return computeSlots({ ...tutor, booked: booked.get(String(tutor._id)), from, to, minutes: LESSON_MINUTES[type], now: now() });
  }

  /** Adds completed-lesson counts and the next free time, using two queries for the whole page. */
  async function present(found) {
    if (!found.length) return [];
    const ids = found.map((tutor) => tutor._id);
    const { earliest, latest } = bookingWindow(now());
    const [counts, booked] = await Promise.all([
      lessons
        .aggregate([
          { $match: { tutorId: { $in: ids }, status: 'confirmed', endAt: { $lte: now() } } },
          { $group: { _id: '$tutorId', count: { $sum: 1 } } },
        ])
        .toArray(),
      bookedCells(ids, earliest, latest),
    ]);
    const countOf = new Map(counts.map((c) => [String(c._id), c.count]));
    return found.map((tutor) => ({
      ...publicTutor(tutor, countOf.get(String(tutor._id)) || 0),
      nextSlot: computeSlots({ ...tutor, booked: booked.get(String(tutor._id)), from: earliest, to: latest, minutes: 60, now: now() })[0] || null,
    }));
  }

  async function search(filters) {
    const query = { status: 'verified' };
    if (filters.q) query.$or = ['name', 'headline', 'subjects'].map((field) => ({ [field]: contains(filters.q) }));
    if (filters.subject) query.subjects = filters.subject;
    if (filters.level) query.levels = filters.level;
    if (filters.mode) query.mode = { $in: [filters.mode, 'both'] };
    if (filters.city) query.city = contains(filters.city);
    if (filters.minPrice || filters.maxPrice) {
      query.hourlyRate = { ...(filters.minPrice && { $gte: filters.minPrice }), ...(filters.maxPrice && { $lte: filters.maxPrice }) };
    }
    if (filters.trial) query['trial.enabled'] = true;
    if (filters.day || filters.time) {
      const [start, end] = TIME_BANDS[filters.time] || [];
      query.weekly = { $elemMatch: { ...(filters.day && { day: filters.day }), ...(filters.time && { start: { $lt: end }, end: { $gt: start } }) } };
    }
    const [found, total] = await Promise.all([
      tutors.find(query).sort(SORTS[filters.sort]).skip((filters.page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
      tutors.countDocuments(query),
    ]);
    return { tutors: await present(found), total, page: filters.page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
  }

  async function findListed(slug) {
    const tutor = await tutors.findOne({ slug: String(slug), status: 'verified' });
    if (!tutor) throw notFound('Tutor');
    return tutor;
  }

  const findByUser = (userId) => tutors.findOne({ userId });

  async function saveProfile(user, data) {
    // The demo tutor login is shared by every visitor, and this text is public.
    if ((await findByUser(user.id))?.isDemo) throw forbidden('The shared demo profile cannot be edited. Create your own account to try this.');
    const createdAt = now();
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await tutors.findOneAndUpdate(
          { userId: user.id },
          {
            $set: { ...data, updatedAt: createdAt },
            $setOnInsert: {
              slug: `${slugify(data.name)}-${randomBytes(3).toString('hex')}`,
              status: 'pending', timezone: 'Asia/Dhaka', weekly: [], daysOff: [],
              ratingAvg: 0, ratingCount: 0, rankScore: rankScore(0, 0), isDemo: false, createdAt,
            },
          },
          { upsert: true, returnDocument: 'after' }
        );
      } catch (error) {
        // Two first saves at the same moment, or a slug clash: the next try updates or picks a new slug.
        if (error.code !== 11000 || attempt >= 2) throw error;
      }
    }
  }

  async function saveAvailability(user, data) {
    const tutor = await tutors.findOneAndUpdate({ userId: user.id }, { $set: { ...data, updatedAt: now() } }, { returnDocument: 'after' });
    if (!tutor) throw notFound('Tutor profile');
    return tutor;
  }

  async function stats() {
    const [subjects, tutorCount, lessonCount, reviews] = await Promise.all([
      tutors
        .aggregate([
          { $match: { status: 'verified' } },
          { $unwind: '$subjects' },
          { $group: { _id: '$subjects', tutors: { $sum: 1 }, fromPrice: { $min: '$hourlyRate' } } },
          { $sort: { tutors: -1, _id: 1 } },
        ])
        .toArray(),
      tutors.countDocuments({ status: 'verified' }),
      lessons.countDocuments({ status: 'confirmed', endAt: { $lte: now() } }),
      db.collection('reviews').aggregate([{ $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]).toArray(),
    ]);
    return {
      tutors: tutorCount,
      lessons: lessonCount,
      reviews: reviews[0]?.count || 0,
      rating: reviews[0] ? Math.round(reviews[0].avg * 10) / 10 : null,
      subjects: subjects.map(({ _id, ...rest }) => ({ name: _id, ...rest })),
    };
  }

  return { search, present, findListed, findByUser, freeSlots, saveProfile, saveAvailability, stats };
}

module.exports = { createTutorService, publicTutor, ownTutor, rankScore, slugify };
