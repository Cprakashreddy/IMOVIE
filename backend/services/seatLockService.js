import crypto from 'crypto';
import mongoose from 'mongoose';
import Show from '../models/Show.js';
import Screen from '../models/Screen.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import User from '../models/User.js';
import { createQrToken, generateTicketPdfBuffer } from './ticketService.js';
import { sendBookingConfirmationEmail } from './emailService.js';

const getLockDurationMs = () => {
  const mins = Number(process.env.SEAT_LOCK_MINUTES) || 10;
  return Math.max(1, mins) * 60 * 1000;
};

/**
 * Releases expired seat locks in MongoDB and marks expired PENDING bookings/payments as EXPIRED.
 * Does NOT expire bookings that are already UNDER_VERIFICATION.
 */
export const releaseExpiredLocks = async (showId = null) => {
  const now = new Date();
  const showFilter = {
    'lockedSeats.lockedUntil': { $lte: now },
  };
  if (showId) {
    showFilter._id = showId;
  }

  await Show.updateMany(showFilter, {
    $pull: {
      lockedSeats: { lockedUntil: { $lte: now } },
    },
  });

  const bookingFilter = {
    bookingStatus: 'PENDING',
    paymentStatus: 'PENDING',
    lockExpiresAt: { $lte: now },
  };
  if (showId) {
    bookingFilter.showId = showId;
  }

  const expiredBookings = await Booking.find(bookingFilter).select('_id');
  if (expiredBookings.length > 0) {
    const expiredIds = expiredBookings.map((b) => b._id);
    await Booking.updateMany(
      { _id: { $in: expiredIds } },
      { $set: { bookingStatus: 'EXPIRED', paymentStatus: 'EXPIRED' } }
    );
    await Payment.updateMany(
      { bookingId: { $in: expiredIds }, status: 'PENDING' },
      { $set: { status: 'EXPIRED' } }
    );
  }
};

/**
 * Validates requested seats against the Screen layout and calculates trusted backend pricing.
 */
export const calculateTrustedBookingFare = (screen, show, seatNumbers) => {
  if (!Array.isArray(seatNumbers) || seatNumbers.length === 0) {
    const err = new Error('Please select at least one seat.');
    err.statusCode = 400;
    throw err;
  }

  const uniqueSeats = [...new Set(seatNumbers.map((s) => String(s).trim().toUpperCase()))];
  if (uniqueSeats.length !== seatNumbers.length) {
    const err = new Error('Duplicate seat numbers in request.');
    err.statusCode = 400;
    throw err;
  }
  if (uniqueSeats.length > 10) {
    const err = new Error('Maximum 10 seats allowed per booking.');
    err.statusCode = 400;
    throw err;
  }

  // Build seat -> category lookup from Screen layout
  const seatCategoryMap = new Map();
  for (const row of screen.rows) {
    for (let num = 1; num <= row.seatCount; num++) {
      seatCategoryMap.set(`${row.rowLabel.toUpperCase()}${num}`, row.category);
    }
  }

  const seatDetails = uniqueSeats.map((seatNumber) => {
    const category = seatCategoryMap.get(seatNumber);
    if (!category) {
      const err = new Error(`Invalid seat number: ${seatNumber}`);
      err.statusCode = 400;
      throw err;
    }
    const price = show.pricing?.[category];
    if (typeof price !== 'number' || price <= 0) {
      const err = new Error(`Pricing unavailable for category ${category}`);
      err.statusCode = 500;
      throw err;
    }
    return { seatNumber, category, price };
  });

  const ticketSubtotal = seatDetails.reduce((sum, s) => sum + s.price, 0);
  const convenienceFee = Math.round(ticketSubtotal * 0.05); // 5% platform convenience fee
  const totalAmount = ticketSubtotal + convenienceFee;

  return {
    uniqueSeats,
    seatDetails,
    ticketSubtotal,
    convenienceFee,
    totalAmount,
  };
};

/**
 * Atomically locks seats on the Show document and creates a PENDING Booking.
 * Prevents concurrent double-booking even under race conditions.
 */
export const lockSeatsAndCreateBooking = async ({ showId, userId, seatNumbers }) => {
  await releaseExpiredLocks(showId);

  const show = await Show.findById(showId);
  if (!show || !show.isActive) {
    const err = new Error('Show not found or no longer active.');
    err.statusCode = 404;
    throw err;
  }

  const screen = await Screen.findById(show.screenId);
  if (!screen) {
    const err = new Error('Screen configuration not found for this show.');
    err.statusCode = 404;
    throw err;
  }

  const { uniqueSeats, seatDetails, convenienceFee, totalAmount } = calculateTrustedBookingFare(
    screen,
    show,
    seatNumbers
  );

  const now = new Date();
  const lockExpiresAt = new Date(now.getTime() + getLockDurationMs());
  const bookingId = new mongoose.Types.ObjectId();
  const bookingReference = `IMV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const lockEntries = uniqueSeats.map((seatNumber) => ({
    seatNumber,
    userId,
    bookingId,
    lockedUntil: lockExpiresAt,
  }));

  // Atomic conditional update: succeeds ONLY if none of the seats are booked or actively locked
  const updatedShow = await Show.findOneAndUpdate(
    {
      _id: showId,
      isActive: true,
      bookedSeats: { $nin: uniqueSeats },
      lockedSeats: {
        $not: {
          $elemMatch: {
            seatNumber: { $in: uniqueSeats },
            lockedUntil: { $gt: now },
          },
        },
      },
    },
    {
      $push: {
        lockedSeats: { $each: lockEntries },
      },
    },
    { new: true }
  );

  if (!updatedShow) {
    const err = new Error(
      'One or more selected seats were just locked or booked by another user. Please choose different seats.'
    );
    err.statusCode = 409;
    throw err;
  }

  try {
    const booking = await Booking.create({
      _id: bookingId,
      userId,
      showId,
      seats: seatDetails,
      convenienceFee,
      totalAmount,
      bookingStatus: 'PENDING',
      paymentStatus: 'PENDING',
      bookingReference,
      lockExpiresAt,
    });

    return booking;
  } catch (createErr) {
    // Rollback seat locks if Booking document creation fails
    await Show.updateOne(
      { _id: showId },
      { $pull: { lockedSeats: { bookingId } } }
    );
    throw createErr;
  }
};

/**
 * Confirms a booking after verified payment: moves seats from lockedSeats -> bookedSeats.
 */
export const confirmBookingAndBookSeats = async (booking) => {
  const seatNumbers = booking.seats.map((s) => s.seatNumber);

  // Atomically ensure none of the seats were booked by another user while awaiting verification
  const updatedShow = await Show.findOneAndUpdate(
    {
      _id: booking.showId,
      bookedSeats: { $nin: seatNumbers },
    },
    {
      $addToSet: { bookedSeats: { $each: seatNumbers } },
      $pull: { lockedSeats: { bookingId: booking._id } },
    },
    { new: true }
  );

  if (!updatedShow) {
    const err = new Error('One or more seats were already booked by another customer.');
    err.statusCode = 409;
    throw err;
  }

  booking.bookingStatus = 'CONFIRMED';
  booking.paymentStatus = 'VERIFIED';
  if (!booking.qrToken) {
    booking.qrToken = createQrToken(booking._id);
  }
  await booking.save();

  // Send confirmation email + PDF ticket asynchronously ONLY after payment is verified
  setImmediate(async () => {
    try {
      const [user, populatedBooking] = await Promise.all([
        User.findById(booking.userId),
        Booking.findById(booking._id).populate({
          path: 'showId',
          populate: [
            { path: 'movieId', select: 'title posterUrl' },
            { path: 'theatreId', select: 'name address' },
            { path: 'screenId', select: 'name' },
          ],
        }),
      ]);
      if (user && populatedBooking) {
        const pdfBuffer = await generateTicketPdfBuffer(populatedBooking);
        await sendBookingConfirmationEmail({ user, booking: populatedBooking, pdfBuffer });
      }
    } catch (err) {
      console.error('Async ticket email error:', err.message);
    }
  });

  return booking;
};

/**
 * Releases locked seats on failed/expired payment.
 */
export const releaseBookingLocks = async (
  booking,
  { bookingStatus = 'CANCELLED', paymentStatus = 'FAILED' } = {}
) => {
  await Show.updateOne(
    { _id: booking.showId },
    { $pull: { lockedSeats: { bookingId: booking._id } } }
  );

  if (booking.bookingStatus === 'PENDING') {
    booking.bookingStatus = bookingStatus;
    booking.paymentStatus = paymentStatus;
    await booking.save();
  }

  return booking;
};

/**
 * Background cleanup interval for expired seat locks.
 */
export const startSeatLockCleanupJob = () => {
  const intervalMs = 30 * 1000;
  const timer = setInterval(() => {
    releaseExpiredLocks().catch((err) => {
      console.error('Seat lock cleanup job error:', err.message);
    });
  }, intervalMs);
  timer.unref();
  return timer;
};
