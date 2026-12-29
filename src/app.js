const express = require('express');
const cors = require('cors');
const { errorHandler, notFound } = require('./errors');
const { requireUser } = require('./middleware/auth');
const { createTutorService } = require('./services/tutors');
const { createNotificationService } = require('./services/notifications');
const { createLessonService } = require('./services/lessons');

/** Builds the API. Everything it depends on is passed in, so tests can use their own database and clock. */
function createApp({ db, verifyToken, clientUri, now = () => new Date() }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: clientUri, maxAge: 86400 }));
  app.use(express.json({ limit: '50kb' }));

  const auth = requireUser(verifyToken);
  const tutors = createTutorService(db, now);
  const notifications = createNotificationService(db, now);
  const lessons = createLessonService(db, now, { tutors, notifications });
  const context = { db, now, auth, tutors, notifications, lessons };

  app.get('/', (req, res) => res.json({ name: 'MediQueue API', version: 2 }));
  app.get('/health', async (req, res) => {
    try {
      await db.command({ ping: 1 });
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'database_unavailable' });
    }
  });
  app.use(require('./routes/public')(context));
  app.use(require('./routes/account')(context));
  app.use(require('./routes/lessons')(context));
  app.use(require('./routes/admin')(context));

  app.use(() => { throw notFound(); });
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
