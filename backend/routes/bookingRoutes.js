import { Router } from 'express';
import {
  lockSeats,
  getMyBookings,
  getBookingById,
  cancelBooking,
  getBookingTicketQr,
  downloadBookingTicketPdf,
} from '../controllers/bookingController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/lock', protect, lockSeats);
router.get('/my', protect, getMyBookings);
router.get('/:id', protect, getBookingById);
router.get('/:id/ticket/qr', protect, getBookingTicketQr);
router.get('/:id/ticket/pdf', protect, downloadBookingTicketPdf);
router.post('/:id/cancel', protect, cancelBooking);

export default router;
