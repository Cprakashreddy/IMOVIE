import crypto from 'crypto';
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import Show from '../models/Show.js';
import {
  confirmBookingAndBookSeats,
  releaseBookingLocks,
  releaseExpiredLocks,
} from '../services/seatLockService.js';

const VERIFICATION_HOLD_MS = 30 * 60 * 1000; // 30 minutes hold while admin checks bank/UPI statement

export const createUpiOrder = async (req, res, next) => {
  try {
    const { bookingId } = req.body;
    if (!bookingId || !mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: 'Valid bookingId is required.' });
    }

    await releaseExpiredLocks();

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    if (String(booking.userId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (booking.bookingStatus !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: `Cannot initiate payment for booking with status ${booking.bookingStatus}.`,
      });
    }

    if (booking.lockExpiresAt.getTime() <= Date.now()) {
      await releaseBookingLocks(booking, { bookingStatus: 'EXPIRED', paymentStatus: 'EXPIRED' });
      return res.status(410).json({
        success: false,
        message: 'Your seat reservation has expired. Please select seats again.',
      });
    }

    // Reuse existing PENDING payment for this booking idempotently
    const existingPayment = await Payment.findOne({
      bookingId: booking._id,
      status: { $in: ['PENDING', 'UNDER_VERIFICATION'] },
    });

    if (existingPayment) {
      return res.status(200).json({
        success: true,
        paymentMode: 'upi_qr',
        payment: {
          id: existingPayment._id,
          paymentReference: existingPayment.paymentReference,
          amount: existingPayment.amountInInr,
          currency: existingPayment.currency,
          status: existingPayment.status,
        },
        bookingId: booking._id,
        bookingReference: booking.bookingReference,
      });
    }

    const paymentReference = `UPI-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const payment = await Payment.create({
      bookingId: booking._id,
      userId: req.user._id,
      paymentReference,
      amountInInr: booking.totalAmount,
      currency: 'INR',
      paymentMethod: 'UPI_QR',
      status: 'PENDING',
    });

    res.status(201).json({
      success: true,
      paymentMode: 'upi_qr',
      payment: {
        id: payment._id,
        paymentReference: payment.paymentReference,
        amount: payment.amountInInr,
        currency: payment.currency,
        status: payment.status,
      },
      bookingId: booking._id,
      bookingReference: booking.bookingReference,
    });
  } catch (error) {
    next(error);
  }
};

export const submitUpiUtr = async (req, res, next) => {
  try {
    const { bookingId, paymentReference, utrNumber } = req.body;

    if (!bookingId || !mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: 'Valid bookingId is required.' });
    }

    const cleanUtr = String(utrNumber || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{8,22}$/.test(cleanUtr)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid UPI Transaction / UTR Number (8 to 22 alphanumeric characters).',
      });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    if (String(booking.userId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (booking.bookingStatus === 'CONFIRMED') {
      return res.status(400).json({
        success: false,
        message: 'This booking is already confirmed.',
      });
    }

    if (booking.bookingStatus === 'CANCELLED') {
      return res.status(400).json({
        success: false,
        message: 'This booking was cancelled.',
      });
    }

    // Prevent reuse of UTR across any other payment
    const duplicateUtr = await Payment.findOne({
      utrNumber: cleanUtr,
      bookingId: { $ne: booking._id },
    });
    if (duplicateUtr) {
      return res.status(409).json({
        success: false,
        message: 'This UPI Transaction / UTR Number has already been submitted for another booking.',
      });
    }

    let payment = await Payment.findOne({
      bookingId: booking._id,
      ...(paymentReference ? { paymentReference } : {}),
    }).sort({ createdAt: -1 });

    if (!payment) {
      payment = await Payment.create({
        bookingId: booking._id,
        userId: req.user._id,
        paymentReference: `UPI-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        amountInInr: booking.totalAmount,
        currency: 'INR',
        paymentMethod: 'UPI_QR',
        status: 'PENDING',
      });
    }

    if (payment.status === 'VERIFIED') {
      return res.status(200).json({
        success: true,
        message: 'Payment is already verified.',
        payment,
        booking,
      });
    }

    // Handle seat lock extension or late payment conflict safely
    const seatNumbers = booking.seats.map((s) => s.seatNumber);
    const holdUntil = new Date(Date.now() + VERIFICATION_HOLD_MS);
    let isLateConflict = false;

    if (booking.bookingStatus === 'EXPIRED' || booking.lockExpiresAt.getTime() <= Date.now()) {
      // Late payment: try to re-acquire lock atomically if seats are still free
      const reLocked = await Show.findOneAndUpdate(
        {
          _id: booking.showId,
          isActive: true,
          bookedSeats: { $nin: seatNumbers },
          lockedSeats: {
            $not: {
              $elemMatch: {
                seatNumber: { $in: seatNumbers },
                lockedUntil: { $gt: new Date() },
              },
            },
          },
        },
        {
          $push: {
            lockedSeats: {
              $each: seatNumbers.map((seatNumber) => ({
                seatNumber,
                userId: booking.userId,
                bookingId: booking._id,
                lockedUntil: holdUntil,
              })),
            },
          },
        }
      );

      if (reLocked) {
        booking.bookingStatus = 'PENDING';
        booking.lockExpiresAt = holdUntil;
      } else {
        isLateConflict = true;
      }
    } else {
      // Extend active seat lock while admin verifies the UPI transaction
      booking.lockExpiresAt = holdUntil;
      await Show.updateOne(
        { _id: booking.showId },
        { $set: { 'lockedSeats.$[elem].lockedUntil': holdUntil } },
        { arrayFilters: [{ 'elem.bookingId': booking._id }] }
      );
    }

    payment.utrNumber = cleanUtr;
    payment.status = 'UNDER_VERIFICATION';
    payment.submittedAt = new Date();
    payment.isLateConflict = isLateConflict;
    await payment.save();

    booking.paymentStatus = 'UNDER_VERIFICATION';
    await booking.save();

    res.status(200).json({
      success: true,
      message: isLateConflict
        ? 'UTR submitted, but your seat lock expired and seats were taken. An admin will review and process a refund.'
        : 'UTR submitted! Your payment is under admin verification. Your ticket will be issued once verified.',
      payment,
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const confirmDirectUpiPayment = async (req, res, next) => {
  try {
    const { bookingId, paymentReference } = req.body;
    if (!bookingId || !mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: 'Valid bookingId is required.' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    if (String(booking.userId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (booking.bookingStatus === 'CONFIRMED') {
      return res.status(200).json({
        success: true,
        message: 'Booking is already confirmed.',
        booking,
      });
    }

    if (booking.bookingStatus === 'CANCELLED') {
      return res.status(400).json({ success: false, message: 'This booking was cancelled.' });
    }

    if (booking.bookingStatus === 'EXPIRED' || booking.lockExpiresAt.getTime() <= Date.now()) {
      await releaseBookingLocks(booking, { bookingStatus: 'EXPIRED', paymentStatus: 'EXPIRED' });
      return res.status(410).json({
        success: false,
        message: 'Your seat reservation has expired. Please select seats again.',
      });
    }

    let payment = await Payment.findOne({
      bookingId: booking._id,
      ...(paymentReference ? { paymentReference } : {}),
    }).sort({ createdAt: -1 });

    if (!payment) {
      payment = await Payment.create({
        bookingId: booking._id,
        userId: req.user._id,
        paymentReference: `UPI-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        amountInInr: booking.totalAmount,
        currency: 'INR',
        paymentMethod: 'UPI_QR',
        status: 'PENDING',
      });
    }

    await confirmBookingAndBookSeats(booking);

    payment.status = 'VERIFIED';
    payment.verifiedAt = new Date();
    await payment.save();

    res.status(200).json({
      success: true,
      message: 'Payment completed and ticket confirmed!',
      payment,
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const cancelPendingPayment = async (req, res, next) => {
  try {
    const { bookingId, reason } = req.body;
    if (!bookingId || !mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: 'Valid bookingId is required.' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking || String(booking.userId) !== String(req.user._id)) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    if (booking.bookingStatus === 'CONFIRMED') {
      return res.status(400).json({ success: false, message: 'Cannot cancel a confirmed booking here.' });
    }

    await Payment.updateMany(
      { bookingId: booking._id, status: 'PENDING' },
      { $set: { status: 'EXPIRED', rejectionReason: reason || 'Cancelled by user before UTR submission' } }
    );

    await releaseBookingLocks(booking, {
      bookingStatus: 'CANCELLED',
      paymentStatus: 'REJECTED',
    });

    res.status(200).json({
      success: true,
      message: 'Payment cancelled and reserved seats released.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};
