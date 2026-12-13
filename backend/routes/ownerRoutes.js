import { Router } from 'express';
import { protect, authorizeRoles } from '../middleware/authMiddleware.js';
import { getOwnerDashboard, createTheatreRequest } from '../controllers/ownerController.js';

const router = Router();

router.use(protect, authorizeRoles('owner', 'admin'));

router.get('/dashboard', getOwnerDashboard);
router.post('/requests', createTheatreRequest);

export default router;
