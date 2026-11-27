const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true
  },
  seatNumber: {
    type: String,
    required: true
  },
  customerName: {
    type: String,
    required: true,
    trim: true
  },
  amountPaid: {
    type: Number,
    required: true,
    min: 0
  },
  status: {
    type: String,
    enum: ['CONFIRMED', 'CANCELLED'],
    default: 'CONFIRMED'
  }
}, { timestamps: true });

// Prevent duplicate confirmed bookings for the same event & seat
bookingSchema.index(
  { eventId: 1, seatNumber: 1 },
  { unique: true, partialFilterExpression: { status: 'CONFIRMED' } }
);

module.exports = mongoose.model('Booking', bookingSchema);