import { Server } from 'socket.io';
import mongoose from 'mongoose';
import { verifyToken } from '../utils/jwt.js';
import User from '../models/User.js';

let ioInstance = null;
const activeStreams = [];

const sanitizeLockedSeats = (lockedSeats = []) => {
  const now = Date.now();
  return lockedSeats
    .filter((l) => l.lockedUntil && new Date(l.lockedUntil).getTime() > now)
    .map((l) => ({
      seatNumber: l.seatNumber,
      lockedUntil: l.lockedUntil,
    }));
};

export const getIO = () => ioInstance;

export const initRealtime = (httpServer, allowedOrigins = ['http://localhost:5173']) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ''))) {
          return callback(null, true);
        }
        return callback(new Error(`Socket CORS blocked for origin: ${origin}`));
      },
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 25000,
  });

  // Optional JWT authentication middleware — restricts private rooms to authorized users
  ioInstance.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (token) {
        const decoded = verifyToken(token);
        const user = await User.findById(decoded.userId).select('_id role');
        if (user) {
          socket.user = {
            userId: String(user._id),
            role: user.role,
          };
        }
      }
    } catch {
      // Invalid or expired token: allow public catalog access only (no private rooms)
      socket.user = null;
    }
    next();
  });

  ioInstance.on('connection', (socket) => {
    // Public catalog room for movies, cities, theatres, and show schedules
    socket.join('catalog');

    if (socket.user?.userId) {
      socket.join(`user:${socket.user.userId}`);
    }
    if (socket.user?.role === 'admin') {
      socket.join('admin');
    }

    socket.on('show:join', (showId) => {
      if (showId && mongoose.Types.ObjectId.isValid(showId)) {
        socket.join(`show:${showId}`);
      }
    });

    socket.on('show:leave', (showId) => {
      if (showId && mongoose.Types.ObjectId.isValid(showId)) {
        socket.leave(`show:${showId}`);
      }
    });
  });

  startMongoChangeStreams();
  return ioInstance;
};

const watchCollection = (collectionName, handler) => {
  try {
    const collection = mongoose.connection.db.collection(collectionName);
    const stream = collection.watch([], { fullDocument: 'updateLookup' });

    stream.on('change', (change) => {
      try {
        handler(change);
      } catch (err) {
        console.error(`Change stream handler error (${collectionName}):`, err.message);
      }
    });

    stream.on('error', (err) => {
      // Standalone MongoDB (non-replica set) does not support Change Streams (code 40573)
      if (err.code === 40573 || err.codeName === 'Location40573') {
        console.log(`Change Streams disabled for ${collectionName} (standalone MongoDB).`);
        stream.close().catch(() => {});
        return;
      }
      console.error(`Change stream error (${collectionName}):`, err.message);
    });

    activeStreams.push(stream);
  } catch (err) {
    console.warn(`Could not watch collection ${collectionName}:`, err.message);
  }
};

export const startMongoChangeStreams = () => {
  if (!ioInstance || !mongoose.connection.db) return;

  watchCollection('movies', (change) => {
    const id = change.documentKey?._id ? String(change.documentKey._id) : null;
    ioInstance.to('catalog').emit('catalog:movies_updated', {
      action: change.operationType,
      movieId: id,
    });
    ioInstance.to('admin').emit('admin:sync', { resource: 'movies', id });
  });

  watchCollection('cities', (change) => {
    const id = change.documentKey?._id ? String(change.documentKey._id) : null;
    ioInstance.to('catalog').emit('catalog:cities_updated', {
      action: change.operationType,
      cityId: id,
    });
    ioInstance.to('admin').emit('admin:sync', { resource: 'cities', id });
  });

  watchCollection('theatres', (change) => {
    const id = change.documentKey?._id ? String(change.documentKey._id) : null;
    ioInstance.to('catalog').emit('catalog:theatres_updated', {
      action: change.operationType,
      theatreId: id,
    });
    ioInstance.to('admin').emit('admin:sync', { resource: 'theatres', id });
  });

  watchCollection('screens', (change) => {
    const id = change.documentKey?._id ? String(change.documentKey._id) : null;
    ioInstance.to('catalog').emit('catalog:shows_updated', {
      action: change.operationType,
      screenId: id,
    });
    ioInstance.to('admin').emit('admin:sync', { resource: 'theatres', id });
  });

  watchCollection('shows', (change) => {
    const id = change.documentKey?._id ? String(change.documentKey._id) : null;
    const doc = change.fullDocument;

    ioInstance.to('catalog').emit('catalog:shows_updated', {
      action: change.operationType,
      showId: id,
      movieId: doc?.movieId ? String(doc.movieId) : null,
      cityId: doc?.cityId ? String(doc.cityId) : null,
    });

    if (id && doc) {
      ioInstance.to(`show:${id}`).emit('show:seats_updated', {
        showId: id,
        bookedSeats: doc.bookedSeats || [],
        lockedSeats: sanitizeLockedSeats(doc.lockedSeats || []),
      });
    }

    ioInstance.to('admin').emit('admin:sync', { resource: 'shows', id });
  });

  watchCollection('bookings', (change) => {
    const id = change.documentKey?._id ? String(change.documentKey._id) : null;
    const doc = change.fullDocument;

    if (doc?.userId) {
      ioInstance.to(`user:${String(doc.userId)}`).emit('booking:updated', {
        bookingId: id,
        bookingStatus: doc.bookingStatus,
        paymentStatus: doc.paymentStatus,
      });
    }
    ioInstance.to('admin').emit('admin:sync', { resource: 'bookings', id });
  });

  watchCollection('payments', (change) => {
    const id = change.documentKey?._id ? String(change.documentKey._id) : null;
    const doc = change.fullDocument;

    if (doc?.userId) {
      ioInstance.to(`user:${String(doc.userId)}`).emit('payment:updated', {
        paymentId: id,
        bookingId: doc.bookingId ? String(doc.bookingId) : null,
        status: doc.status,
      });
    }
    ioInstance.to('admin').emit('admin:sync', { resource: 'payments', id });
  });

  watchCollection('users', (change) => {
    const id = change.documentKey?._id ? String(change.documentKey._id) : null;
    ioInstance.to('admin').emit('admin:sync', { resource: 'users', id });
  });

  watchCollection('theatrerequests', (change) => {
    const id = change.documentKey?._id ? String(change.documentKey._id) : null;
    const doc = change.fullDocument;
    if (doc?.ownerId) {
      ioInstance.to(`user:${String(doc.ownerId)}`).emit('owner:request_updated', {
        requestId: id,
        status: doc.status,
      });
    }
    ioInstance.to('admin').emit('admin:sync', { resource: 'requests', id });
  });

  console.log('MongoDB Change Streams active for real-time synchronization.');
};
