import mongoose from 'mongoose';

const locationCacheSchema = new mongoose.Schema(
  {
    cacheKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    kind: {
      type: String,
      enum: ['nominatim_search', 'nominatim_reverse', 'overpass_theatres'],
      required: true,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      expires: 86400, // 24 hours TTL
    },
  },
  { timestamps: false }
);

const LocationCache = mongoose.model('LocationCache', locationCacheSchema);
export default LocationCache;
