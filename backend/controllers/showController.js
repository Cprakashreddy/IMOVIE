import mongoose from 'mongoose';
import Show from '../models/Show.js';
import { releaseExpiredLocks } from '../services/seatLockService.js';

export const getShows = async (req, res, next) => {
  try {
    const { movieId, cityId, theatreId, date } = req.query;
    const filter = { isActive: true };

    if (movieId && mongoose.Types.ObjectId.isValid(movieId)) {
      filter.movieId = movieId;
    }
    if (cityId && mongoose.Types.ObjectId.isValid(cityId)) {
      filter.cityId = cityId;
    }
    if (theatreId && mongoose.Types.ObjectId.isValid(theatreId)) {
      filter.theatreId = theatreId;
    }
    if (date) {
      filter.showDate = date;
    }

    const shows = await Show.find(filter)
      .populate('theatreId', 'name address location isDemo')
      .populate('screenId', 'name format totalSeats')
      .populate('movieId', 'title posterUrl durationMinutes certificate')
      .sort({ showDate: 1, startTime: 1 });

    res.status(200).json({
      success: true,
      count: shows.length,
      shows,
    });
  } catch (error) {
    next(error);
  }
};

export const getShowById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid show ID.' });
    }

    await releaseExpiredLocks(id);

    const show = await Show.findById(id)
      .populate('movieId', 'title posterUrl durationMinutes certificate genres languages')
      .populate('theatreId', 'name address location isDemo')
      .populate('screenId')
      .populate('cityId', 'name state');

    if (!show || !show.isActive) {
      return res.status(404).json({ success: false, message: 'Show not found.' });
    }

    const now = new Date();
    const activeLocks = (show.lockedSeats || [])
      .filter((l) => l.lockedUntil > now)
      .map((l) => ({
        seatNumber: l.seatNumber,
        lockedUntil: l.lockedUntil,
        isMine: req.user ? String(l.userId) === String(req.user._id) : false,
      }));

    res.status(200).json({
      success: true,
      show: {
        _id: show._id,
        movie: show.movieId,
        theatre: show.theatreId,
        screen: show.screenId,
        city: show.cityId,
        showDate: show.showDate,
        startTime: show.startTime,
        language: show.language,
        format: show.format,
        pricing: show.pricing,
        bookedSeats: show.bookedSeats,
        lockedSeats: activeLocks,
      },
    });
  } catch (error) {
    next(error);
  }
};
