import { Router } from 'express';
import {
  createUpiOrder,
  submitUpiUtr,
  confirmDirectUpiPayment,
  cancelPendingPayment,
} from '../controllers/paymentController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/create-order', protect, createUpiOrder);
router.post('/submit-utr', protect, submitUpiUtr);
router.post('/confirm-upi', protect, confirmDirectUpiPayment);
router.post('/cancel', protect, cancelPendingPayment);

export default router;
