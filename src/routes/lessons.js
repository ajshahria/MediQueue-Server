const { Router } = require('express');
const { parse } = require('../schemas');

module.exports = ({ lessons, auth }) => {
  const router = Router();
  router.use('/lessons', auth);

  router.get('/lessons', async (req, res) =>
    res.json({ lessons: await lessons.list(req.user, req.query.as === 'tutor' ? 'tutor' : 'student') }));
  router.post('/lessons', async (req, res) =>
    res.status(201).json({ lesson: await lessons.request(req.user, parse('lessonRequest', req.body)) }));

  router.post('/lessons/:id/accept', async (req, res) =>
    res.json({ lesson: await lessons.accept(req.user, req.params.id, parse('accept', req.body)) }));
  router.post('/lessons/:id/decline', async (req, res) =>
    res.json({ lesson: await lessons.decline(req.user, req.params.id, parse('reason', req.body)) }));
  router.post('/lessons/:id/cancel', async (req, res) => {
    // Students may cancel without explaining; tutors owe the student a reason.
    const role = await lessons.roleIn(req.user, req.params.id);
    const input = parse(role === 'tutor' ? 'requiredReason' : 'reason', req.body);
    res.json({ lesson: await lessons.cancel(req.user, req.params.id, input) });
  });
  router.post('/lessons/:id/reschedule', async (req, res) =>
    res.json({ lesson: await lessons.reschedule(req.user, req.params.id, parse('reschedule', req.body)) }));
  router.post('/lessons/:id/review', async (req, res) => {
    await lessons.review(req.user, req.params.id, parse('review', req.body));
    res.status(201).json({ reviewed: true });
  });

  return router;
};
