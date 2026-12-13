import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CheckCircle2, Ticket } from 'lucide-react';
import api from '../services/api';

export const PaymentSuccessPage = () => {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);

  useEffect(() => {
    api
      .get(`/bookings/${bookingId}`)
      .then((res) => setBooking(res.data.booking))
      .catch(() => {});
  }, [bookingId]);

  return (
    <div className="container section" style={{ maxWidth: 620 }}>
      <div className="card" style={{ textAlign: 'center', padding: 36 }}>
        <CheckCircle2 size={54} style={{ color: 'var(--accent-emerald)', margin: '0 auto 14px' }} />
        <h1 style={{ fontSize: '1.8rem', marginBottom: 8 }}>Booking Confirmed!</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
          Your Razorpay payment was verified and your seats are confirmed.
        </p>

        {booking && (
          <div className="state-box" style={{ textAlign: 'left', padding: 18, marginBottom: 22 }}>
            <p><strong>Reference:</strong> {booking.bookingReference}</p>
            <p><strong>Movie:</strong> {booking.showId?.movieId?.title}</p>
            <p><strong>Theatre:</strong> {booking.showId?.theatreId?.name}</p>
            <p><strong>Seats:</strong> {booking.seats.map((s) => s.seatNumber).join(', ')}</p>
            <p><strong>Amount Paid:</strong> ₹{booking.totalAmount}</p>
          </div>
        )}

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to={`/bookings/${bookingId}`} className="btn btn-primary">
            <Ticket size={16} /> View Ticket Details
          </Link>
          <Link to="/bookings" className="btn btn-secondary">
            My Bookings
          </Link>
        </div>
      </div>
    </div>
  );
};
