import { Router } from 'express';
import multer from 'multer';
import { getMovies, getMovieById, createMovie } from '../controllers/movieController.js';
import { protect, authorizeRoles } from '../middleware/authMiddleware.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.get('/', getMovies);
router.get('/:id', getMovieById);
router.post('/', protect, authorizeRoles('admin'), upload.single('poster'), createMovie);

export default router;
