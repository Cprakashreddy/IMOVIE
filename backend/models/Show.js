import mongoose from 'mongoose';

const lockedSeatSchema = new mongoose.Schema(
  {
    seatNumber: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
    lockedUntil: { type: Date, required: true },
  },
  { _id: false }
);

const showSchema = new mongoose.Schema(
  {
    movieId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
      required: true,
      index: true,
    },
    theatreId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Theatre',
      required: true,
      index: true,
    },
    screenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Screen',
      required: true,
    },
    cityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'City',
      required: true,
      index: true,
    },
    showDate: {
      type: String, // YYYY-MM-DD in IST
      required: true,
      index: true,
    },
    startTime: {
      type: String, // e.g., "18:30"
      required: true,
    },
    language: {
      type: String,
      required: true,
    },
    format: {
      type: String,
      default: '2D',
    },
    pricing: {
      Regular: { type: Number, required: true, min: 50 },
      Premium: { type: Number, required: true, min: 50 },
      Recliner: { type: Number, required: true, min: 50 },
    },
    bookedSeats: {
      type: [String],
      default: [],
    },
    lockedSeats: {
      type: [lockedSeatSchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

showSchema.index({ movieId: 1, cityId: 1, showDate: 1, isActive: 1 });
showSchema.index({ theatreId: 1, showDate: 1, isActive: 1 });
showSchema.index({ 'lockedSeats.lockedUntil': 1 });

const Show = mongoose.model('Show', showSchema);
export default Show;
