import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, Film, ArrowRight } from 'lucide-react';
import api from '../services/api';
import { useLocation } from '../context/LocationContext';
import { useSocket } from '../context/SocketContext';

export const BookingsPage = () => {
  const { selectedCity } = useLocation();
  const { subscribe, reconnectTick } = useSocket();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadBookings = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/bookings/my');
      setBookings(data.bookings || []);
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings, reconnectTick]);

  useEffect(() => {
    return subscribe(['booking:updated', 'payment:updated'], loadBookings);
  }, [subscribe, loadBookings]);

  return (
    <div className="container section" style={{ maxWidth: 920 }}>
      <h1 className="section-title" style={{ marginBottom: 22 }}>
        <Ticket size={24} style={{ color: 'var(--accent-crimson)' }} />
        <span>My Bookings</span>
      </h1>

      {loading ? (
        <div className="state-box">
          <div className="spinner" />
          <p>Loading your booking history...</p>
        </div>
      ) : error ? (
        <div className="alert alert-error">{error}</div>
      ) : bookings.length === 0 ? (
        <div className="state-box">
          <Film size={36} style={{ margin: '0 auto 12px', color: 'var(--text-muted)' }} />
          <h3 style={{ marginBottom: 8, color: 'var(--text-primary)' }}>No Bookings Yet</h3>
          <p style={{ maxWidth: 460, margin: '0 auto 20px' }}>
            Your confirmed movie tickets, pending reservations, and refund records will appear here.
          </p>
          <Link to="/" className="btn btn-primary">
            Explore Movies in {selectedCity?.name || 'Your City'}
          </Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          {bookings.map((b) => (
            <div
              key={b._id}
              className="card"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 16,
              }}
            >
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  <span className="tag">{b.bookingReference}</span>
                  <span
                    className={`tag ${
                      b.bookingStatus === 'CONFIRMED'
                        ? 'tag-distance'
                        : b.bookingStatus === 'PENDING'
                          ? 'tag-demo'
                          : ''
                    }`}
                  >
                    {b.bookingStatus}
                  </span>
                  <span className="tag">Payment: {b.paymentStatus}</span>
                </div>

                <h3 style={{ fontSize: '1.15rem', marginBottom: 4 }}>
                  {b.showId?.movieId?.title || 'Movie'}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  {b.showId?.theatreId?.name} • {b.showId?.showDate} at {b.showId?.startTime}
                </p>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: 4 }}>
                  Seats: {b.seats.map((s) => s.seatNumber).join(', ')} • Total: ₹{b.totalAmount}
                </p>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                {b.bookingStatus === 'PENDING' && (
                  <Link to={`/bookings/summary/${b._id}`} className="btn btn-primary">
                    Complete Payment
                  </Link>
                )}
                <Link to={`/bookings/${b._id}`} className="btn btn-secondary">
                  Details <ArrowRight size={15} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
