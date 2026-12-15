import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { QrCode, Clock, Ticket, ShieldCheck, ArrowLeft, CheckCircle2, X } from 'lucide-react';
import api from '../services/api';
import upiQrImage from '../assets/upi-qr.jpg';

export const BookingSummaryPage = () => {
  const { bookingId } = useParams();
  const navigate = useNavigate();

  const [booking, setBooking] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [error, setError] = useState(null);

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [paymentRef, setPaymentRef] = useState(null);

  useEffect(() => {
    const fetchBooking = async () => {
      try {
        setLoading(true);
        const { data } = await api.get(`/bookings/${bookingId}`);
        setBooking(data.booking);
        if (data.payment?.paymentReference) {
          setPaymentRef(data.payment.paymentReference);
        }
        if (data.booking?.lockExpiresAt) {
          const diff = Math.max(
            0,
            Math.floor((new Date(data.booking.lockExpiresAt).getTime() - Date.now()) / 1000)
          );
          setSecondsLeft(diff);
        }
      } catch (err) {
        setError(err.friendlyMessage || 'Failed to load booking summary.');
      } finally {
        setLoading(false);
      }
    };
    fetchBooking();
  }, [bookingId]);

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const handleOpenUpiQr = async () => {
    setError(null);
    setPaying(true);

    try {
      const { data } = await api.post('/payments/create-order', { bookingId });
      setPaymentRef(data.payment.paymentReference);
      setQrModalOpen(true);
    } catch (err) {
      setError(err.friendlyMessage || 'Unable to initiate UPI payment.');
    } finally {
      setPaying(false);
    }
  };

  const handleConfirmPayment = async () => {
    setError(null);
    setSubmittingUtr(true);

    try {
      await api.post('/payments/confirm-upi', {
        bookingId,
        paymentReference: paymentRef,
      });
      setQrModalOpen(false);
      navigate(`/payment/success/${bookingId}`, { replace: true });
    } catch (err) {
      setError(err.friendlyMessage || 'Could not confirm payment. Please try again.');
    } finally {
      setSubmittingUtr(false);
    }
  };

  const handleCancelPayment = async () => {
    try {
      await api.post('/payments/cancel', {
        bookingId,
        reason: 'Cancelled by user before UTR submission.',
      });
    } catch {
      // ignore
    }
    setQrModalOpen(false);
    navigate(`/payment/failure/${bookingId}`, {
      replace: true,
      state: { reason: 'Payment cancelled before completion. Reserved seats were released.' },
    });
  };

  if (loading) {
    return (
      <div className="container section">
        <div className="state-box">
          <div className="spinner" />
          <p>Preparing your booking summary...</p>
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="container section">
        <div className="alert alert-error">{error || 'Booking not found.'}</div>
        <Link to="/" className="btn btn-secondary">
          <ArrowLeft size={16} /> Back to Home
        </Link>
      </div>
    );
  }

  const ticketSubtotal = booking.seats.reduce((s, item) => s + item.price, 0);
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="container section" style={{ maxWidth: 740 }}>
      <h1 className="section-title" style={{ marginBottom: 18 }}>
        <Ticket size={24} style={{ color: 'var(--accent-crimson)' }} />
        <span>Booking Summary</span>
      </h1>

      {booking.bookingStatus === 'PENDING' && booking.paymentStatus === 'PENDING' && (
        <div className={`alert ${secondsLeft > 0 ? 'alert-info' : 'alert-error'}`}>
          <Clock size={18} />
          <span>
            {secondsLeft > 0
              ? `Seats locked for ${mins}:${secs}. Scan the UPI QR and submit your UTR before the timer expires.`
              : 'Your seat lock has expired. Please select seats again.'}
          </span>
        </div>
      )}

      {booking.paymentStatus === 'UNDER_VERIFICATION' && (
        <div className="alert alert-info">
          <Clock size={18} />
          <span>
            Your UTR has been submitted and is <strong>Under Admin Verification</strong>.{' '}
            <Link to={`/bookings/${bookingId}`} style={{ textDecoration: 'underline', fontWeight: 700 }}>
              View Booking Status
            </Link>
          </span>
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ display: 'grid', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <span className="tag" style={{ marginBottom: 8 }}>Ref: {booking.bookingReference}</span>
            <h2 style={{ fontSize: '1.4rem' }}>{booking.showId?.movieId?.title}</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              {booking.showId?.theatreId?.name} • {booking.showId?.screenId?.name}
            </p>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: 4 }}>
              {booking.showId?.showDate} at <strong>{booking.showId?.startTime}</strong>
            </p>
          </div>

          <span className="tag tag-demo">{booking.paymentStatus}</span>
        </div>

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14 }}>
          <h3 style={{ fontSize: '0.95rem', marginBottom: 10, color: 'var(--text-secondary)' }}>
            Selected Seats ({booking.seats.length})
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {booking.seats.map((s) => (
              <span key={s.seatNumber} className="tag">
                {s.seatNumber} ({s.category}) — ₹{s.price}
              </span>
            ))}
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14, display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
            <span>Tickets Subtotal</span>
            <span>₹{ticketSubtotal}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
            <span>Convenience Fee (5%)</span>
            <span>₹{booking.convenienceFee}</span>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '1.25rem',
              fontWeight: 800,
              paddingTop: 8,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <span>Total Payable (Backend Verified)</span>
            <span>₹{booking.totalAmount}</span>
          </div>
        </div>

        <div className="alert alert-info" style={{ marginBottom: 0 }}>
          <ShieldCheck size={16} />
          <span>
            Pay via PhonePe / UPI QR and submit your UTR number. Tickets are issued after Admin
            verifies the received transaction.
          </span>
        </div>

        {booking.bookingStatus === 'PENDING' && booking.paymentStatus === 'PENDING' && secondsLeft > 0 ? (
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%', padding: '13px 20px', fontSize: '1rem' }}
            disabled={paying}
            onClick={handleOpenUpiQr}
          >
            <QrCode size={18} />
            {paying ? 'Generating Payment QR...' : `Pay ₹${booking.totalAmount} via UPI QR`}
          </button>
        ) : booking.paymentStatus === 'UNDER_VERIFICATION' ? (
          <Link to={`/bookings/${bookingId}`} className="btn btn-primary" style={{ width: '100%' }}>
            View Verification Status
          </Link>
        ) : (
          <Link to={`/shows/${booking.showId?._id}/seats`} className="btn btn-secondary">
            Select Seats Again
          </Link>
        )}
      </div>

      {/* UPI QR Checkout Modal */}
      {qrModalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="UPI QR Payment">
          <div className="modal-panel" style={{ maxWidth: 440, textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Scan & Pay ₹{booking.totalAmount}</h2>
              <button type="button" className="btn btn-ghost" onClick={handleCancelPayment} aria-label="Close payment modal">
                <X size={20} />
              </button>
            </div>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', marginBottom: 14 }}>
              Scan this PhonePe QR code and pay <strong>exact ₹{booking.totalAmount}</strong>.
              <br />
              Time remaining: <strong>{mins}:{secs}</strong>
            </p>

            <div
              style={{
                background: '#0b0b0d',
                padding: 12,
                borderRadius: 14,
                border: '1px solid var(--border-subtle)',
                display: 'inline-block',
                marginBottom: 14,
              }}
            >
              <img
                src={upiQrImage}
                alt="PhonePe UPI QR Code"
                style={{ width: 240, height: 240, objectFit: 'contain', borderRadius: 8 }}
              />
            </div>

            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 14 }}>
              Payment Ref: <strong>{paymentRef}</strong> • Booking: <strong>{booking.bookingReference}</strong>
            </div>

            {error && <div className="alert alert-error" style={{ textAlign: 'left' }}>{error}</div>}

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', marginBottom: 10 }}
              onClick={handleConfirmPayment}
              disabled={submittingUtr}
            >
              <CheckCircle2 size={17} />
              {submittingUtr ? 'Confirming Booking...' : 'I Have Completed Payment'}
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%', color: '#ff8a90' }}
              onClick={handleCancelPayment}
              disabled={submittingUtr}
            >
              Cancel Payment & Release Seats
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
