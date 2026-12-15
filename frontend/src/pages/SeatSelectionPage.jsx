import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Lock, Armchair } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export const SeatSelectionPage = () => {
  const { showId } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { joinShowRoom, subscribe, reconnectTick } = useSocket();

  const [show, setShow] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [locking, setLocking] = useState(false);
  const [error, setError] = useState(null);

  const fetchShow = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await api.get(`/shows/${showId}`);
      setShow(data.show);
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to load show seat layout.');
    } finally {
      setLoading(false);
    }
  }, [showId]);

  useEffect(() => {
    fetchShow();
  }, [fetchShow, reconnectTick]);

  useEffect(() => {
    const leave = joinShowRoom(showId);
    const unsub = subscribe('show:seats_updated', (payload) => {
      if (payload?.showId !== showId) return;
      setShow((prev) =>
        prev
          ? {
              ...prev,
              bookedSeats: payload.bookedSeats || [],
              lockedSeats: payload.lockedSeats || [],
            }
          : prev
      );
      const unavailable = new Set([
        ...(payload.bookedSeats || []),
        ...(payload.lockedSeats || []).map((l) => l.seatNumber),
      ]);
      setSelectedSeats((prev) => prev.filter((s) => !unavailable.has(s)));
    });
    return () => {
      leave();
      unsub();
    };
  }, [showId, joinShowRoom, subscribe]);

  const bookedSet = useMemo(() => new Set(show?.bookedSeats || []), [show]);
  const lockedSet = useMemo(
    () => new Set((show?.lockedSeats || []).map((l) => l.seatNumber)),
    [show]
  );

  const seatCategoryMap = useMemo(() => {
    const map = new Map();
    if (!show?.screen?.rows) return map;
    for (const row of show.screen.rows) {
      for (let i = 1; i <= row.seatCount; i++) {
        map.set(`${row.rowLabel}${i}`, row.category);
      }
    }
    return map;
  }, [show]);

  const toggleSeat = (seatNumber) => {
    if (bookedSet.has(seatNumber) || lockedSet.has(seatNumber)) return;

    setSelectedSeats((prev) => {
      if (prev.includes(seatNumber)) {
        return prev.filter((s) => s !== seatNumber);
      }
      if (prev.length >= 10) {
        setError('You can select at most 10 seats per booking.');
        return prev;
      }
      setError(null);
      return [...prev, seatNumber];
    });
  };

  const subtotal = useMemo(() => {
    if (!show?.pricing) return 0;
    return selectedSeats.reduce((sum, seat) => {
      const cat = seatCategoryMap.get(seat);
      return sum + (show.pricing[cat] || 0);
    }, 0);
  }, [selectedSeats, seatCategoryMap, show]);

  const convenienceFee = Math.round(subtotal * 0.05);
  const totalAmount = subtotal + convenienceFee;

  const handleLockAndProceed = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: `/shows/${showId}/seats` } } });
      return;
    }

    if (selectedSeats.length === 0) {
      setError('Please select at least one seat.');
      return;
    }

    try {
      setLocking(true);
      setError(null);
      const { data } = await api.post('/bookings/lock', {
        showId,
        seats: selectedSeats,
      });
      navigate(`/bookings/summary/${data.booking._id}`);
    } catch (err) {
      setError(err.friendlyMessage || 'Could not lock selected seats.');
      // Refresh seat map in case another user just locked/booked them
      try {
        const refreshed = await api.get(`/shows/${showId}`);
        setShow(refreshed.data.show);
        setSelectedSeats([]);
      } catch {
        // ignore refresh failure
      }
    } finally {
      setLocking(false);
    }
  };

  if (loading) {
    return (
      <div className="container section">
        <div className="state-box">
          <div className="spinner" />
          <p>Loading cinema seat layout...</p>
        </div>
      </div>
    );
  }

  if (!show) {
    return (
      <div className="container section">
        <div className="alert alert-error">{error || 'Show not found.'}</div>
        <Link to="/" className="btn btn-secondary">
          <ArrowLeft size={16} /> Back to Movies
        </Link>
      </div>
    );
  }

  return (
    <div className="container section">
      <div style={{ marginBottom: 20 }}>
        <Link to={`/movies/${show.movie?._id}`} className="btn btn-ghost" style={{ paddingLeft: 0 }}>
          <ArrowLeft size={16} /> Back to Showtimes
        </Link>
        <h1 className="section-title" style={{ marginTop: 6 }}>
          <Armchair size={24} style={{ color: 'var(--accent-crimson)' }} />
          <span>{show.movie?.title}</span>
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
          {show.theatre?.name} • {show.screen?.name} • {show.showDate} at{' '}
          <strong>{show.startTime}</strong> ({show.language} / {show.format})
        </p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: 24 }}>
        {/* Pricing Tiers */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 16,
            marginBottom: 22,
            fontSize: '0.85rem',
          }}
        >
          <span className="tag" style={{ border: '1px solid rgba(245, 197, 24, 0.5)' }}>
            Recliner: ₹{show.pricing?.Recliner}
          </span>
          <span className="tag" style={{ border: '1px solid rgba(56, 189, 248, 0.5)' }}>
            Premium: ₹{show.pricing?.Premium}
          </span>
          <span className="tag">Regular: ₹{show.pricing?.Regular}</span>
        </div>

        {/* Screen Indicator */}
        <div className="screen-indicator">
          <div className="screen-curve" />
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', letterSpacing: '0.15em' }}>
            ALL EYES THIS WAY — SCREEN
          </span>
        </div>

        {/* Interactive Seat Rows (A-Z, 400 Seats with Balcony) */}
        <div className="seat-map-scroll">
          <div className="seat-rows">
            {show.screen?.rows?.map((row, rIdx) => {
              const aisles = new Set(row.aislesAfter || []);
              const prevRow = rIdx > 0 ? show.screen.rows[rIdx - 1] : null;
              const showSectionHeader =
                !prevRow ||
                prevRow.category !== row.category ||
                prevRow.section !== row.section;

              return (
                <div key={row.rowLabel} style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  {showSectionHeader && (
                    <div
                      style={{
                        margin: rIdx === 0 ? '0 0 8px' : '14px 0 8px',
                        padding: '4px 14px',
                        borderRadius: 999,
                        background:
                          row.section === 'Balcony'
                            ? 'rgba(245, 197, 24, 0.14)'
                            : 'rgba(255, 255, 255, 0.05)',
                        border:
                          row.section === 'Balcony'
                            ? '1px solid rgba(245, 197, 24, 0.4)'
                            : '1px solid var(--border-subtle)',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        color:
                          row.section === 'Balcony' ? 'var(--accent-gold)' : 'var(--text-secondary)',
                      }}
                    >
                      {row.section === 'Balcony'
                        ? `BALCONY — ${row.category.toUpperCase()} (₹${show.pricing?.[row.category]})`
                        : `${row.category.toUpperCase()} (₹${show.pricing?.[row.category]})`}
                    </div>
                  )}
                  <div className="seat-row">
                    <span className="seat-row-label">{row.rowLabel}</span>
                    {Array.from({ length: row.seatCount }, (_, idx) => {
                      const num = idx + 1;
                      const seatNumber = `${row.rowLabel}${num}`;
                      const isBooked = bookedSet.has(seatNumber);
                      const isLocked = lockedSet.has(seatNumber);
                      const isSelected = selectedSeats.includes(seatNumber);

                      let stateClass = '';
                      if (isBooked) stateClass = 'booked';
                      else if (isLocked) stateClass = 'locked';
                      else if (isSelected) stateClass = 'selected';

                      return (
                        <span key={seatNumber} style={{ display: 'inline-flex', alignItems: 'center' }}>
                          <button
                            type="button"
                            className={`seat-btn cat-${row.category} ${stateClass}`}
                            disabled={isBooked || isLocked}
                            onClick={() => toggleSeat(seatNumber)}
                            title={`${seatNumber} (${row.section || 'Main Floor'} • ${row.category} - ₹${show.pricing?.[row.category]})`}
                          >
                            {num}
                          </button>
                          {aisles.has(num) && <span className="seat-aisle" />}
                        </span>
                      );
                    })}
                    <span className="seat-row-label">{row.rowLabel}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Legend */}
        <div className="seat-legend">
          <span className="legend-item">
            <span className="seat-btn" style={{ width: 20, height: 20, pointerEvents: 'none' }} />
            Available
          </span>
          <span className="legend-item">
            <span className="seat-btn selected" style={{ width: 20, height: 20, pointerEvents: 'none' }} />
            Selected
          </span>
          <span className="legend-item">
            <span className="seat-btn locked" style={{ width: 20, height: 20, pointerEvents: 'none' }} />
            Temporarily Locked
          </span>
          <span className="legend-item">
            <span className="seat-btn booked" style={{ width: 20, height: 20, pointerEvents: 'none' }} />
            Booked
          </span>
        </div>
      </div>

      {/* Bottom Summary Bar */}
      <div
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
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Selected Seats:{' '}
            <strong style={{ color: 'var(--text-primary)' }}>
              {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None'}
            </strong>
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: 4 }}>
            Total: ₹{totalAmount}{' '}
            <span style={{ fontSize: '0.8rem', fontWeight: 400, color: 'var(--text-muted)' }}>
              (Tickets ₹{subtotal} + Conv. Fee ₹{convenienceFee})
            </span>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={selectedSeats.length === 0 || locking}
          onClick={handleLockAndProceed}
        >
          <Lock size={16} />
          {locking
            ? 'Locking Seats...'
            : isAuthenticated
              ? `Lock ${selectedSeats.length || ''} Seat${selectedSeats.length === 1 ? '' : 's'} & Continue`
              : 'Sign In to Book Seats'}
        </button>
      </div>
    </div>
  );
};
