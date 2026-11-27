const mongoose = require('mongoose');

const seatSchema = new mongoose.Schema({
  seatNumber: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['AVAILABLE', 'LOCKED', 'BOOKED'],
    default: 'AVAILABLE'
  },
  lockedBy: {
    type: String,
    default: null
  },
  lockExpiresAt: {
    type: Date,
    default: null
  },
  bookedBy: {
    type: String,
    default: null
  }
}, { _id: false });

const eventSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  date: {
    type: Date,
    required: true
  },
  ticketPrice: {
    type: Number,
    required: true,
    min: 0
  },
  seats: [seatSchema]
}, { timestamps: true });

module.exports = mongoose.model('Event', eventSchema);