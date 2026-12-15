import mongoose from 'mongoose';
import Theatre from '../models/Theatre.js';
import City from '../models/City.js';
import { calculateDistanceKm } from '../services/geoService.js';
import { discoverOsmTheatres } from '../services/indiaGeoService.js';
import { isValidCoordinates } from '../utils/validators.js';

export const getTheatresByCity = async (req, res, next) => {
  try {
    const { cityId, longitude, latitude, radius } = req.query;

    if (!cityId) {
      return res.status(400).json({
        success: false,
        message: 'cityId query parameter is required.',
      });
    }

    if (!mongoose.Types.ObjectId.isValid(cityId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid cityId format.',
      });
    }

    const city = await City.findById(cityId);
    if (!city || !city.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Selected city not found.',
      });
    }

    const hasUserCoords =
      longitude !== undefined &&
      latitude !== undefined &&
      isValidCoordinates(longitude, latitude);

    const refLng = hasUserCoords ? Number(longitude) : city.center.coordinates[0];
    const refLat = hasUserCoords ? Number(latitude) : city.center.coordinates[1];

    const theatres = await Theatre.find({ cityId, isActive: true }).populate(
      'cityId',
      'name district state slug center'
    );

    const maxRadiusKm = radius ? Number(radius) : null;

    let enriched = theatres.map((t) => {
      const [tLng, tLat] = t.location.coordinates;
      const distanceKm = calculateDistanceKm(refLng, refLat, tLng, tLat);
      return {
        ...t.toObject(),
        isRegistered: true,
        source: t.source || 'imovies',
        distanceKm,
        distanceSource: hasUserCoords ? 'gps' : 'city_center',
      };
    });

    if (maxRadiusKm && !Number.isNaN(maxRadiusKm) && maxRadiusKm > 0) {
      enriched = enriched.filter((t) => t.distanceKm <= maxRadiusKm);
    }

    enriched.sort((a, b) => a.distanceKm - b.distanceKm);

    res.status(200).json({
      success: true,
      city,
      referencePoint: {
        longitude: refLng,
        latitude: refLat,
        source: hasUserCoords ? 'gps' : 'city_center',
      },
      count: enriched.length,
      theatres: enriched,
    });
  } catch (error) {
    next(error);
  }
};

export const getNearbyTheatres = async (req, res, next) => {
  try {
    const { longitude, latitude, radius = 25, cityId } = req.query;

    if (!isValidCoordinates(longitude, latitude)) {
      return res.status(400).json({
        success: false,
        message: 'Valid longitude and latitude query parameters are required.',
      });
    }

    const lng = Number(longitude);
    const lat = Number(latitude);
    const radiusKm = Math.min(Math.max(Number(radius) || 25, 1), 500);

    const queryFilter = { isActive: true };
    if (cityId && mongoose.Types.ObjectId.isValid(cityId)) {
      queryFilter.cityId = new mongoose.Types.ObjectId(cityId);
    }

    const results = await Theatre.aggregate([
      {
        $geoNear: {
          near: {
            type: 'Point',
            coordinates: [lng, lat],
          },
          distanceField: 'distanceMeters',
          maxDistance: radiusKm * 1000,
          spherical: true,
          query: queryFilter,
        },
      },
      {
        $lookup: {
          from: 'cities',
          localField: 'cityId',
          foreignField: '_id',
          as: 'city',
        },
      },
      {
        $unwind: {
          path: '$city',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $addFields: {
          distanceKm: { $round: [{ $divide: ['$distanceMeters', 1000] }, 2] },
          distanceSource: 'gps',
          isRegistered: true,
        },
      },
      { $sort: { distanceMeters: 1 } },
    ]);

    res.status(200).json({
      success: true,
      referencePoint: {
        longitude: lng,
        latitude: lat,
        radiusKm,
        source: 'gps',
      },
      count: results.length,
      theatres: results,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Combined All-India Theatre Discovery:
 * 1. Queries IMovies-registered theatres in MongoDB Atlas (2dsphere $geoNear).
 * 2. Queries real cinemas from OpenStreetMap Overpass API (cached 24h in MongoDB).
 * 3. Expands to nearby towns/cities (up to 100km) if 0 theatres found within initial radius.
 */
export const discoverTheatres = async (req, res, next) => {
  try {
    const { longitude, latitude, radius = 25, source = 'gps' } = req.query;

    if (!isValidCoordinates(longitude, latitude)) {
      return res.status(400).json({
        success: false,
        message: 'Valid longitude and latitude are required.',
      });
    }

    const lng = Number(longitude);
    const lat = Number(latitude);
    const requestedRadiusKm = Math.min(Math.max(Number(radius) || 25, 1), 100);

    const runQueryForRadius = async (rKm) => {
      const [registeredRaw, osmTheatres] = await Promise.all([
        Theatre.aggregate([
          {
            $geoNear: {
              near: { type: 'Point', coordinates: [lng, lat] },
              distanceField: 'distanceMeters',
              maxDistance: rKm * 1000,
              spherical: true,
              query: { isActive: true },
            },
          },
          {
            $lookup: {
              from: 'cities',
              localField: 'cityId',
              foreignField: '_id',
              as: 'city',
            },
          },
          { $unwind: { path: '$city', preserveNullAndEmptyArrays: true } },
          {
            $addFields: {
              distanceKm: { $round: [{ $divide: ['$distanceMeters', 1000] }, 2] },
              isRegistered: true,
              source: 'imovies',
              cityName: { $ifNull: ['$cityName', '$city.name'] },
              state: { $ifNull: ['$state', '$city.state'] },
              district: { $ifNull: ['$district', '$city.district'] },
            },
          },
          { $sort: { distanceMeters: 1 } },
        ]),
        discoverOsmTheatres(lng, lat, rKm),
      ]);

      // Deduplicate OSM entries that match a registered IMovies theatre within 250m
      const filteredOsm = osmTheatres.filter((osm) => {
        const osmName = osm.name.toLowerCase();
        return !registeredRaw.some((reg) => {
          const regName = reg.name.toLowerCase();
          const closeDist =
            calculateDistanceKm(
              osm.location.coordinates[0],
              osm.location.coordinates[1],
              reg.location.coordinates[0],
              reg.location.coordinates[1]
            ) < 0.25;
          return closeDist && (regName.includes(osmName) || osmName.includes(regName));
        });
      });

      const merged = [...registeredRaw, ...filteredOsm].sort((a, b) => a.distanceKm - b.distanceKm);
      return {
        merged,
        registeredCount: registeredRaw.length,
        discoveredCount: filteredOsm.length,
      };
    };

    let activeRadiusKm = requestedRadiusKm;
    let result = await runQueryForRadius(activeRadiusKm);
    let expandedSearch = false;

    // If no theatres found in the immediate location, expand up to 100 km to cover nearby towns/cities
    if (result.merged.length === 0 && requestedRadiusKm < 100) {
      activeRadiusKm = 100;
      result = await runQueryForRadius(100);
      expandedSearch = result.merged.length > 0;
    }

    res.status(200).json({
      success: true,
      referencePoint: {
        longitude: lng,
        latitude: lat,
        radiusKm: activeRadiusKm,
        requestedRadiusKm,
        source,
      },
      expandedSearch,
      registeredCount: result.registeredCount,
      discoveredCount: result.discoveredCount,
      count: result.merged.length,
      theatres: result.merged,
      attribution: '© OpenStreetMap contributors (Overpass API)',
    });
  } catch (error) {
    next(error);
  }
};
