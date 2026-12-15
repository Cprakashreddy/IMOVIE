import mongoose from 'mongoose';
import City from '../models/City.js';
import Theatre from '../models/Theatre.js';
import Screen from '../models/Screen.js';
import Show from '../models/Show.js';
import Movie from '../models/Movie.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import User from '../models/User.js';
import TheatreRequest from '../models/TheatreRequest.js';
import { confirmBookingAndBookSeats, releaseBookingLocks } from '../services/seatLockService.js';
import { verifyQrToken } from '../services/ticketService.js';
import { isValidCoordinates } from '../utils/validators.js';
import { create400SeatLayout } from '../utils/screenLayout.js';

const timeToMinutes = (hhmm) => {
  const [h, m] = String(hhmm || '').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
};

export const getAdminOverview = async (req, res, next) => {
  try {
    const [
      usersCount,
      moviesCount,
      theatresCount,
      citiesCount,
      totalBookings,
      confirmedBookings,
      pendingPayments,
      revenueAgg,
      recentBookings,
      cities,
      theatres,
    ] = await Promise.all([
      User.countDocuments(),
      Movie.countDocuments({ isActive: true }),
      Theatre.countDocuments({ isActive: true }),
      City.countDocuments({ isActive: true }),
      Booking.countDocuments(),
      Booking.countDocuments({ bookingStatus: 'CONFIRMED' }),
      Payment.countDocuments({ status: { $in: ['PENDING', 'UNDER_VERIFICATION'] } }),
      Booking.aggregate([
        { $match: { bookingStatus: 'CONFIRMED', paymentStatus: { $in: ['VERIFIED', 'PAID'] } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
      Booking.find()
        .populate('userId', 'name email phone')
        .populate({
          path: 'showId',
          populate: [
            { path: 'movieId', select: 'title' },
            { path: 'theatreId', select: 'name' },
          ],
        })
        .sort({ createdAt: -1 })
        .limit(10),
      City.find().sort({ name: 1 }),
      Theatre.find().populate('cityId', 'name state').sort({ createdAt: -1 }).limit(50),
    ]);

    res.status(200).json({
      success: true,
      stats: {
        users: usersCount,
        movies: moviesCount,
        theatres: theatresCount,
        cities: citiesCount,
        totalBookings,
        confirmedBookings,
        pendingPayments,
        totalRevenue: revenueAgg[0]?.total || 0,
      },
      recentBookings,
      cities,
      theatres,
    });
  } catch (error) {
    next(error);
  }
};

// --- Movies ---
export const getAdminMovies = async (req, res, next) => {
  try {
    const movies = await Movie.find().populate('cityIds', 'name').sort({ createdAt: -1 });
    res.status(200).json({ success: true, movies });
  } catch (error) {
    next(error);
  }
};

export const updateAdminMovie = async (req, res, next) => {
  try {
    const movie = await Movie.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });
    res.status(200).json({ success: true, movie });
  } catch (error) {
    next(error);
  }
};

export const toggleAdminMovie = async (req, res, next) => {
  try {
    const movie = await Movie.findById(req.params.id);
    if (!movie) return res.status(404).json({ success: false, message: 'Movie not found.' });
    movie.isActive = !movie.isActive;
    await movie.save();
    res.status(200).json({ success: true, movie });
  } catch (error) {
    next(error);
  }
};

// --- Cities ---
export const createAdminCity = async (req, res, next) => {
  try {
    const { name, state, longitude, latitude, isPopular = false } = req.body;
    if (!name || !state || !isValidCoordinates(longitude, latitude)) {
      return res.status(400).json({
        success: false,
        message: 'Valid name, state, longitude, and latitude are required.',
      });
    }
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const city = await City.create({
      name: name.trim(),
      state: state.trim(),
      slug,
      center: { type: 'Point', coordinates: [Number(longitude), Number(latitude)] },
      isPopular: Boolean(isPopular),
      isActive: true,
    });
    res.status(201).json({ success: true, city });
  } catch (error) {
    next(error);
  }
};

export const toggleAdminCity = async (req, res, next) => {
  try {
    const city = await City.findById(req.params.id);
    if (!city) return res.status(404).json({ success: false, message: 'City not found.' });
    city.isActive = !city.isActive;
    await city.save();
    res.status(200).json({ success: true, city });
  } catch (error) {
    next(error);
  }
};

// --- Theatres & Screens ---
export const createAdminTheatre = async (req, res, next) => {
  try {
    const {
      name,
      cityId,
      address,
      district = '',
      cityName = '',
      state = '',
      pinCode = '',
      phone = '',
      venueType = 'Multiplex',
      screensCount = 1,
      latitude,
      longitude,
      amenities,
    } = req.body;

    if (!name || !cityId || !address || !isValidCoordinates(longitude, latitude)) {
      return res.status(400).json({
        success: false,
        message: 'Valid name, cityId, address, longitude, and latitude are required.',
      });
    }

    const city = await City.findById(cityId);
    if (!city) {
      return res.status(404).json({ success: false, message: 'Selected city not found.' });
    }

    // Prevent duplicate theatre records in the same city
    const escapedName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await Theatre.findOne({
      cityId,
      name: new RegExp(`^${escapedName}$`, 'i'),
      isActive: true,
    });
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `A theatre named "${duplicate.name}" already exists in ${city.name}.`,
      });
    }

    const numScreens = Math.min(Math.max(Number(screensCount) || 1, 1), 20);

    const theatre = await Theatre.create({
      name: name.trim(),
      cityId,
      address: address.trim(),
      district: district.trim() || city.district || '',
      cityName: cityName.trim() || city.name,
      state: state.trim() || city.state,
      pinCode: String(pinCode || '').trim(),
      phone: String(phone || '').trim(),
      venueType,
      source: 'imovies',
      location: { type: 'Point', coordinates: [Number(longitude), Number(latitude)] },
      screens: numScreens,
      amenities: Array.isArray(amenities) ? amenities : ['Dolby Atmos', 'AC Auditorium'],
      isDemo: false,
      isActive: true,
    });

    const defaultRows = create400SeatLayout();
    const totalSeats = defaultRows.reduce((s, r) => s + r.seatCount, 0);
    const screenPayloads = [];
    for (let i = 1; i <= numScreens; i++) {
      screenPayloads.push({
        theatreId: theatre._id,
        name: `Screen ${i} - ${totalSeats} Seats (Dolby Atmos)`,
        format: i === 1 ? '2D Dolby Atmos' : '4K Laser',
        rows: defaultRows,
        totalSeats,
        isActive: true,
      });
    }
    await Screen.insertMany(screenPayloads);

    const populated = await Theatre.findById(theatre._id).populate('cityId', 'name district state');
    res.status(201).json({ success: true, theatre: populated });
  } catch (error) {
    next(error);
  }
};

export const updateAdminTheatre = async (req, res, next) => {
  try {
    const {
      name,
      cityId,
      address,
      district,
      cityName,
      state,
      pinCode,
      phone,
      venueType,
      latitude,
      longitude,
      isActive,
    } = req.body;

    const theatre = await Theatre.findById(req.params.id);
    if (!theatre) {
      return res.status(404).json({ success: false, message: 'Theatre not found.' });
    }

    if (name !== undefined) theatre.name = name.trim();
    if (cityId !== undefined) theatre.cityId = cityId;
    if (address !== undefined) theatre.address = address.trim();
    if (district !== undefined) theatre.district = district.trim();
    if (cityName !== undefined) theatre.cityName = cityName.trim();
    if (state !== undefined) theatre.state = state.trim();
    if (pinCode !== undefined) theatre.pinCode = String(pinCode).trim();
    if (phone !== undefined) theatre.phone = String(phone).trim();
    if (venueType !== undefined) theatre.venueType = venueType;
    if (isActive !== undefined) theatre.isActive = Boolean(isActive);

    if (latitude !== undefined && longitude !== undefined && isValidCoordinates(longitude, latitude)) {
      theatre.location = {
        type: 'Point',
        coordinates: [Number(longitude), Number(latitude)],
      };
    }

    await theatre.save();
    const populated = await Theatre.findById(theatre._id).populate('cityId', 'name district state');
    res.status(200).json({ success: true, theatre: populated });
  } catch (error) {
    next(error);
  }
};

export const deleteAdminTheatre = async (req, res, next) => {
  try {
    const theatre = await Theatre.findById(req.params.id);
    if (!theatre) {
      return res.status(404).json({ success: false, message: 'Theatre not found.' });
    }
    theatre.isActive = false;
    await theatre.save();
    res.status(200).json({ success: true, message: 'Theatre deactivated.', theatre });
  } catch (error) {
    next(error);
  }
};

export const getTheatreScreens = async (req, res, next) => {
  try {
    const screens = await Screen.find({ theatreId: req.params.id, isActive: true });
    res.status(200).json({ success: true, screens });
  } catch (error) {
    next(error);
  }
};

export const addTheatreScreen = async (req, res, next) => {
  try {
    const { name, format = '2D Dolby Atmos', rows } = req.body;
    const theatre = await Theatre.findById(req.params.id);
    if (!theatre) return res.status(404).json({ success: false, message: 'Theatre not found.' });

    const screenRows = Array.isArray(rows) && rows.length
      ? rows
      : create400SeatLayout();
    const totalSeats = screenRows.reduce((s, r) => s + Number(r.seatCount || 0), 0);

    const screen = await Screen.create({
      theatreId: theatre._id,
      name: name || `Screen ${theatre.screens + 1}`,
      format,
      rows: screenRows,
      totalSeats,
      isActive: true,
    });

    theatre.screens = await Screen.countDocuments({ theatreId: theatre._id, isActive: true });
    await theatre.save();

    res.status(201).json({ success: true, screen });
  } catch (error) {
    next(error);
  }
};

// --- Shows (with conflict prevention) ---
export const getAdminShows = async (req, res, next) => {
  try {
    const shows = await Show.find()
      .populate('movieId', 'title')
      .populate('theatreId', 'name')
      .populate('screenId', 'name')
      .populate('cityId', 'name')
      .sort({ showDate: -1, startTime: 1 })
      .limit(60);
    res.status(200).json({ success: true, shows });
  } catch (error) {
    next(error);
  }
};

export const createAdminShow = async (req, res, next) => {
  try {
    const { movieId, theatreId, screenId, showDate, startTime, language, format, pricing } = req.body;
    if (!movieId || !theatreId || !screenId || !showDate || !startTime) {
      return res.status(400).json({
        success: false,
        message: 'movieId, theatreId, screenId, showDate, and startTime are required.',
      });
    }

    const newMins = timeToMinutes(startTime);
    if (newMins === null) {
      return res.status(400).json({ success: false, message: 'startTime must be HH:MM format.' });
    }

    const theatre = await Theatre.findById(theatreId);
    if (!theatre) return res.status(404).json({ success: false, message: 'Theatre not found.' });

    // Prevent conflicting show schedules on the same screen & date (within 180 mins)
    const existingShows = await Show.find({ screenId, showDate, isActive: true });
    const conflict = existingShows.find((s) => {
      const existingMins = timeToMinutes(s.startTime);
      return existingMins !== null && Math.abs(existingMins - newMins) < 180;
    });

    if (conflict) {
      return res.status(409).json({
        success: false,
        message: `Schedule conflict: Screen already has a show at ${conflict.startTime} on ${showDate}. Allow at least 3 hours between shows.`,
      });
    }

    const show = await Show.create({
      movieId,
      theatreId,
      screenId,
      cityId: theatre.cityId,
      showDate,
      startTime,
      language: language || 'Telugu',
      format: format || '2D',
      pricing: {
        Regular: Number(pricing?.Regular) || 180,
        Premium: Number(pricing?.Premium) || 280,
        Recliner: Number(pricing?.Recliner) || 450,
      },
      isActive: true,
    });

    const populated = await Show.findById(show._id)
      .populate('movieId', 'title')
      .populate('theatreId', 'name')
      .populate('screenId', 'name')
      .populate('cityId', 'name');

    res.status(201).json({ success: true, show: populated });
  } catch (error) {
    next(error);
  }
};

// --- Bookings ---
export const getAdminBookings = async (req, res, next) => {
  try {
    const { search } = req.query;
    const filter = {};
    if (search && search.trim()) {
      filter.bookingReference = new RegExp(search.trim(), 'i');
    }

    const bookings = await Booking.find(filter)
      .populate('userId', 'name email phone')
      .populate({
        path: 'showId',
        populate: [
          { path: 'movieId', select: 'title' },
          { path: 'theatreId', select: 'name' },
          { path: 'screenId', select: 'name' },
        ],
      })
      .sort({ createdAt: -1 })
      .limit(50);

    res.status(200).json({ success: true, bookings });
  } catch (error) {
    next(error);
  }
};

// --- QR Ticket Verification ---
export const verifyAdminTicket = async (req, res, next) => {
  try {
    const { qrPayload, bookingReference } = req.body;
    const input = (qrPayload || bookingReference || '').trim();

    if (!input) {
      return res.status(400).json({
        success: false,
        status: 'INVALID',
        message: 'Please provide a QR token or booking reference.',
      });
    }

    let booking = null;
    if (input.startsWith('IMV1.')) {
      const bookingId = verifyQrToken(input);
      if (!bookingId || !mongoose.Types.ObjectId.isValid(bookingId)) {
        return res.status(200).json({
          success: false,
          status: 'INVALID',
          message: 'Invalid or tampered QR ticket signature.',
        });
      }
      booking = await Booking.findById(bookingId).populate({
        path: 'showId',
        populate: [
          { path: 'movieId', select: 'title' },
          { path: 'theatreId', select: 'name' },
          { path: 'screenId', select: 'name' },
        ],
      });
    } else {
      booking = await Booking.findOne({ bookingReference: input.toUpperCase() }).populate({
        path: 'showId',
        populate: [
          { path: 'movieId', select: 'title' },
          { path: 'theatreId', select: 'name' },
          { path: 'screenId', select: 'name' },
        ],
      });
    }

    if (!booking) {
      return res.status(200).json({
        success: false,
        status: 'INVALID',
        message: 'No booking found for this ticket.',
      });
    }

    if (booking.bookingStatus !== 'CONFIRMED' || !['VERIFIED', 'PAID'].includes(booking.paymentStatus)) {
      return res.status(200).json({
        success: false,
        status: 'INVALID',
        message: `Ticket is not valid for entry (Booking: ${booking.bookingStatus}, Payment: ${booking.paymentStatus}).`,
        booking: {
          bookingReference: booking.bookingReference,
          bookingStatus: booking.bookingStatus,
          paymentStatus: booking.paymentStatus,
        },
      });
    }

    if (booking.ticketUsed) {
      return res.status(200).json({
        success: false,
        status: 'ALREADY_USED',
        message: `Ticket already scanned and used at ${new Date(booking.ticketUsedAt).toLocaleString('en-IN')}.`,
        booking: {
          bookingReference: booking.bookingReference,
          movie: booking.showId?.movieId?.title,
          theatre: booking.showId?.theatreId?.name,
          screen: booking.showId?.screenId?.name,
          seats: booking.seats.map((s) => s.seatNumber),
          ticketUsedAt: booking.ticketUsedAt,
        },
      });
    }

    booking.ticketUsed = true;
    booking.ticketUsedAt = new Date();
    await booking.save();

    res.status(200).json({
      success: true,
      status: 'VALID',
      message: 'VALID TICKET — Entry granted and marked as USED.',
      booking: {
        bookingReference: booking.bookingReference,
        movie: booking.showId?.movieId?.title,
        theatre: booking.showId?.theatreId?.name,
        screen: booking.showId?.screenId?.name,
        showDate: booking.showId?.showDate,
        startTime: booking.showId?.startTime,
        seats: booking.seats.map((s) => s.seatNumber),
        ticketUsedAt: booking.ticketUsedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// --- Theatre Owner Requests ---
export const getAdminTheatreRequests = async (req, res, next) => {
  try {
    const requests = await TheatreRequest.find()
      .populate('ownerId', 'name email phone')
      .populate('cityId', 'name state')
      .populate('createdTheatreId', 'name screens')
      .sort({ createdAt: -1 });
    res.status(200).json({ success: true, requests });
  } catch (error) {
    next(error);
  }
};

export const approveTheatreRequest = async (req, res, next) => {
  try {
    const request = await TheatreRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found.' });
    }
    if (request.status !== 'PENDING') {
      return res.status(400).json({ success: false, message: `Request is already ${request.status}.` });
    }

    const theatre = await Theatre.create({
      name: request.theatreName,
      cityId: request.cityId,
      address: request.address,
      location: request.location,
      screens: request.screensRequested || 1,
      amenities: ['Dolby Atmos', 'Balcony Recliner', '400-Seat Auditorium'],
      isDemo: false,
      isActive: true,
    });

    const layout = create400SeatLayout();
    const totalSeats = layout.reduce((s, r) => s + r.seatCount, 0);
    const screenPayloads = [];
    for (let i = 1; i <= (request.screensRequested || 1); i++) {
      screenPayloads.push({
        theatreId: theatre._id,
        name: `Screen ${i} - ${totalSeats} Seats`,
        format: i === 1 ? '2D Dolby Atmos' : '4K Laser',
        rows: layout,
        totalSeats,
        isActive: true,
      });
    }
    await Screen.insertMany(screenPayloads);

    request.status = 'APPROVED';
    request.adminRemarks = req.body?.remarks || 'Approved by Admin';
    request.reviewedBy = req.user._id;
    request.reviewedAt = new Date();
    request.createdTheatreId = theatre._id;
    await request.save();

    res.status(200).json({
      success: true,
      message: `Approved! Theatre "${theatre.name}" is now live with ${screenPayloads.length} screen(s) of 400 seats.`,
      request,
      theatre,
    });
  } catch (error) {
    next(error);
  }
};

export const rejectTheatreRequest = async (req, res, next) => {
  try {
    const request = await TheatreRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found.' });
    }
    if (request.status !== 'PENDING') {
      return res.status(400).json({ success: false, message: `Request is already ${request.status}.` });
    }

    request.status = 'REJECTED';
    request.adminRemarks = req.body?.remarks || 'Rejected by Admin';
    request.reviewedBy = req.user._id;
    request.reviewedAt = new Date();
    await request.save();

    res.status(200).json({
      success: true,
      message: 'Cinema request rejected.',
      request,
    });
  } catch (error) {
    next(error);
  }
};

// --- Admin Manual UPI Payment Verification ---
export const getAdminPayments = async (req, res, next) => {
  try {
    const { status } = req.query;
    const filter = {};
    if (status && status !== 'ALL') {
      filter.status = status;
    }

    const payments = await Payment.find(filter)
      .populate('userId', 'name email phone')
      .populate({
        path: 'bookingId',
        populate: [
          { path: 'showId', populate: [{ path: 'movieId', select: 'title' }, { path: 'theatreId', select: 'name' }] },
        ],
      })
      .sort({ submittedAt: -1, createdAt: -1 })
      .limit(100);

    res.status(200).json({ success: true, payments });
  } catch (error) {
    next(error);
  }
};

export const verifyAdminPayment = async (req, res, next) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment record not found.' });
    }

    if (payment.status === 'VERIFIED') {
      return res.status(200).json({ success: true, message: 'Payment already verified.', payment });
    }

    if (payment.status !== 'UNDER_VERIFICATION') {
      return res.status(400).json({
        success: false,
        message: `Only UNDER_VERIFICATION payments can be verified (current: ${payment.status}).`,
      });
    }

    const booking = await Booking.findById(payment.bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Associated booking not found.' });
    }

    await confirmBookingAndBookSeats(booking);

    payment.status = 'VERIFIED';
    payment.verifiedBy = req.user._id;
    payment.verifiedAt = new Date();
    payment.rejectionReason = null;
    await payment.save();

    res.status(200).json({
      success: true,
      message: 'UPI payment verified! Booking confirmed and digital ticket issued.',
      payment,
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const rejectAdminPayment = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const payment = await Payment.findById(req.params.id);
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment record not found.' });
    }

    if (payment.status === 'VERIFIED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot reject an already verified payment. Use booking cancellation instead.',
      });
    }

    const booking = await Booking.findById(payment.bookingId);
    if (booking) {
      await releaseBookingLocks(booking, {
        bookingStatus: 'CANCELLED',
        paymentStatus: 'REJECTED',
      });
    }

    payment.status = 'REJECTED';
    payment.verifiedBy = req.user._id;
    payment.verifiedAt = new Date();
    payment.rejectionReason = reason ? String(reason).trim() : 'Transaction not found in bank/UPI statement';
    await payment.save();

    res.status(200).json({
      success: true,
      message: 'Payment rejected and reserved seats released.',
      payment,
      booking,
    });
  } catch (error) {
    next(error);
  }
};
