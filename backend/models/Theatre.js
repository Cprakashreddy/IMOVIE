import mongoose from 'mongoose';

const theatreSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Theatre name is required'],
      trim: true,
    },
    cityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'City',
      required: [true, 'City ID is required'],
      index: true,
    },
    address: {
      type: String,
      required: [true, 'Theatre address is required'],
      trim: true,
    },
    district: {
      type: String,
      default: '',
      trim: true,
    },
    cityName: {
      type: String,
      default: '',
      trim: true,
    },
    state: {
      type: String,
      default: '',
      trim: true,
    },
    pinCode: {
      type: String,
      default: '',
      trim: true,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
    },
    website: {
      type: String,
      default: '',
      trim: true,
    },
    venueType: {
      type: String,
      enum: ['Multiplex', 'Single Screen', 'Local Cinema'],
      default: 'Multiplex',
    },
    source: {
      type: String,
      enum: ['imovies', 'openstreetmap'],
      default: 'imovies',
    },
    osmId: {
      type: String,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
        required: true,
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true,
        validate: {
          validator: (coords) =>
            Array.isArray(coords) &&
            coords.length === 2 &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90,
          message: 'Location coordinates must be [longitude, latitude]',
        },
      },
    },
    screens: {
      type: Number,
      default: 4,
      min: 1,
    },
    amenities: {
      type: [String],
      default: ['Dolby Atmos', 'Recliner Seats', 'Food Court'],
    },
    isDemo: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

theatreSchema.index({ location: '2dsphere' });
theatreSchema.index({ cityId: 1, isActive: 1 });

const Theatre = mongoose.model('Theatre', theatreSchema);
export default Theatre;
