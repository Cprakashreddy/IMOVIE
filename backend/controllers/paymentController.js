import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import {
  createRazorpayOrder,
  isRazorpayConfigured,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from '../services/razorpayService.js';
import {
  confirmBookingAndBookSeats,
  releaseBookingLocks,
  releaseExpiredLocks,
} from '../services/seatLockService.js';

export const createOrder = async (req, res, next) => {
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
      await releaseBookingLocks(booking, { bookingStatus: 'EXPIRED', paymentStatus: 'FAILED' });
      return res.status(410).json({
        success: false,
        message: 'Your seat reservation has expired. Please select seats again.',
      });
    }

    // Never trust frontend amounts — always compute paise from backend Booking.totalAmount
    const amountInPaise = Math.round(booking.totalAmount * 100);

    // Idempotency: reuse existing CREATED order for this pending booking
    const existingPayment = await Payment.findOne({
      bookingId: booking._id,
      status: 'CREATED',
    });

    if (existingPayment) {
      return res.status(200).json({
        success: true,
        order: {
          id: existingPayment.razorpayOrderId,
          amount: existingPayment.amountInPaise,
          currency: existingPayment.currency,
        },
        keyId: process.env.RAZORPAY_KEY_ID,
        bookingId: booking._id,
        bookingReference: booking.bookingReference,
      });
    }

    if (!isRazorpayConfigured()) {
      const localOrderId = `order_upi_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await Payment.create({
        bookingId: booking._id,
        userId: req.user._id,
        razorpayOrderId: localOrderId,
        amountInPaise,
        amountInInr: booking.totalAmount,
        currency: 'INR',
        status: 'CREATED',
      });

      return res.status(201).json({
        success: true,
        paymentMode: 'upi_qr',
        order: {
          id: localOrderId,
          amount: amountInPaise,
          currency: 'INR',
        },
        bookingId: booking._id,
        bookingReference: booking.bookingReference,
      });
    }

    const rzpOrder = await createRazorpayOrder({
      amountInPaise,
      receipt: booking.bookingReference,
      notes: {
        bookingId: String(booking._id),
        userId: String(req.user._id),
      },
    });

    await Payment.create({
      bookingId: booking._id,
      userId: req.user._id,
      razorpayOrderId: rzpOrder.id,
      amountInPaise,
      amountInInr: booking.totalAmount,
      currency: rzpOrder.currency || 'INR',
      status: 'CREATED',
    });

    res.status(201).json({
      success: true,
      order: {
        id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
      },
      keyId: process.env.RAZORPAY_KEY_ID,
      bookingId: booking._id,
      bookingReference: booking.bookingReference,
    });
  } catch (error) {
    next(error);
  }
};

export const verifyPayment = async (req, res, next) => {
  try {
    const {
      bookingId,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    } = req.body;

    if (!bookingId || !orderId || !paymentId || !signature) {
      return res.status(400).json({
        success: false,
        message: 'bookingId, razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
      });
    }

    const payment = await Payment.findOne({ razorpayOrderId: orderId, bookingId });
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment order record not found.' });
    }

    if (String(payment.userId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    // Prevent duplicate payment processing
    if (payment.status === 'CAPTURED' && booking.bookingStatus === 'CONFIRMED') {
      return res.status(200).json({
        success: true,
        message: 'Payment already verified and booking confirmed.',
        booking,
      });
    }

    const isValid = verifyPaymentSignature({ orderId, paymentId, signature });
    if (!isValid) {
      payment.status = 'FAILED';
      payment.failureReason = 'Invalid Razorpay HMAC SHA256 signature';
      await payment.save();

      await releaseBookingLocks(booking, {
        bookingStatus: 'CANCELLED',
        paymentStatus: 'FAILED',
      });

      return res.status(400).json({
        success: false,
        message: 'Payment signature verification failed. Seats have been released.',
      });
    }

    payment.razorpayPaymentId = paymentId;
    payment.razorpaySignature = signature;
    payment.status = 'CAPTURED';
    await payment.save();

    await confirmBookingAndBookSeats(booking);

    res.status(200).json({
      success: true,
      message: 'Payment verified and booking confirmed.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const confirmUpiPayment = async (req, res, next) => {
  try {
    const { bookingId, orderId, utrNumber } = req.body;
    if (!bookingId || !orderId) {
      return res.status(400).json({
        success: false,
        message: 'bookingId and orderId are required.',
      });
    }

    const payment = await Payment.findOne({ razorpayOrderId: orderId, bookingId });
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment order not found.' });
    }

    if (String(payment.userId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    if (payment.status === 'CAPTURED' && booking.bookingStatus === 'CONFIRMED') {
      return res.status(200).json({
        success: true,
        message: 'UPI payment already confirmed.',
        booking,
      });
    }

    if (booking.bookingStatus !== 'PENDING' || booking.lockExpiresAt.getTime() <= Date.now()) {
      await releaseBookingLocks(booking, { bookingStatus: 'EXPIRED', paymentStatus: 'FAILED' });
      return res.status(410).json({
        success: false,
        message: 'Reservation expired before UPI confirmation. Please select seats again.',
      });
    }

    const cleanUtr = utrNumber ? String(utrNumber).trim() : '';
    if (cleanUtr && cleanUtr.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'UTR / Transaction reference must be at least 6 characters.',
      });
    }

    payment.razorpayPaymentId = cleanUtr || `UPI_${Date.now()}`;
    payment.status = 'CAPTURED';
    await payment.save();

    await confirmBookingAndBookSeats(booking);

    res.status(200).json({
      success: true,
      message: 'UPI payment confirmed and seats booked.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const reportPaymentFailure = async (req, res, next) => {
  try {
    const { bookingId, razorpay_order_id: orderId, reason } = req.body;
    if (!bookingId || !mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: 'Valid bookingId is required.' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking || String(booking.userId) !== String(req.user._id)) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    if (orderId) {
      await Payment.updateOne(
        { razorpayOrderId: orderId, bookingId: booking._id, status: 'CREATED' },
        { $set: { status: 'FAILED', failureReason: reason || 'Payment cancelled or failed by user' } }
      );
    }

    await releaseBookingLocks(booking, {
      bookingStatus: 'CANCELLED',
      paymentStatus: 'FAILED',
    });

    res.status(200).json({
      success: true,
      message: 'Payment failure recorded and reserved seats released.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};

export const handleWebhook = async (req, res, next) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.body; // Buffer from express.raw()

    if (!verifyWebhookSignature(rawBody, signature)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid Razorpay webhook signature.',
      });
    }

    const payload = JSON.parse(rawBody.toString('utf8'));
    const event = payload.event;
    const paymentEntity = payload.payload?.payment?.entity;
    const refundEntity = payload.payload?.refund?.entity;
    const orderId = paymentEntity?.order_id;
    const paymentId = paymentEntity?.id || refundEntity?.payment_id;
    const eventId = req.headers['x-razorpay-event-id'] || `${event}:${paymentId || orderId}`;

    let payment = null;
    if (orderId) {
      payment = await Payment.findOne({ razorpayOrderId: orderId });
    } else if (paymentId) {
      payment = await Payment.findOne({ razorpayPaymentId: paymentId });
    }

    if (!payment) {
      return res.status(200).json({ status: 'ignored_unknown_order' });
    }

    // Idempotent duplicate webhook check
    const alreadyProcessed = payment.webhookEvents.some((e) => e.eventId === eventId);
    if (alreadyProcessed) {
      return res.status(200).json({ status: 'duplicate_ignored' });
    }

    payment.webhookEvents.push({ eventId, event });

    const booking = await Booking.findById(payment.bookingId);

    if (event === 'payment.captured') {
      if (payment.status !== 'CAPTURED') {
        payment.status = 'CAPTURED';
        payment.razorpayPaymentId = paymentId;
      }
      if (booking && booking.bookingStatus !== 'CONFIRMED') {
        await confirmBookingAndBookSeats(booking);
      }
    } else if (event === 'payment.failed') {
      if (payment.status !== 'CAPTURED') {
        payment.status = 'FAILED';
        payment.failureReason = paymentEntity?.error_description || 'Webhook: payment.failed';
        if (booking && booking.bookingStatus === 'PENDING') {
          await releaseBookingLocks(booking, {
            bookingStatus: 'CANCELLED',
            paymentStatus: 'FAILED',
          });
        }
      }
    } else if (event === 'refund.processed') {
      payment.status = 'REFUNDED';
      payment.refundId = refundEntity?.id || payment.refundId;
      if (booking) {
        booking.paymentStatus = 'REFUNDED';
        booking.refundStatus = 'PROCESSED';
        booking.refundId = refundEntity?.id || booking.refundId;
        await booking.save();
      }
    }

    await payment.save();
    res.status(200).json({ status: 'processed' });
  } catch (error) {
    next(error);
  }
};
