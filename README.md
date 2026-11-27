# High-Concurrency Ticket Booking & Seat-Locking System

A full-stack ticket booking engine built with **Node.js, Express, and MongoDB Atlas** that prevents double-booking under simultaneous traffic using atomic database updates, 5-minute TTL seat locks, and a built-in 6-user race condition simulator.

## Key Features
- **Atomic Seat Locking (`HTTP 200` vs `HTTP 409`):** Uses MongoDB `findOneAndUpdate` with `$elemMatch` so checking availability and locking a seat happen in a single indivisible operation—eliminating check-then-act race conditions.
- **5-Minute Temporary Seat Holds:** Locks selected seats with a `lockExpiresAt` timestamp during checkout and automatically releases expired, unbooked seats back to `AVAILABLE`.
- **6-User Race Condition Simulator:** Fires concurrent lock requests against a single seat to verify that exactly one user wins (`200 OK`) while competing requests receive conflict errors (`409 Conflict`).
- **Real-Time Seat Map & Concurrency Log:** Displays live seat states (`AVAILABLE`, `LOCKED`, `BOOKED`), countdown timers, confirmed bookings, and request-level execution logs.

## Tech Stack
- **Backend:** Node.js, Express.js
- **Database & ODM:** MongoDB Atlas, Mongoose
- **Frontend:** HTML5, CSS3, Vanilla JavaScript

## Project Structure
```text
├── models/
│   ├── Event.js          # Event & embedded Seat schema (status, lockedBy, lockExpiresAt)
│   └── Booking.js        # Confirmed booking records
├── routes/
│   └── bookingRoutes.js  # Event creation, atomic seat lock, booking confirmation, & seat status APIs
├── public/
│   ├── index.html        # Seat map, race simulator, & concurrency log UI
│   ├── style.css         # Responsive dark-mode layout & seat state styling
│   └── app.js            # Frontend state, countdown timers, & parallel race requests
└── server.js             # Express server & MongoDB Atlas connection
