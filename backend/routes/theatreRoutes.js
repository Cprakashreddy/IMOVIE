import { Router } from 'express';
import {
  getTheatresByCity,
  getNearbyTheatres,
  discoverTheatres,
} from '../controllers/theatreController.js';

const router = Router();

router.get('/discover', discoverTheatres);
router.get('/nearby', getNearbyTheatres);
router.get('/', getTheatresByCity);

export default router;
