const { Router } = require('express');
const { parse } = require('../schemas');

const REVIEWS_PER_PAGE = 6;

module.exports = ({ db, tutors }) => {
  const router = Router();

  router.get('/tutors', async (req, res) => res.json(await tutors.search(parse('tutorSearch', req.query))));

  router.get('/tutors/:slug', async (req, res) => {
    const [tutor] = await tutors.present([await tutors.findListed(req.params.slug)]);
    res.json({ tutor });
  });

  router.get('/tutors/:slug/slots', async (req, res) => {
    const range = parse('slotQuery', req.query);
    const tutor = await tutors.findListed(req.params.slug);
    res.json({ slots: await tutors.freeSlots(tutor, range) });
  });

  router.get('/tutors/:slug/reviews', async (req, res) => {
    const { page } = parse('page', req.query);
    const tutor = await tutors.findListed(req.params.slug);
    const reviews = db.collection('reviews');
    const [found, total, spread] = await Promise.all([
      reviews.find({ tutorId: tutor._id }).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * REVIEWS_PER_PAGE).limit(REVIEWS_PER_PAGE).toArray(),
      reviews.countDocuments({ tutorId: tutor._id }),
      reviews.aggregate([{ $match: { tutorId: tutor._id } }, { $group: { _id: '$rating', count: { $sum: 1 } } }]).toArray(),
    ]);
    res.json({
      total,
      pages: Math.max(1, Math.ceil(total / REVIEWS_PER_PAGE)),
      spread: Object.fromEntries([5, 4, 3, 2, 1].map((stars) => [stars, spread.find((s) => s._id === stars)?.count || 0])),
      reviews: found.map((r) => ({ id: String(r._id), name: r.studentName, rating: r.rating, text: r.text, createdAt: r.createdAt })),
    });
  });

  router.get('/stats', async (req, res) => res.json(await tutors.stats()));

  return router;
};
