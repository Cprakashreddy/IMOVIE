import { Router } from 'express';
import {
  createOrder,
  verifyPayment,
  confirmUpiPayment,
  reportPaymentFailure,
} from '../controllers/paymentController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/create-order', protect, createOrder);
router.post('/verify', protect, verifyPayment);
router.post('/confirm-upi', protect, confirmUpiPayment);
router.post('/failure', protect, reportPaymentFailure);

export default router;
