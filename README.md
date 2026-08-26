# MediQueue – Tutor Booking System (Server)

Express.js backend for MediQueue tutor booking platform, featuring MongoDB integration, JWT token authorization, and RESTful API endpoints for tutor and session management.

## Features
- **MongoDB Atlas Integration**: Stores tutors, bookings, and user sessions.
- **JWT Token Authorization**: Secure endpoints verifying client JSON Web Tokens via JWKS.
- **Tutor Management**: CRUD operations for tutors, search by name regex, and date range filtering.
- **Session Booking**: Real-time slot availability check, automatic slot decrement upon booking, and slot restoration upon cancellation.

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file:
   ```env
   MONGO_URI=your_mongodb_connection_string
   PORT=5000
   CLIENT_URI=http://localhost:3000
   ```

3. Run development server:
   ```bash
   npm start
   ```
