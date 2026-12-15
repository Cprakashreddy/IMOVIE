import { Router } from 'express';
import {
  getCities,
  getCityById,
  resolveCity,
  reverseGeocodeCity,
} from '../controllers/cityController.js';

const router = Router();

router.get('/', getCities);
router.get('/reverse', reverseGeocodeCity);
router.post('/resolve', resolveCity);
router.get('/:id', getCityById);

export default router;
