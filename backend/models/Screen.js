import mongoose from 'mongoose';

const rowLayoutSchema = new mongoose.Schema(
  {
    rowLabel: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['Regular', 'Premium', 'Recliner'],
      required: true,
    },
    section: {
      type: String,
      enum: ['Main Floor', 'Balcony'],
      default: 'Main Floor',
    },
    seatCount: {
      type: Number,
      required: true,
      min: 1,
      max: 30,
    },
    aislesAfter: {
      type: [Number],
      default: [],
    },
  },
  { _id: false }
);

const screenSchema = new mongoose.Schema(
  {
    theatreId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Theatre',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    format: {
      type: String,
      default: '2D Dolby Atmos',
    },
    rows: {
      type: [rowLayoutSchema],
      required: true,
    },
    totalSeats: {
      type: Number,
      required: true,
      min: 1,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

screenSchema.index({ theatreId: 1, isActive: 1 });

const Screen = mongoose.model('Screen', screenSchema);
export default Screen;
