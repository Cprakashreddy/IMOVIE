import { Router } from 'express';
import { protect, authorizeRoles } from '../middleware/authMiddleware.js';
import {
  getAdminOverview,
  getAdminMovies,
  updateAdminMovie,
  toggleAdminMovie,
  createAdminCity,
  toggleAdminCity,
  createAdminTheatre,
  getTheatreScreens,
  addTheatreScreen,
  getAdminShows,
  createAdminShow,
  getAdminBookings,
  verifyAdminTicket,
  getAdminTheatreRequests,
  approveTheatreRequest,
  rejectTheatreRequest,
} from '../controllers/adminController.js';

const router = Router();

router.use(protect, authorizeRoles('admin'));

router.get('/overview', getAdminOverview);

router.get('/movies', getAdminMovies);
router.put('/movies/:id', updateAdminMovie);
router.patch('/movies/:id/toggle', toggleAdminMovie);

router.post('/cities', createAdminCity);
router.patch('/cities/:id/toggle', toggleAdminCity);

router.post('/theatres', createAdminTheatre);
router.get('/theatres/:id/screens', getTheatreScreens);
router.post('/theatres/:id/screens', addTheatreScreen);

router.get('/shows', getAdminShows);
router.post('/shows', createAdminShow);

router.get('/bookings', getAdminBookings);
router.post('/tickets/verify', verifyAdminTicket);

router.get('/theatre-requests', getAdminTheatreRequests);
router.post('/theatre-requests/:id/approve', approveTheatreRequest);
router.post('/theatre-requests/:id/reject', rejectTheatreRequest);

export default router;
