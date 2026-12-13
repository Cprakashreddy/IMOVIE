import City from '../models/City.js';

export const getCities = async (req, res, next) => {
  try {
    const { search, popular } = req.query;
    const filter = { isActive: true };

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: regex }, { state: regex }];
    }

    if (popular === 'true') {
      filter.isPopular = true;
    }

    const cities = await City.find(filter).sort({ isPopular: -1, name: 1 });

    res.status(200).json({
      success: true,
      count: cities.length,
      cities,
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
      city,
    });
  } catch (error) {
    next(error);
  }
};
