import { Router } from 'express';
import { getShows, getShowById } from '../controllers/showController.js';
import { verifyToken } from '../utils/jwt.js';
import User from '../models/User.js';

const router = Router();

// Optional auth middleware so getShowById can flag seats locked by the current user
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const decoded = verifyToken(authHeader.split(' ')[1]);
      req.user = await User.findById(decoded.userId);
    }
  } catch {
    // Ignore invalid/expired token for public seat map viewing
  }
  next();
};

router.get('/', getShows);
router.get('/:id', optionalAuth, getShowById);

export default router;
