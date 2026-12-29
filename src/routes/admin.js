const { Router } = require('express');
const { ObjectId } = require('mongodb');
const { parse } = require('../schemas');
const { notFound } = require('../errors');
const { ownTutor } = require('../services/tutors');
const { requireAdmin } = require('../middleware/auth');

module.exports = ({ db, notifications, auth }) => {
  const router = Router();
  const profiles = db.collection('tutorProfiles');
  router.use('/admin', auth, requireAdmin(db));

  router.get('/admin/tutors', async (req, res) => {
    const found = await profiles.find({ isDemo: { $ne: true } }).sort({ createdAt: -1 }).limit(200).toArray();
    res.json({ tutors: found.map(ownTutor) });
  });

  router.patch('/admin/tutors/:id/status', async (req, res) => {
    const { status } = parse('tutorStatus', req.body);
    if (!ObjectId.isValid(req.params.id)) throw notFound('Tutor');
    const tutor = await profiles.findOneAndUpdate({ _id: new ObjectId(req.params.id) }, { $set: { status } }, { returnDocument: 'after' });
    if (!tutor) throw notFound('Tutor');
    await notifications.send(
      tutor.userId,
      status === 'verified' ? 'Your tutor profile is approved and now listed.' : 'Your tutor profile was not approved. Please review your details.',
      '/dashboard/tutor-profile'
    );
    res.json({ tutor: ownTutor(tutor) });
  });

  return router;
};
