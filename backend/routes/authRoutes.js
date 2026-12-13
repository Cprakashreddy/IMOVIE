import { Router } from 'express';
import {
  register,
  verifyOtp,
  resendOtp,
  login,
  firebaseLogin,
  getMe,
  updatePreferredCity,
} from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/register', register);
router.post('/verify-otp', verifyOtp);
router.post('/resend-otp', resendOtp);
router.post('/login', login);
router.post('/firebase-login', firebaseLogin);
router.get('/me', protect, getMe);
router.patch('/me/city', protect, updatePreferredCity);

export default router;
