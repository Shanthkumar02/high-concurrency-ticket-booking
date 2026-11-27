const express = require('express');
const router = express.Router();
const Event = require('../models/Event');
const Booking = require('../models/Booking');

const LOCK_DURATION_MS = 5 * 60 * 1000; // 5 minutes

// GET all events (without full seat arrays for list view)
router.get('/events', async (req, res) => {
  try {
    const events = await Event.find().select('-seats').sort({ date: 1 });
    res.json(events);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch events', details: err.message });
  }
});

// POST seed/create a new event with seats (e.g., rows A-D, seats 1-6)
router.post('/events', async (req, res) => {
  try {
    const { title, date, ticketPrice, rows = ['A', 'B', 'C', 'D'], seatsPerRow = 6 } = req.body;

    if (!title || !date || ticketPrice === undefined) {
      return res.status(400).json({ error: 'title, date, and ticketPrice are required' });
    }

    const seats = [];
    for (const row of rows) {
      for (let num = 1; num <= seatsPerRow; num++) {
        seats.push({
          seatNumber: `${row}${num}`,
          status: 'AVAILABLE',
          lockedBy: null,
          lockExpiresAt: null,
          bookedBy: null
        });
      }
    }

    const event = await Event.create({ title, date, ticketPrice, seats });
    res.status(201).json(event);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create event', details: err.message });
  }
});

// GET single event with normalized seat status (treats expired locks as AVAILABLE)
router.get('/events/:eventId', async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const now = new Date();
    const eventObj = event.toObject();
    eventObj.seats = eventObj.seats.map(seat => {
      if (seat.status === 'LOCKED' && seat.lockExpiresAt && new Date(seat.lockExpiresAt) <= now) {
        return {
          ...seat,
          status: 'AVAILABLE',
          lockedBy: null,
          lockExpiresAt: null
        };
      }
      return seat;
    });

    res.json(eventObj);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch event details', details: err.message });
  }
});

// POST atomic seat lock
router.post('/events/:eventId/seats/:seatNumber/lock', async (req, res) => {
  try {
    const { eventId, seatNumber } = req.params;
    const { userId } = req.body;

    if (!userId || !userId.trim()) {
      return res.status(400).json({ error: 'userId is required to lock a seat' });
    }

    const now = new Date();
    const lockExpiresAt = new Date(now.getTime() + LOCK_DURATION_MS);

    const updatedEvent = await Event.findOneAndUpdate(
      {
        _id: eventId,
        seats: {
          $elemMatch: {
            seatNumber: seatNumber.toUpperCase(),
            $or: [
              { status: 'AVAILABLE' },
              { status: 'LOCKED', lockExpiresAt: { $lte: now } }
            ]
          }
        }
      },
      {
        $set: {
          'seats.$.status': 'LOCKED',
          'seats.$.lockedBy': userId.trim(),
          'seats.$.lockExpiresAt': lockExpiresAt
        }
      },
      { new: true }
    );

    if (!updatedEvent) {
      return res.status(409).json({
        error: `Seat ${seatNumber.toUpperCase()} is currently locked or already booked`
      });
    }

    const lockedSeat = updatedEvent.seats.find(s => s.seatNumber === seatNumber.toUpperCase());
    res.json({
      message: `Seat ${seatNumber.toUpperCase()} locked for 5 minutes`,
      seat: lockedSeat
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to lock seat', details: err.message });
  }
});

// POST confirm booking for a seat locked by userId
router.post('/events/:eventId/seats/:seatNumber/book', async (req, res) => {
  try {
    const { eventId, seatNumber } = req.params;
    const { userId, customerName } = req.body;
    const normalizedSeat = seatNumber.toUpperCase();

    if (!userId || !userId.trim()) {
      return res.status(400).json({ error: 'userId is required to confirm booking' });
    }

    const now = new Date();

    // Atomically transition seat from active LOCKED (by this userId) to BOOKED
    const updatedEvent = await Event.findOneAndUpdate(
      {
        _id: eventId,
        seats: {
          $elemMatch: {
            seatNumber: normalizedSeat,
            status: 'LOCKED',
            lockedBy: userId.trim(),
            lockExpiresAt: { $gt: now }
          }
        }
      },
      {
        $set: {
          'seats.$.status': 'BOOKED',
          'seats.$.bookedBy': (customerName || userId).trim(),
          'seats.$.lockedBy': null,
          'seats.$.lockExpiresAt': null
        }
      },
      { new: true }
    );

    if (!updatedEvent) {
      return res.status(409).json({
        error: `Cannot book seat ${normalizedSeat}. Your lock may have expired or another user holds it.`
      });
    }

    const booking = await Booking.create({
      eventId,
      seatNumber: normalizedSeat,
      customerName: (customerName || userId).trim(),
      amountPaid: updatedEvent.ticketPrice,
      status: 'CONFIRMED'
    });

    res.status(201).json({
      message: `Booking confirmed for seat ${normalizedSeat}`,
      booking
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: `Seat ${seatNumber.toUpperCase()} is already booked` });
    }
    res.status(500).json({ error: 'Failed to confirm booking', details: err.message });
  }
});

// GET all bookings
router.get('/bookings', async (req, res) => {
  try {
    const bookings = await Booking.find()
      .populate('eventId', 'title date ticketPrice')
      .sort({ createdAt: -1 });
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch bookings', details: err.message });
  }
});

module.exports = router;