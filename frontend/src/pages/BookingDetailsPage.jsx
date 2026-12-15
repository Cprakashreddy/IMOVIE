import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Ticket, XCircle, Download, QrCode } from 'lucide-react';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';

export const BookingDetailsPage = () => {
  const { id } = useParams();
  const { subscribe, reconnectTick } = useSocket();
  const [booking, setBooking] = useState(null);
  const [payment, setPayment] = useState(null);
  const [ticketQr, setTicketQr] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get(`/bookings/${id}`);
      setBooking(data.booking);
      setPayment(data.payment);

      if (
        data.booking?.bookingStatus === 'CONFIRMED' &&
        ['VERIFIED', 'PAID'].includes(data.booking?.paymentStatus)
      ) {
        const qrRes = await api.get(`/bookings/${id}/ticket/qr`);
        setTicketQr(qrRes.data);
      } else {
        setTicketQr(null);
      }
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to load booking details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load, reconnectTick]);

  useEffect(() => {
    return subscribe(['booking:updated', 'payment:updated'], (payload) => {
      if (!payload?.bookingId || payload.bookingId === id) {
        load();
      }
    });
  }, [subscribe, id, load]);

  const handleDownloadPdf = async () => {
    try {
      setDownloading(true);
      const res = await api.get(`/bookings/${id}/ticket/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `IMovies-Ticket-${booking.bookingReference}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to download PDF ticket.');
    } finally {
      setDownloading(false);
    }
  };

  const handleCancel = async () => {
    setError(null);
    setSuccessMsg(null);
    setCancelling(true);
    try {
      const { data } = await api.post(`/bookings/${id}/cancel`);
      setBooking((prev) => ({
        ...prev,
        bookingStatus: data.booking.bookingStatus,
        paymentStatus: data.booking.paymentStatus,
        refundId: data.booking.refundId,
        refundStatus: data.booking.refundStatus,
      }));
      setTicketQr(null);
      setSuccessMsg(data.message);
    } catch (err) {
      setError(err.friendlyMessage || 'Cancellation failed.');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="container section">
        <div className="state-box">
          <div className="spinner" />
          <p>Loading ticket details...</p>
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="container section">
        <div className="alert alert-error">{error || 'Booking not found.'}</div>
        <Link to="/bookings" className="btn btn-secondary">
          <ArrowLeft size={16} /> Back to Bookings
        </Link>
      </div>
    );
  }

  return (
    <div className="container section" style={{ maxWidth: 780 }}>
      <Link to="/bookings" className="btn btn-ghost" style={{ paddingLeft: 0, marginBottom: 14 }}>
        <ArrowLeft size={16} /> Back to My Bookings
      </Link>

      {error && <div className="alert alert-error">{error}</div>}
      {successMsg && <div className="alert alert-success">{successMsg}</div>}

      <div className="card" style={{ display: 'grid', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <span className="tag" style={{ marginBottom: 8 }}>
              <Ticket size={13} /> {booking.bookingReference}
            </span>
            <h1 style={{ fontSize: '1.6rem' }}>{booking.showId?.movieId?.title}</h1>
            <p style={{ color: 'var(--text-secondary)' }}>
              {booking.showId?.theatreId?.name} • {booking.showId?.screenId?.name}
            </p>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              {booking.showId?.showDate} at {booking.showId?.startTime}
            </p>
          </div>

          <div style={{ textAlign: 'right' }}>
            <span
              className={`tag ${
                booking.bookingStatus === 'CONFIRMED' ? 'tag-distance' : 'tag-demo'
              }`}
            >
              {booking.bookingStatus}
            </span>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: 8 }}>
              ₹{booking.totalAmount}
            </div>
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14 }}>
          <h3 style={{ fontSize: '0.95rem', marginBottom: 8, color: 'var(--text-secondary)' }}>
            Seats
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {booking.seats.map((s) => (
              <span key={s.seatNumber} className="tag">
                {s.seatNumber} ({s.category}) — ₹{s.price}
              </span>
            ))}
          </div>
        </div>

        {ticketQr && (
          <div
            style={{
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: 16,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 20,
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <img
                src={ticketQr.qrDataUrl}
                alt="Entry QR Code"
                style={{ width: 120, height: 120, borderRadius: 10, background: '#fff', padding: 6 }}
              />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
                  <QrCode size={16} style={{ color: 'var(--accent-emerald)' }} /> Digital Entry Pass
                </div>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', maxWidth: 280 }}>
                  Scan this QR code at the theatre entrance. Status:{' '}
                  <strong>{ticketQr.ticketUsed ? 'USED' : 'READY FOR ENTRY'}</strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleDownloadPdf}
              disabled={downloading}
            >
              <Download size={16} />
              {downloading ? 'Generating PDF...' : 'Download PDF Ticket'}
            </button>
          </div>
        )}

        {booking.paymentStatus === 'UNDER_VERIFICATION' && (
          <div className="alert alert-info" style={{ marginBottom: 0 }}>
            <span>
              <strong>Payment Under Verification:</strong> Your UPI UTR (
              <code>{payment?.utrNumber || 'Submitted'}</code>) is being verified against our bank/UPI
              transactions. Your QR & PDF ticket will appear here as soon as an Admin confirms receipt.
            </span>
          </div>
        )}

        {booking.paymentStatus === 'REJECTED' && (
          <div className="alert alert-error" style={{ marginBottom: 0 }}>
            <span>
              <strong>Payment Rejected:</strong> {payment?.rejectionReason || 'Transaction could not be verified.'}
            </span>
          </div>
        )}

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14, fontSize: '0.88rem', color: 'var(--text-secondary)', display: 'grid', gap: 6 }}>
          <div><strong>Payment Status:</strong> {booking.paymentStatus}</div>
          {payment?.paymentReference && (
            <div><strong>Payment Reference:</strong> {payment.paymentReference}</div>
          )}
          {payment?.utrNumber && (
            <div><strong>UPI UTR Number:</strong> {payment.utrNumber}</div>
          )}
          {booking.refundStatus !== 'NONE' && (
            <div>
              <strong>Refund Status:</strong> {booking.refundStatus}
              {booking.refundId ? ` (${booking.refundId})` : ''}
            </div>
          )}
        </div>

        {booking.bookingStatus === 'CONFIRMED' && (
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14 }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ borderColor: 'rgba(229, 9, 20, 0.5)', color: '#ff8a90' }}
              onClick={handleCancel}
              disabled={cancelling}
            >
              <XCircle size={16} />
              {cancelling ? 'Cancelling & Processing Refund...' : 'Cancel Booking & Request Refund'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
