const { ObjectId } = require('mongodb');
const { notFound, forbidden, conflict } = require('../errors');
const { cellsFor, LESSON_MINUTES, MIN_NOTICE_HOURS } = require('./slots');
const { rankScore } = require('./tutors');

const MAX_OPEN_REQUESTS = 10;
const HOUR = 60 * 60 * 1000;
const STUDENT_PAGE = '/dashboard/lessons';
const TUTOR_PAGE = '/dashboard/teaching';

/** "Completed" and "expired" follow from the clock, so nothing has to run in the background. */
function currentStatus(lesson, now) {
  if (lesson.status === 'confirmed' && lesson.endAt <= now) return 'completed';
  if (lesson.status === 'pending' && lesson.startAt <= now) return 'expired';
  return lesson.status;
}

function allowedActions(lesson, role, now) {
  const status = currentStatus(lesson, now);
  if (role === 'tutor') {
    if (status === 'pending') return ['accept', 'decline'];
    return status === 'confirmed' && lesson.startAt > now ? ['cancel'] : [];
  }
  if (status === 'pending') return ['reschedule', 'cancel'];
  if (status === 'confirmed' && lesson.startAt - now >= MIN_NOTICE_HOURS * HOUR) return ['reschedule', 'cancel'];
  return status === 'completed' && !lesson.reviewed ? ['review'] : [];
}

function present(lesson, role, now) {
  const status = currentStatus(lesson, now);
  const accepted = status === 'confirmed' || status === 'completed';
  return {
    id: String(lesson._id),
    type: lesson.type,
    status,
    startAt: lesson.startAt,
    endAt: lesson.endAt,
    price: lesson.price,
    note: lesson.note,
    reason: lesson.reason || '',
    reviewed: Boolean(lesson.reviewed),
    tutor: lesson.tutor,
    student: { name: lesson.studentName },
    actions: allowedActions(lesson, role, now),
    // Contact details are shared only once the tutor has accepted.
    ...(accepted && { meetingInfo: lesson.meetingInfo }),
    ...(accepted && role === 'tutor' && { phone: lesson.phone }),
  };
}

/** Turns a unique-index rejection into a message people understand. */
function explainDuplicate(error) {
  if (error.code !== 11000) return error;
  const index = /index: (\w+)/.exec(error.message)?.[1];
  if (index === 'one_trial') return conflict('trial_used', 'You already have a trial lesson with this tutor.');
  if (index === 'student_time') return conflict('student_busy', 'You already have a lesson at this time.');
  return conflict('slot_taken', 'Someone just booked this time. Please choose another.');
}

function createLessonService(db, now, { tutors, notifications }) {
  const lessons = db.collection('lessons');
  const reviews = db.collection('reviews');
  const profiles = db.collection('tutorProfiles');

  const timeFields = (startAt, type) => {
    const minutes = LESSON_MINUTES[type];
    return { startAt, endAt: new Date(startAt.getTime() + minutes * 60 * 1000), cells: cellsFor(startAt, minutes) };
  };

  async function assertFree(tutor, startAt, type, exceptLessonId) {
    const free = await tutors.freeSlots(tutor, { from: startAt, to: new Date(startAt.getTime() + 1), type, exceptLessonId });
    if (free.length) return;
    const taken = await lessons.findOne({ tutorId: tutor._id, active: true, cells: { $in: cellsFor(startAt, LESSON_MINUTES[type]) }, ...(exceptLessonId && { _id: { $ne: exceptLessonId } }) });
    throw taken
      ? conflict('slot_taken', 'Someone just booked this time. Please choose another.')
      : conflict('slot_unavailable', 'This time is not available. Please choose another.');
  }

  /** Loads a lesson and checks that this user has the required role in it. */
  async function load(id, user, requiredRole) {
    if (!ObjectId.isValid(id)) throw notFound('Lesson');
    const lesson = await lessons.findOne({ _id: new ObjectId(id) });
    if (!lesson) throw notFound('Lesson');
    const role = lesson.studentId === user.id ? 'student' : lesson.tutorUserId === user.id ? 'tutor' : null;
    if (!role || (requiredRole && role !== requiredRole)) throw forbidden('This lesson belongs to someone else.');
    return { lesson, role };
  }

  /** Applies a change only if nobody changed the lesson since we read it. */
  async function change(lesson, update, role) {
    let updated;
    try {
      updated = await lessons.findOneAndUpdate(
        { _id: lesson._id, status: lesson.status, startAt: lesson.startAt },
        { ...update, $set: { ...update.$set, updatedAt: now() } },
        { returnDocument: 'after' }
      );
    } catch (error) {
      throw explainDuplicate(error);
    }
    if (!updated) throw conflict('changed', 'This lesson has just changed. Please refresh the page.');
    return present(updated, role, now());
  }

  function assertAllowed(lesson, role, action) {
    if (allowedActions(lesson, role, now()).includes(action)) return;
    if (role === 'student' && currentStatus(lesson, now()) === 'confirmed' && lesson.startAt > now()) {
      throw conflict('too_late', `Confirmed lessons can be changed up to ${MIN_NOTICE_HOURS} hours before they start.`);
    }
    throw conflict('not_possible', 'This is no longer possible for this lesson.');
  }

  const close = (status, reason = '') => ({ $set: { status, reason, active: false }, $unset: { trialLock: '' } });

  return {
    async list(user, role) {
      const query = role === 'tutor' ? { tutorUserId: user.id } : { studentId: user.id };
      const found = await lessons.find(query).sort({ startAt: -1 }).limit(200).toArray();
      return found.map((lesson) => present(lesson, role, now()));
    },

    async request(user, input) {
      const tutor = await tutors.findListed(input.tutor);
      if (tutor.userId === user.id) throw forbidden('You cannot book a lesson with yourself.');
      if (input.type === 'trial' && !tutor.trial.enabled) throw conflict('no_trial', 'This tutor does not offer trial lessons.');

      // Unanswered requests whose time has passed no longer hold the trial.
      await lessons.updateMany({ studentId: user.id, status: 'pending', startAt: { $lte: now() } }, close('expired'));
      if ((await lessons.countDocuments({ studentId: user.id, status: 'pending' })) >= MAX_OPEN_REQUESTS) {
        throw conflict('too_many_requests', `You can have up to ${MAX_OPEN_REQUESTS} open requests. Wait for a reply or cancel one.`);
      }
      if (input.type === 'trial' && (await lessons.findOne({ tutorId: tutor._id, studentId: user.id, trialLock: true }))) {
        throw conflict('trial_used', 'You already have a trial lesson with this tutor.');
      }
      await assertFree(tutor, input.startAt, input.type);

      const lesson = {
        tutorId: tutor._id,
        tutorUserId: tutor.userId,
        tutor: { name: tutor.name, slug: tutor.slug, photo: tutor.photo, mode: tutor.mode },
        studentId: user.id,
        studentName: user.name,
        type: input.type,
        ...timeFields(input.startAt, input.type),
        active: true,
        ...(input.type === 'trial' && { trialLock: true }),
        status: 'pending',
        price: input.type === 'trial' ? tutor.trial.price : tutor.hourlyRate,
        // Sample tutors have a login that every visitor can use.
        phone: tutor.isDemo ? '' : input.phone,
        note: input.note,
        reviewed: false,
        createdAt: now(),
      };
      try {
        await lessons.insertOne(lesson);
      } catch (error) {
        throw explainDuplicate(error);
      }
      await notifications.send(tutor.userId, `${user.name} requested a ${input.type === 'trial' ? 'trial ' : ''}lesson.`, TUTOR_PAGE);
      return present(lesson, 'student', now());
    },

    async accept(user, id, { meetingInfo }) {
      const { lesson, role } = await load(id, user, 'tutor');
      assertAllowed(lesson, role, 'accept');
      const result = await change(lesson, { $set: { status: 'confirmed', meetingInfo } }, role);
      await notifications.send(lesson.studentId, `${lesson.tutor.name} accepted your lesson.`, STUDENT_PAGE);
      return result;
    },

    async decline(user, id, { reason }) {
      const { lesson, role } = await load(id, user, 'tutor');
      assertAllowed(lesson, role, 'decline');
      const result = await change(lesson, close('declined', reason), role);
      await notifications.send(lesson.studentId, `${lesson.tutor.name} could not take your lesson.`, STUDENT_PAGE);
      return result;
    },

    async roleIn(user, id) {
      return (await load(id, user)).role;
    },

    async cancel(user, id, { reason }) {
      const { lesson, role } = await load(id, user);
      assertAllowed(lesson, role, 'cancel');
      const result = await change(lesson, close('cancelled', reason), role);
      const [recipient, name, page] = role === 'tutor'
        ? [lesson.studentId, lesson.tutor.name, STUDENT_PAGE]
        : [lesson.tutorUserId, lesson.studentName, TUTOR_PAGE];
      await notifications.send(recipient, `${name} cancelled a lesson.`, page);
      return result;
    },

    async reschedule(user, id, { startAt }) {
      const { lesson, role } = await load(id, user, 'student');
      assertAllowed(lesson, role, 'reschedule');
      const tutor = await tutors.findListed(lesson.tutor.slug);
      await assertFree(tutor, startAt, lesson.type, lesson._id);
      const result = await change(lesson, { $set: { ...timeFields(startAt, lesson.type), status: 'pending' } }, role);
      await notifications.send(lesson.tutorUserId, `${lesson.studentName} asked to move a lesson.`, TUTOR_PAGE);
      return result;
    },

    async review(user, id, { rating, text }) {
      const { lesson, role } = await load(id, user, 'student');
      assertAllowed(lesson, role, 'review');
      try {
        await reviews.insertOne({ lessonId: lesson._id, tutorId: lesson.tutorId, studentId: user.id, studentName: user.name, rating, text, createdAt: now() });
      } catch (error) {
        throw error.code === 11000 ? conflict('already_reviewed', 'You already reviewed this lesson.') : error;
      }
      await lessons.updateOne({ _id: lesson._id }, { $set: { reviewed: true } });
      const [{ avg, count }] = await reviews
        .aggregate([{ $match: { tutorId: lesson.tutorId } }, { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }])
        .toArray();
      await profiles.updateOne(
        { _id: lesson.tutorId },
        { $set: { ratingAvg: Math.round(avg * 10) / 10, ratingCount: count, rankScore: rankScore(avg, count) } }
      );
      await notifications.send(lesson.tutorUserId, `${user.name} left you a ${rating}-star review.`, `/tutors/${lesson.tutor.slug}#reviews`);
    },
  };
}

module.exports = { createLessonService };
