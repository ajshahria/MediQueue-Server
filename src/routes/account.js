const { Router } = require('express');
const { parse } = require('../schemas');
const { ownTutor } = require('../services/tutors');
const { getRole } = require('../middleware/auth');

/** Routes about the signed-in person: tutor profile, favourites and notifications. */
module.exports = ({ db, tutors, notifications, auth, now }) => {
  const router = Router();
  const favorites = db.collection('favorites');

  router.get('/me', auth, async (req, res) => {
    const [role, tutor, saved] = await Promise.all([
      getRole(db, req.user.id),
      tutors.findByUser(req.user.id),
      favorites.find({ userId: req.user.id }).toArray(),
    ]);
    res.json({ role, tutor: tutor && { slug: tutor.slug, status: tutor.status }, favorites: saved.map((f) => String(f.tutorId)) });
  });

  router.get('/me/tutor', auth, async (req, res) => {
    const tutor = await tutors.findByUser(req.user.id);
    res.json({ tutor: tutor && ownTutor(tutor) });
  });
  router.put('/me/tutor', auth, async (req, res) =>
    res.json({ tutor: ownTutor(await tutors.saveProfile(req.user, parse('tutorProfile', req.body))) }));
  router.put('/me/tutor/availability', auth, async (req, res) =>
    res.json({ tutor: ownTutor(await tutors.saveAvailability(req.user, parse('availability', req.body))) }));

  router.get('/favorites', auth, async (req, res) => {
    const saved = await favorites.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(100).toArray();
    const found = await db.collection('tutorProfiles').find({ _id: { $in: saved.map((f) => f.tutorId) }, status: 'verified' }).toArray();
    res.json({ tutors: await tutors.present(found) });
  });
  router.put('/favorites/:slug', auth, async (req, res) => {
    const key = { userId: req.user.id, tutorId: (await tutors.findListed(req.params.slug))._id };
    await favorites.updateOne(key, { $setOnInsert: { createdAt: now() } }, { upsert: true });
    res.json({ saved: true });
  });
  router.delete('/favorites/:slug', auth, async (req, res) => {
    await favorites.deleteOne({ userId: req.user.id, tutorId: (await tutors.findListed(req.params.slug))._id });
    res.json({ saved: false });
  });

  router.get('/notifications', auth, async (req, res) => res.json(await notifications.list(req.user.id)));
  router.post('/notifications/read', auth, async (req, res) => {
    await notifications.markRead(req.user.id);
    res.json({ unread: 0 });
  });

  return router;
};
