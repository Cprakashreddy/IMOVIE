import TheatreRequest from '../models/TheatreRequest.js';
import Theatre from '../models/Theatre.js';
import City from '../models/City.js';
import { isValidCoordinates } from '../utils/validators.js';

export const getOwnerDashboard = async (req, res, next) => {
  try {
    const requests = await TheatreRequest.find({ ownerId: req.user._id })
      .populate('cityId', 'name state')
      .populate('createdTheatreId', 'name address screens isActive')
      .sort({ createdAt: -1 });

    const approvedTheatreIds = requests
      .map((r) => r.createdTheatreId?._id)
      .filter(Boolean);

    const approvedTheatres = await Theatre.find({ _id: { $in: approvedTheatreIds } }).populate(
      'cityId',
      'name state'
    );

    res.status(200).json({
      success: true,
      requests,
      approvedTheatres,
    });
  } catch (error) {
    next(error);
  }
};

export const createTheatreRequest = async (req, res, next) => {
  try {
    const { theatreName, cityId, address, latitude, longitude, screensRequested, notes } = req.body;

    if (!theatreName || !cityId || !address || !isValidCoordinates(longitude, latitude)) {
      return res.status(400).json({
        success: false,
        message: 'Theatre name, city, address, latitude, and longitude are required.',
      });
    }

    const city = await City.findById(cityId);
    if (!city || !city.isActive) {
      return res.status(404).json({ success: false, message: 'Selected city not found.' });
    }

    const request = await TheatreRequest.create({
      ownerId: req.user._id,
      theatreName: theatreName.trim(),
      cityId,
      address: address.trim(),
      location: {
        type: 'Point',
        coordinates: [Number(longitude), Number(latitude)],
      },
      screensRequested: Math.min(Math.max(Number(screensRequested) || 2, 1), 20),
      notes: notes ? String(notes).trim() : '',
      status: 'PENDING',
    });

    const populated = await TheatreRequest.findById(request._id).populate('cityId', 'name state');

    res.status(201).json({
      success: true,
      message: 'Cinema request submitted to IMovies Admin for approval.',
      request: populated,
    });
  } catch (error) {
    next(error);
  }
};
