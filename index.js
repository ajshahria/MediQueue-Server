const dotenv = require('dotenv');
dotenv.config({ quiet: true });

const express = require('express');
const { connect, ensureIndexes } = require('./src/db');
const { createApp } = require('./src/app');
const { createTokenVerifier } = require('./src/middleware/auth');

const { MONGO_URI, DB_NAME, PORT = 5000, CLIENT_URI = 'https://medi-queue-tutor-booking-system-theta.vercel.app' } = process.env;

function start() {
  if (!MONGO_URI) {
    console.error('MONGO_URI is not configured.');
    const app = express();
    app.use((req, res) => res.status(503).json({ error: { code: 'not_configured', message: 'The service is not available right now.' } }));
    return app;
  }
  const { db } = connect(MONGO_URI, DB_NAME);
  // Bookings rely on unique indexes, so no request is served before they exist.
  let ready;
  const prepare = () => (ready ??= ensureIndexes(db).catch((error) => { ready = undefined; throw error; }));
  const app = express();
  app.use(async (req, res, next) => {
    try {
      await prepare();
      next();
    } catch (error) {
      console.error('Database is not reachable:', error.message);
      res.status(503).json({ error: { code: 'database_unavailable', message: 'The service is not available right now.' } });
    }
  });
  app.use(createApp({ db, clientUri: CLIENT_URI, verifyToken: createTokenVerifier(CLIENT_URI) }));
  return app;
}

const app = start();
if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => console.log(`PickTutor API is running on http://localhost:${PORT}`));
}

module.exports = app;
