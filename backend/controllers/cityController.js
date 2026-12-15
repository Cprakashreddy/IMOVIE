import City from '../models/City.js';
import { searchIndiaLocations, reverseGeocodeIndia } from '../services/indiaGeoService.js';
import { isValidCoordinates } from '../utils/validators.js';

const buildSlug = ({ name, district, state }) => {
  const parts = [name, district, state].filter(Boolean);
  return parts
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
};

const formatDisplayName = (c) => {
  const parts = [c.name];
  if (c.district && c.district.toLowerCase() !== c.name.toLowerCase()) parts.push(c.district);
  if (c.state && c.state.toLowerCase() !== c.name.toLowerCase()) parts.push(c.state);
  return parts.join(', ');
};

export const getCities = async (req, res, next) => {
  try {
    const { search, popular } = req.query;
    const filter = { isActive: true };

    if (search && search.trim()) {
      const q = search.trim();
      const regex = new RegExp(q, 'i');
      filter.$or = [{ name: regex }, { district: regex }, { state: regex }, { pinCode: regex }];
    }

    if (popular === 'true') {
      filter.isPopular = true;
    }

    const dbCities = await City.find(filter).sort({ isPopular: -1, name: 1 }).limit(30);
    const formattedDb = dbCities.map((c) => ({
      ...c.toObject(),
      displayName: formatDisplayName(c),
    }));

    let suggestions = [];
    if (search && search.trim().length >= 2) {
      const indiaResults = await searchIndiaLocations(search.trim());
      const existingKeys = new Set(
        formattedDb.map((c) => `${c.name.toLowerCase()}|${(c.state || '').toLowerCase()}`)
      );
      suggestions = indiaResults.filter(
        (r) => !existingKeys.has(`${r.name.toLowerCase()}|${r.state.toLowerCase()}`)
      );
    }

    res.status(200).json({
      success: true,
      count: formattedDb.length,
      cities: formattedDb,
      suggestions,
    });
  } catch (error) {
    next(error);
  }
};

export const resolveCity = async (req, res, next) => {
  try {
    const { name, district = '', state, pinCode = '', type = 'city', center } = req.body;
    if (!name || !state || !Array.isArray(center?.coordinates) || center.coordinates.length !== 2) {
      return res.status(400).json({
        success: false,
        message: 'name, state, and center.coordinates [longitude, latitude] are required.',
      });
    }

    const slug = buildSlug({ name, district, state });
    let city = await City.findOne({
      $or: [
        { slug },
        { name: new RegExp(`^${name.trim()}$`, 'i'), state: new RegExp(`^${state.trim()}$`, 'i') },
      ],
    });

    if (!city) {
      city = await City.create({
        name: name.trim(),
        district: district.trim(),
        state: state.trim(),
        pinCode: String(pinCode || '').trim(),
        type,
        source: 'nominatim',
        slug,
        center: {
          type: 'Point',
          coordinates: [Number(center.coordinates[0]), Number(center.coordinates[1])],
        },
        isPopular: false,
        isActive: true,
      });
    }

    res.status(200).json({
      success: true,
      city: {
        ...city.toObject(),
        displayName: formatDisplayName(city),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const reverseGeocodeCity = async (req, res, next) => {
  try {
    const { latitude, longitude } = req.query;
    if (!isValidCoordinates(longitude, latitude)) {
      return res.status(400).json({
        success: false,
        message: 'Valid latitude and longitude are required.',
      });
    }

    const lat = Number(latitude);
    const lng = Number(longitude);

    const detected = await reverseGeocodeIndia(lat, lng);

    if (detected) {
      const slug = buildSlug(detected);
      let city = await City.findOne({
        $or: [
          { slug },
          {
            name: new RegExp(`^${detected.name}$`, 'i'),
            state: new RegExp(`^${detected.state}$`, 'i'),
          },
        ],
      });

      if (!city) {
        city = await City.create({
          name: detected.name,
          district: detected.district || '',
          state: detected.state,
          pinCode: detected.pinCode || '',
          type: detected.type || 'city',
          source: 'nominatim',
          slug,
          center: detected.center,
          isPopular: false,
          isActive: true,
        });
      }

      return res.status(200).json({
        success: true,
        source: 'nominatim',
        city: {
          ...city.toObject(),
          displayName: formatDisplayName(city),
        },
      });
    }

    // Fallback: nearest City in MongoDB Atlas via 2dsphere
    const nearest = await City.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [lng, lat] },
          distanceField: 'distanceMeters',
          spherical: true,
          query: { isActive: true },
        },
      },
      { $limit: 1 },
    ]);

    if (nearest[0]) {
      return res.status(200).json({
        success: true,
        source: 'mongodb_nearest',
        city: {
          ...nearest[0],
          displayName: formatDisplayName(nearest[0]),
        },
      });
    }

    return res.status(404).json({
      success: false,
      message: 'Could not determine your Indian location. Please search manually.',
    });
  } catch (error) {
    next(error);
  }
};

export const getCityById = async (req, res, next) => {
  try {
    const city = await City.findById(req.params.id);
    if (!city || !city.isActive) {
      return res.status(404).json({
        success: false,
        message: 'City not found.',
      });
    }

    res.status(200).json({
      success: true,
      city: {
        ...city.toObject(),
        displayName: formatDisplayName(city),
      },
    });
  } catch (error) {
    next(error);
  }
};
