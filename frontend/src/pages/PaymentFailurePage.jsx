import { useParams, useLocation, Link } from 'react-router-dom';
import { XCircle, RotateCcw } from 'lucide-react';

export const PaymentFailurePage = () => {
  const { bookingId } = useParams();
  const location = useLocation();
  const reason =
    location.state?.reason ||
    'The payment could not be verified or was cancelled. Any locked seats have been released.';

  return (
    <div className="container section" style={{ maxWidth: 620 }}>
      <div className="card" style={{ textAlign: 'center', padding: 36 }}>
        <XCircle size={54} style={{ color: 'var(--accent-crimson)', margin: '0 auto 14px' }} />
        <h1 style={{ fontSize: '1.8rem', marginBottom: 8 }}>Payment Not Completed</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 22 }}>{reason}</p>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to={`/bookings/${bookingId}`} className="btn btn-secondary">
            <RotateCcw size={16} /> View Booking Status
          </Link>
          <Link to="/" className="btn btn-primary">
            Browse Movies
          </Link>
        </div>
      </div>
    </div>
  );
};
