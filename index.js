const express = require('express')
const dotenv = require('dotenv')
const cors = require('cors')
dotenv.config()
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const { createRemoteJWKSet, jwtVerify } = require('jose-cjs');
const app = express()
const uri = process.env.MONGO_URI;
const port = process.env.PORT || 5000;

app.use(express.json())
app.use(cors())

// JWT Verification Middleware
const JWKS = createRemoteJWKSet(
  new URL(`${process.env.CLIENT_URI || 'https://medi-queue-tutor-booking-system-theta.vercel.app'}/api/auth/jwks`)
)

const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ message: 'Unauthorized access' });
  }
  const token = authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ message: 'Unauthorized access' });
  }

  try {
    const { payload } = await jwtVerify(token, JWKS);
    req.user = payload;
    next();
  } catch (error) {
    console.error("JWT Verification Error:", error.message);
    return res.status(403).json({ message: 'Unauthorized access' });
  }
}

app.get('/', (req, res) => {
  res.send('MediQueue Server API is running');
});

app.get('/health', (req, res) => {
  const databaseConfigured = Boolean(uri);
  res.status(databaseConfigured ? 200 : 503).json({
    status: databaseConfigured ? 'ok' : 'degraded',
    databaseConfigured
  });
});

async function run() {
  if (!uri) {
    console.error('MONGO_URI is not configured. Database routes are unavailable.');
    app.use((req, res) => {
      res.status(503).json({
        message: 'Server database configuration is unavailable'
      });
    });
    return;
  }

  const client = new MongoClient(uri, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: true,
      deprecationErrors: true,
    }
  });

  try {
    const db = client.db('mediQueueDB');
    const tutorCollection = db.collection('tutors');
    const bookingCollection = db.collection('bookings');

    // Add tutor POST (private)
    app.post('/tutors', verifyToken, async (req, res) => {
      const newTutor = req.body;
      const result = await tutorCollection.insertOne(newTutor);
      res.send(result);
    });

    // Get all tutors with search and date range filter (public)
    app.get('/tutors', async (req, res) => {
      const { search, startDate, endDate } = req.query;
      let query = {};

      if (search) {
        query.tutorName = {
          $regex: search,
          $options: 'i'
        };
      }

      if (startDate || endDate) {
        query.sessionDate = {};
        if (startDate) {
          query.sessionDate.$gte = startDate;
        }
        if (endDate) {
          query.sessionDate.$lte = endDate;
        }
      }

      const cursor = tutorCollection.find(query);
      const result = await cursor.toArray();
      res.send(result);
    });

    // Get home page 6 tutors using $limit (public)
    app.get('/six-tutors', async (req, res) => {
      const cursor = tutorCollection.find().limit(6);
      const result = await cursor.toArray();
      res.send(result);
    });

    // Get tutor details (private)
    app.get('/tutors/:id', verifyToken, async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await tutorCollection.findOne(query);
      res.send(result);
    });

    // Get my tutors (private)
    app.get('/my-tutors', verifyToken, async (req, res) => {
      try {
        const email = req.query.email;
        if (!email || email === "undefined") {
          return res.status(400).send({ message: "Email is missing or invalid" });
        }
        const query = { userEmail: email };
        const result = await tutorCollection.find(query).toArray();
        res.send(result);
      } catch (error) {
        console.error("Backend Error:", error);
        res.status(500).send({ message: "Database error occurred" });
      }
    });

    // Update tutor data (private)
    app.patch('/tutors/:id', verifyToken, async (req, res) => {
      try {
        const id = req.params.id;
        const filter = { _id: new ObjectId(id) };
        const modifiedUser = req.body;

        const updateDocument = {
          $set: {
            tutorName: modifiedUser.tutorName,
            photo: modifiedUser.photo,
            subject: modifiedUser.subject,
            teachingMode: modifiedUser.teachingMode,
            availableDays: modifiedUser.availableDays,
            availableTime: modifiedUser.availableTime,
            hourlyFee: modifiedUser.hourlyFee,
            totalSlot: modifiedUser.totalSlot,
            sessionDate: modifiedUser.sessionDate,
            location: modifiedUser.location,
            experience: modifiedUser.experience,
          }
        };

        const result = await tutorCollection.updateOne(filter, updateDocument);

        if (result.modifiedCount > 0) {
          res.send(result);
        } else {
          res.status(404).send({ message: "No changes made or tutor not found" });
        }
      } catch (error) {
        console.error("Update Error:", error);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    // Delete tutor data (private)
    app.delete('/tutors/:id', verifyToken, async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await tutorCollection.deleteOne(query);
      res.send(result);
    });

    // Bookings POST (private)
    app.post('/bookings', verifyToken, async (req, res) => {
      try {
        const bookingData = req.body;
        const tutorId = bookingData.tutorId;
        const query = { _id: new ObjectId(tutorId) };

        const tutor = await tutorCollection.findOne(query);
        if (!tutor) {
          return res.status(404).send({ message: "Tutor not found!" });
        }

        const currentSlots = parseInt(tutor.totalSlot);
        if (currentSlots <= 0) {
          return res.status(400).send({ message: "No available slots left." });
        }

        if (tutor.sessionDate) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const sessionStart = new Date(tutor.sessionDate);
          sessionStart.setHours(0, 0, 0, 0);

          if (today < sessionStart) {
            return res.status(400).send({ message: "Booking is not available yet for this tutor" });
          }
        }

        const bookingResult = await bookingCollection.insertOne(bookingData);

        const updateTutor = await tutorCollection.updateOne(
          { _id: new ObjectId(tutorId) },
          { $set: { totalSlot: (currentSlots - 1).toString() } }
        );

        res.send({ bookingResult, updateTutor });

      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    // Get my booking sessions (private)
    app.get('/my-bookings/:userId', verifyToken, async (req, res) => {
      const userId = req.params.userId;
      const query = { studentId: userId };
      const result = await bookingCollection.find(query).toArray();
      res.send(result);
    });

    // Cancel booking session (private)
    app.patch('/bookings/:id', verifyToken, async (req, res) => {
      const id = req.params.id;
      const filter = { _id: new ObjectId(id) };
      const update = {
        $set: { status: 'Cancelled' }
      };

      const booking = await bookingCollection.findOne(filter);
      const result = await bookingCollection.updateOne(filter, update);

      if (result.modifiedCount > 0 && booking?.tutorId) {
        const tutor = await tutorCollection.findOne({ _id: new ObjectId(booking.tutorId) });
        if (tutor) {
          const newSlots = (parseInt(tutor.totalSlot) + 1).toString();
          await tutorCollection.updateOne(
            { _id: new ObjectId(booking.tutorId) },
            { $set: { totalSlot: newSlots } }
          );
        }
      }
      res.send(result);
    });

    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
  }
}
run().catch((error) => {
  console.error('Failed to initialize database routes:', error.message);
  app.use((req, res) => {
    res.status(503).json({
      message: 'Server database configuration is unavailable'
    });
  });
});

if (process.env.NODE_ENV !== 'production') {
  app.listen(port, () => {
    console.log(`MediQueue Server running on port ${port}`);
  });
}

module.exports = app;
