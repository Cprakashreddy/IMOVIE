import mongoose from 'mongoose';

const movieSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
    },
    tagline: {
      type: String,
      default: '',
    },
    description: {
      type: String,
      required: true,
    },
    posterUrl: {
      type: String,
      required: true,
    },
    posterPublicId: {
      type: String,
      default: null,
    },
    backdropUrl: {
      type: String,
      required: true,
    },
    trailerUrl: {
      type: String,
      default: '',
    },
    releaseDate: {
      type: Date,
      required: true,
    },
    durationMinutes: {
      type: Number,
      required: true,
    },
    rating: {
      type: Number,
      default: 8.5,
      min: 0,
      max: 10,
    },
    certificate: {
      type: String,
      enum: ['U', 'UA', 'A'],
      default: 'UA',
    },
    genres: {
      type: [String],
      default: [],
    },
    languages: {
      type: [String],
      default: [],
    },
    formats: {
      type: [String],
      default: ['2D'],
    },
    cast: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['trending', 'now_showing', 'upcoming'],
      default: 'now_showing',
    },
    cityIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'City',
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

movieSchema.index({ status: 1, isActive: 1 });
movieSchema.index({ cityIds: 1 });

const Movie = mongoose.model('Movie', movieSchema);
export default Movie;
