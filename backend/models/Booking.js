import mongoose from 'mongoose';

const bookedSeatDetailSchema = new mongoose.Schema(
  {
    seatNumber: { type: String, required: true },
    category: { type: String, enum: ['Regular', 'Premium', 'Recliner'], required: true },
    price: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    showId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Show',
      required: true,
      index: true,
    },
    seats: {
      type: [bookedSeatDetailSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0 && arr.length <= 10,
        message: 'You can book between 1 and 10 seats per transaction.',
      },
    },
    convenienceFee: {
      type: Number,
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    bookingStatus: {
      type: String,
      enum: ['PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED'],
      default: 'PENDING',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['PENDING', 'UNDER_VERIFICATION', 'VERIFIED', 'REJECTED', 'EXPIRED', 'PAID', 'FAILED', 'REFUNDED'],
      default: 'PENDING',
      index: true,
    },
    bookingReference: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    lockExpiresAt: {
      type: Date,
      required: true,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    refundId: {
      type: String,
      default: null,
    },
    refundStatus: {
      type: String,
      enum: ['NONE', 'INITIATED', 'PROCESSED', 'FAILED'],
      default: 'NONE',
    },
    qrToken: {
      type: String,
      default: null,
      index: true,
    },
    ticketUsed: {
      type: Boolean,
      default: false,
    },
    ticketUsedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

bookingSchema.index({ userId: 1, createdAt: -1 });
bookingSchema.index({ bookingStatus: 1, lockExpiresAt: 1 });

const Booking = mongoose.model('Booking', bookingSchema);
export default Booking;
