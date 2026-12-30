# PickTutor API

Express 5 and MongoDB API for [PickTutor](https://github.com/AbdulJulilShahria/MediQueue-Tutor-Booking-System), a tutor booking website.

## How double booking is prevented

Every lesson stores the 15-minute cells it covers. Two unique indexes, on tutor and cell and on student and cell, apply to active lessons. When 20 people request the same time at once, MongoDB accepts one and rejects the rest. There is no lock and no "check, then save" gap. A test does exactly this.

"Completed" and "expired" are worked out from the clock when a lesson is read, so nothing needs to run in the background.

## Run it on your computer

You need Node.js 20.19 or newer. No MongoDB installation is needed: `npm run db` downloads a local copy the first time (about 630 MB).

```bash
npm install
cp .env.example .env.development
npm run db      # terminal 1: local database
npm run dev     # terminal 2: API on http://localhost:5000
npm run seed    # once the website is running too: 24 sample tutors and two demo logins
```

`npm run seed` only replaces its own sample data, and refuses any database that is not on your computer. Run it again to reset the demo.

To make an account an admin: `npm run make-admin -- person@example.com`

| Variable | Meaning |
|---|---|
| `MONGO_URI` | MongoDB connection string |
| `DB_NAME` | Database name, `mediQueueDB` by default |
| `CLIENT_URI` | Address of the website. Used for CORS and to check login tokens |
| `PORT` | `5000` by default |

## Tests

```bash
npm test
```

They run against a real, temporary MongoDB. They cover free-time calculation across time zones and clock changes, simultaneous bookings, every lesson action, and who may see or change what.

## Routes

| Public | |
|---|---|
| `GET /tutors` | Search with filters, sorting and pages |
| `GET /tutors/:slug` | One tutor |
| `GET /tutors/:slug/slots?from&to&type` | Free times |
| `GET /tutors/:slug/reviews` | Reviews |
| `GET /stats`, `GET /health` | Totals, status |

| Signed in | |
|---|---|
| `GET /me` | Role, own tutor profile, saved tutors |
| `GET`, `PUT /me/tutor` | Own tutor profile |
| `PUT /me/tutor/availability` | Weekly hours and days off |
| `GET`, `POST /lessons` | Own lessons, new request |
| `POST /lessons/:id/accept`, `decline`, `cancel`, `reschedule`, `review` | Lesson actions |
| `GET /favorites`, `PUT`, `DELETE /favorites/:slug` | Saved tutors |
| `GET /notifications`, `POST /notifications/read` | Notifications |

| Admin | |
|---|---|
| `GET /admin/tutors`, `PATCH /admin/tutors/:id/status` | Approve tutors |

Errors always look like `{ "error": { "code": "slot_taken", "message": "…" } }`.

## Security

- Login tokens are checked against the website's public keys. Roles are read from the database, never from the token.
- Every lesson action checks that the lesson belongs to the caller.
- Public answers contain only listed fields. Email addresses never leave the server.
- Every input is validated with Zod, and unknown fields are dropped.
- Phone numbers are shared only after a tutor accepts, and are never stored for sample tutors.

## Deploy

1. On Vercel, set `MONGO_URI` and `CLIENT_URI` (the website's address). Deploy. Indexes are created on the first request.
2. Deploy the website.
3. To add the sample tutors to a live database, run the seed script from your computer with the live `MONGO_URI` and `CLIENT_URI`, and add `--allow-remote`:

   ```bash
   node --env-file=.env scripts/seed.js --allow-remote
   ```

Version 2 uses new collections. The `tutors` and `bookings` collections from version 1 are not read or changed.
