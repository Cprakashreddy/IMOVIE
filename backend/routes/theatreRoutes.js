import { Router } from 'express';
import { getTheatresByCity, getNearbyTheatres } from '../controllers/theatreController.js';

const router = Router();

router.get('/nearby', getNearbyTheatres);
router.get('/', getTheatresByCity);

export default router;
