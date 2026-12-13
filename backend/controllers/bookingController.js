import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import Show from '../models/Show.js';
import User from '../models/User.js';
import {
  lockSeatsAndCreateBooking,
  releaseExpiredLocks,
} from '../services/seatLockService.js';
import { createRazorpayRefund, isRazorpayConfigured } from '../services/razorpayService.js';
import {
  createQrToken,
  generateQrDataUrl,
  generateTicketPdfBuffer,
} from '../services/ticketService.js';
import { sendCancellationEmail } from '../services/emailService.js';

export const lockSeats = async (req, res, next) => {
  try {
    const { showId, seats } = req.body;
    if (!showId || !mongoose.Types.ObjectId.isValid(showId)) {
      return res.status(400).json({ success: false, message: 'Valid showId is required.' });
    }

    const booking = await lockSeatsAndCreateBooking({
      showId,
      userId: req.user._id,
      seatNumbers: seats,
    });

    const populated = await Booking.findById(booking._id).populate({
      path: 'showId',
      populate: [
        { path: 'movieId', select: 'title posterUrl durationMinutes certificate' },
        { path: 'theatreId', select: 'name address' },
        { path: 'screenId', select: 'name format' },
        { path: 'cityId', select: 'name state' },
      ],
    });

    res.status(201).json({
      success: true,
      message: 'Seats temporarily locked. Complete payment before lock expires.',
      booking: populated,
    });
  } catch (error) {
    next(error);
  }
};

export const getMyBookings = async (req, res, next) => {
  try {
    await releaseExpiredLocks();

    const bookings = await Booking.find({ userId: req.user._id })
      .populate({
        path: 'showId',
        populate: [
          { path: 'movieId', select: 'title posterUrl durationMinutes certificate' },
          { path: 'theatreId', select: 'name address' },
          { path: 'screenId', select: 'name format' },
          { path: 'cityId', select: 'name state' },
        ],
      })
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: bookings.length,
      bookings,
    });
  } catch (error) {
    next(error);
  }
};

export const getBookingById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID.' });
    }

    await releaseExpiredLocks();

    const booking = await Booking.findById(id).populate({
      path: 'showId',
      populate: [
        { path: 'movieId', select: 'title posterUrl durationMinutes certificate genres languages' },
        { path: 'theatreId', select: 'name address location' },
        { path: 'screenId', select: 'name format' },
        { path: 'cityId', select: 'name state' },
      ],
    });

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    if (String(booking.userId) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const payment = await Payment.findOne({ bookingId: booking._id }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      booking,
      payment: payment
        ? {
            razorpayOrderId: payment.razorpayOrderId,
            razorpayPaymentId: payment.razorpayPaymentId,
            status: payment.status,
            amountInInr: payment.amountInInr,
            refundId: payment.refundId,
            failureReason: payment.failureReason,
          }
        : null,
    });
  } catch (error) {
    next(error);
  }
};

export const cancelBooking = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID.' });
    }

    const booking = await Booking.findById(id).populate('showId');
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    if (String(booking.userId) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (booking.bookingStatus === 'CANCELLED') {
      return res.status(400).json({ success: false, message: 'Booking is already cancelled.' });
    }

    if (booking.bookingStatus !== 'CONFIRMED') {
      return res.status(400).json({
        success: false,
        message: `Only CONFIRMED bookings can be cancelled (current status: ${booking.bookingStatus}).`,
      });
    }

    // Release booked seats from Show
    const seatNumbers = booking.seats.map((s) => s.seatNumber);
    await Show.updateOne(
      { _id: booking.showId._id },
      { $pull: { bookedSeats: { $in: seatNumbers } } }
    );

    const payment = await Payment.findOne({ bookingId: booking._id, status: 'CAPTURED' });
    let refundId = `rfnd_local_${Date.now()}`;
    let refundStatus = 'PROCESSED';

    if (payment?.razorpayPaymentId && isRazorpayConfigured()) {
      const refund = await createRazorpayRefund({
        paymentId: payment.razorpayPaymentId,
        amountInPaise: payment.amountInPaise,
        notes: { bookingReference: booking.bookingReference },
      });
      refundId = refund.id;
      refundStatus = refund.status === 'processed' ? 'PROCESSED' : 'INITIATED';
    }

    if (payment) {
      payment.status = 'REFUNDED';
      payment.refundId = refundId;
      await payment.save();
    }

    booking.bookingStatus = 'CANCELLED';
    booking.paymentStatus = 'REFUNDED';
    booking.cancelledAt = new Date();
    booking.refundId = refundId;
    booking.refundStatus = refundStatus;
    await booking.save();

    User.findById(booking.userId)
      .then((u) => sendCancellationEmail({ user: u, booking }))
      .catch(() => {});

    res.status(200).json({
      success: true,
      message: 'Booking cancelled and refund initiated.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const getBookingTicketQr = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID.' });
    }

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }
    if (String(booking.userId) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (booking.bookingStatus !== 'CONFIRMED' || booking.paymentStatus !== 'PAID') {
      return res.status(400).json({
        success: false,
        message: 'QR ticket is only available for confirmed & paid bookings.',
      });
    }

    if (!booking.qrToken) {
      booking.qrToken = createQrToken(booking._id);
      await booking.save();
    }

    const qrDataUrl = await generateQrDataUrl(booking.qrToken);

    res.status(200).json({
      success: true,
      bookingReference: booking.bookingReference,
      qrToken: booking.qrToken,
      qrDataUrl,
      ticketUsed: booking.ticketUsed,
      ticketUsedAt: booking.ticketUsedAt,
    });
  } catch (error) {
    next(error);
  }
};

export const downloadBookingTicketPdf = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID.' });
    }

    const booking = await Booking.findById(id).populate({
      path: 'showId',
      populate: [
        { path: 'movieId', select: 'title posterUrl' },
        { path: 'theatreId', select: 'name address' },
        { path: 'screenId', select: 'name' },
      ],
    });

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }
    if (String(booking.userId) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (booking.bookingStatus !== 'CONFIRMED' || booking.paymentStatus !== 'PAID') {
      return res.status(400).json({
        success: false,
        message: 'PDF ticket download is only available for confirmed & paid bookings.',
      });
    }

    if (!booking.qrToken) {
      booking.qrToken = createQrToken(booking._id);
      await booking.save();
    }

    const pdfBuffer = await generateTicketPdfBuffer(booking);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="IMovies-Ticket-${booking.bookingReference}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
};
