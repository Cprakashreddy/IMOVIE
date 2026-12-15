import { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  Building2,
  MapPin,
  Film,
  Users,
  Ticket,
  IndianRupee,
  QrCode,
  CalendarClock,
  CheckCircle2,
  XCircle,
  Search,
} from 'lucide-react';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';

const TABS = [
  { id: 'overview', label: 'Analytics' },
  { id: 'payments', label: 'UPI Payments' },
  { id: 'qr', label: 'QR Ticket Verify' },
  { id: 'movies', label: 'Movies' },
  { id: 'cities', label: 'Cities' },
  { id: 'theatres', label: 'Theatres' },
  { id: 'requests', label: 'Cinema Requests' },
  { id: 'shows', label: 'Shows' },
  { id: 'bookings', label: 'Bookings' },
];

export const AdminDashboardPage = () => {
  const { subscribe, reconnectTick } = useSocket();
  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [movies, setMovies] = useState([]);
  const [shows, setShows] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [paymentFilter, setPaymentFilter] = useState('UNDER_VERIFICATION');
  const [theatreRequests, setTheatreRequests] = useState([]);
  const [bookingSearch, setBookingSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // QR Verification state
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState(null);

  // Add Movie form
  const [movieForm, setMovieForm] = useState({
    title: '',
    description: '',
    genres: 'Action, Thriller',
    languages: 'Telugu, Hindi',
    durationMinutes: '145',
    releaseDate: new Date().toISOString().slice(0, 10),
    posterUrl: '',
    backdropUrl: '',
    trailerUrl: '',
    status: 'now_showing',
  });
  const [posterFile, setPosterFile] = useState(null);

  // Add City form
  const [cityForm, setCityForm] = useState({
    name: '',
    state: '',
    latitude: '',
    longitude: '',
  });

  // Add Theatre form
  const [theatreForm, setTheatreForm] = useState({
    name: '',
    cityId: '',
    address: '',
    district: '',
    state: '',
    pinCode: '',
    phone: '',
    venueType: 'Multiplex',
    screensCount: '1',
    latitude: '',
    longitude: '',
  });

  // Add Show form
  const [showForm, setShowForm] = useState({
    movieId: '',
    theatreId: '',
    screenId: '',
    showDate: new Date().toISOString().slice(0, 10),
    startTime: '19:00',
    Regular: '180',
    Premium: '280',
    Recliner: '450',
  });
  const [theatreScreens, setTheatreScreens] = useState([]);
  const [showPinCode, setShowPinCode] = useState('');
  const [pinLookupLoading, setPinLookupLoading] = useState(false);
  const [pinLocationInfo, setPinLocationInfo] = useState(null);
  const [nearestRegisteredTheatres, setNearestRegisteredTheatres] = useState([]);
  const [nearestOsmTheatres, setNearestOsmTheatres] = useState([]);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [ovRes, mvRes, shRes, bkRes, reqRes, payRes] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/admin/movies'),
        api.get('/admin/shows'),
        api.get('/admin/bookings'),
        api.get('/admin/theatre-requests'),
        api.get('/admin/payments', { params: { status: paymentFilter } }),
      ]);
      setOverview(ovRes.data);
      setMovies(mvRes.data.movies || []);
      setShows(shRes.data.shows || []);
      setBookings(bkRes.data.bookings || []);
      setTheatreRequests(reqRes.data.requests || []);
      setPayments(payRes.data.payments || []);
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  }, [paymentFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll, reconnectTick]);

  useEffect(() => {
    return subscribe('admin:sync', loadAll);
  }, [subscribe, loadAll]);

  useEffect(() => {
    if (!showForm.theatreId) {
      setTheatreScreens([]);
      return;
    }
    api
      .get(`/admin/theatres/${showForm.theatreId}/screens`)
      .then((res) => {
        setTheatreScreens(res.data.screens || []);
        if (res.data.screens?.[0]) {
          setShowForm((prev) => ({ ...prev, screenId: res.data.screens[0]._id }));
        }
      })
      .catch(() => setTheatreScreens([]));
  }, [showForm.theatreId]);

  const handleVerifyQr = async (e) => {
    e.preventDefault();
    setQrResult(null);
    setError(null);
    try {
      const { data } = await api.post('/admin/tickets/verify', { qrPayload: qrInput });
      setQrResult(data);
    } catch (err) {
      setError(err.friendlyMessage || 'Ticket verification request failed.');
    }
  };

  const handleCreateMovie = async (e) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const formData = new FormData();
      Object.entries(movieForm).forEach(([k, v]) => formData.append(k, v));
      if (posterFile) formData.append('poster', posterFile);
      formData.append(
        'cityIds',
        (overview?.cities || []).filter((c) => c.isActive).map((c) => c._id).join(',')
      );

      await api.post('/movies', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setFeedback('Movie created successfully.');
      setMovieForm({ ...movieForm, title: '', description: '', posterUrl: '', backdropUrl: '', trailerUrl: '' });
      setPosterFile(null);
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to add movie.');
    }
  };

  const handleToggleMovie = async (id) => {
    await api.patch(`/admin/movies/${id}/toggle`);
    loadAll();
  };

  const handleUpdateMovieName = async (id, currentTitle) => {
    const newTitle = window.prompt('Enter new movie name:', currentTitle || '');
    if (!newTitle || !newTitle.trim() || newTitle.trim() === currentTitle) return;
    try {
      await api.put(`/admin/movies/${id}`, {
        title: newTitle.trim(),
      });
      setFeedback('Movie name updated.');
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to update movie name.');
    }
  };

  const handleUpdatePosterUrl = async (id, currentUrl) => {
    const newUrl = window.prompt('Paste direct image URL (.jpg / .png / .webp):', currentUrl || '');
    if (!newUrl || newUrl.trim() === currentUrl) return;
    try {
      await api.put(`/admin/movies/${id}`, {
        posterUrl: newUrl.trim(),
        backdropUrl: newUrl.trim(),
      });
      setFeedback('Poster URL updated.');
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to update poster URL.');
    }
  };

  const handleUpdateBannerUrl = async (id, currentUrl) => {
    const newUrl = window.prompt('Paste wide Banner / Backdrop image URL:', currentUrl || '');
    if (!newUrl || newUrl.trim() === currentUrl) return;
    try {
      await api.put(`/admin/movies/${id}`, {
        backdropUrl: newUrl.trim(),
      });
      setFeedback('Banner image URL updated.');
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to update banner URL.');
    }
  };

  const handleUpdateTrailerUrl = async (id, currentUrl) => {
    const newUrl = window.prompt('Paste YouTube Trailer URL (e.g. https://youtu.be/...):', currentUrl || '');
    if (newUrl === null || newUrl.trim() === currentUrl) return;
    try {
      await api.put(`/admin/movies/${id}`, {
        trailerUrl: newUrl.trim(),
      });
      setFeedback('YouTube Trailer URL updated.');
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to update trailer URL.');
    }
  };

  const handleCreateCity = async (e) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await api.post('/admin/cities', cityForm);
      setFeedback(`City ${cityForm.name} added.`);
      setCityForm({ name: '', state: '', latitude: '', longitude: '' });
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to add city.');
    }
  };

  const handleToggleCity = async (id) => {
    await api.patch(`/admin/cities/${id}/toggle`);
    loadAll();
  };

  const handleCreateTheatre = async (e) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await api.post('/admin/theatres', theatreForm);
      setFeedback(`Theatre ${theatreForm.name} added with ${theatreForm.screensCount || 1} screen(s).`);
      setTheatreForm({
        name: '',
        cityId: '',
        address: '',
        district: '',
        state: '',
        pinCode: '',
        phone: '',
        venueType: 'Multiplex',
        screensCount: '1',
        latitude: '',
        longitude: '',
      });
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to add theatre.');
    }
  };

  const handleEditTheatre = async (t) => {
    const newName = window.prompt('Theatre Name:', t.name);
    if (!newName) return;
    const newAddress = window.prompt('Address:', t.address);
    if (!newAddress) return;
    const newPin = window.prompt('PIN Code:', t.pinCode || '');
    try {
      await api.put(`/admin/theatres/${t._id}`, {
        name: newName.trim(),
        address: newAddress.trim(),
        pinCode: (newPin || '').trim(),
      });
      setFeedback(`Updated theatre "${newName.trim()}".`);
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to update theatre.');
    }
  };

  const handleAddScreenToTheatre = async (t) => {
    const screenName = window.prompt(`Add screen name for ${t.name}:`, `Screen ${(t.screens || 1) + 1}`);
    if (!screenName) return;
    try {
      await api.post(`/admin/theatres/${t._id}/screens`, { name: screenName.trim() });
      setFeedback(`Added "${screenName.trim()}" to ${t.name}.`);
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to add screen.');
    }
  };

  const handleDeleteTheatre = async (t) => {
    if (!window.confirm(`Deactivate theatre "${t.name}"?`)) return;
    try {
      await api.delete(`/admin/theatres/${t._id}`);
      setFeedback(`Theatre "${t.name}" deactivated.`);
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to deactivate theatre.');
    }
  };

  const handleCreateShow = async (e) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await api.post('/admin/shows', {
        movieId: showForm.movieId,
        theatreId: showForm.theatreId,
        screenId: showForm.screenId,
        showDate: showForm.showDate,
        startTime: showForm.startTime,
        pricing: {
          Regular: Number(showForm.Regular),
          Premium: Number(showForm.Premium),
          Recliner: Number(showForm.Recliner),
        },
      });
      setFeedback('Show scheduled successfully.');
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to schedule show.');
    }
  };

  const handleFindTheatresByPin = async (e) => {
    e.preventDefault();
    const q = showPinCode.trim();
    if (!q) return;
    setError(null);
    setFeedback(null);
    setPinLookupLoading(true);

    try {
      const cityRes = await api.get('/cities', { params: { search: q } });
      const matched = cityRes.data.cities?.[0] || cityRes.data.suggestions?.[0];
      if (!matched || !matched.center?.coordinates) {
        setError(`Could not find Indian location for "${q}". Try a valid 6-digit PIN code or city name.`);
        setPinLookupLoading(false);
        return;
      }

      const [lng, lat] = matched.center.coordinates;
      setPinLocationInfo(matched);

      const discRes = await api.get('/theatres/discover', {
        params: { longitude: lng, latitude: lat, radius: 100, source: 'city_center' },
      });

      const allTheatres = discRes.data.theatres || [];
      const registered = allTheatres.filter((t) => t.isRegistered);
      const osm = allTheatres.filter((t) => !t.isRegistered);

      setNearestRegisteredTheatres(registered);
      setNearestOsmTheatres(osm);

      if (registered[0]) {
        setShowForm((prev) => ({ ...prev, theatreId: registered[0]._id }));
      }
      setFeedback(
        `Found ${registered.length} registered & ${osm.length} discovered theatre(s) near ${matched.displayName || matched.name}.`
      );
    } catch (err) {
      setError(err.friendlyMessage || 'PIN code lookup failed.');
    } finally {
      setPinLookupLoading(false);
    }
  };

  const handleRegisterAndSelectOsmTheatre = async (osmTheatre) => {
    if (!pinLocationInfo) return;
    setError(null);
    try {
      const resolvedCity = pinLocationInfo._id
        ? pinLocationInfo
        : (await api.post('/cities/resolve', pinLocationInfo)).data.city;

      const created = await api.post('/admin/theatres', {
        name: osmTheatre.name,
        cityId: resolvedCity._id,
        address: osmTheatre.address,
        district: osmTheatre.district || resolvedCity.district || '',
        cityName: osmTheatre.cityName || resolvedCity.name,
        state: osmTheatre.state || resolvedCity.state,
        pinCode: osmTheatre.pinCode || showPinCode.trim(),
        phone: osmTheatre.phone || '',
        venueType: osmTheatre.venueType || 'Multiplex',
        screensCount: osmTheatre.screens || 1,
        latitude: osmTheatre.location.coordinates[1],
        longitude: osmTheatre.location.coordinates[0],
      });

      const newTheatre = created.data.theatre;
      setNearestRegisteredTheatres((prev) => [
        { ...newTheatre, distanceKm: osmTheatre.distanceKm, isRegistered: true },
        ...prev,
      ]);
      setNearestOsmTheatres((prev) => prev.filter((t) => t._id !== osmTheatre._id));
      setShowForm((prev) => ({ ...prev, theatreId: newTheatre._id }));
      setFeedback(`Registered "${newTheatre.name}" and selected it for scheduling!`);
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Could not register discovered theatre.');
    }
  };

  const handleSearchBookings = async (e) => {
    e.preventDefault();
    const { data } = await api.get('/admin/bookings', { params: { search: bookingSearch } });
    setBookings(data.bookings || []);
  };

  const handleAdminCancelBooking = async (bookingId) => {
    setError(null);
    try {
      await api.post(`/bookings/${bookingId}/cancel`);
      setFeedback('Booking cancelled and refund marked processed.');
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Cancellation failed.');
    }
  };

  const handleApproveRequest = async (id) => {
    setError(null);
    try {
      const { data } = await api.post(`/admin/theatre-requests/${id}/approve`);
      setFeedback(data.message);
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Approval failed.');
    }
  };

  const handleRejectRequest = async (id) => {
    setError(null);
    try {
      const { data } = await api.post(`/admin/theatre-requests/${id}/reject`);
      setFeedback(data.message);
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Rejection failed.');
    }
  };

  const handleVerifyUpiPayment = async (paymentId) => {
    setError(null);
    try {
      const { data } = await api.post(`/admin/payments/${paymentId}/verify`);
      setFeedback(data.message);
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Payment verification failed.');
    }
  };

  const handleRejectUpiPayment = async (paymentId) => {
    const reason = window.prompt('Enter rejection reason (e.g. UTR not found in PhonePe statement):');
    if (reason === null) return;
    setError(null);
    try {
      const { data } = await api.post(`/admin/payments/${paymentId}/reject`, { reason });
      setFeedback(data.message);
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Payment rejection failed.');
    }
  };

  if (loading && !overview) {
    return (
      <div className="container section">
        <div className="state-box">
          <div className="spinner" />
          <p>Loading administrator console...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container section">
      <div className="section-header">
        <div>
          <h1 className="section-title">
            <Shield size={24} style={{ color: 'var(--accent-gold)' }} />
            <span>IMovies Admin Console</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Manage movies, cities, theatres, screens, shows, bookings, and QR entry verification.
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="filter-bar" style={{ marginBottom: 24 }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`pill ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => {
              setActiveTab(t.id);
              setError(null);
              setFeedback(null);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      {/* 1. OVERVIEW */}
      {activeTab === 'overview' && overview && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: 14,
              marginBottom: 26,
            }}
          >
            <div className="card">
              <Users size={18} style={{ color: 'var(--accent-emerald)', marginBottom: 6 }} />
              <div style={{ fontSize: '1.7rem', fontWeight: 800 }}>{overview.stats.users}</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>Registered Users</div>
            </div>
            <div className="card">
              <Film size={18} style={{ color: 'var(--accent-sky)', marginBottom: 6 }} />
              <div style={{ fontSize: '1.7rem', fontWeight: 800 }}>{overview.stats.movies}</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>Active Movies</div>
            </div>
            <div className="card">
              <Building2 size={18} style={{ color: 'var(--accent-gold)', marginBottom: 6 }} />
              <div style={{ fontSize: '1.7rem', fontWeight: 800 }}>{overview.stats.theatres}</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>Theatres</div>
            </div>
            <div className="card">
              <Ticket size={18} style={{ color: 'var(--accent-crimson)', marginBottom: 6 }} />
              <div style={{ fontSize: '1.7rem', fontWeight: 800 }}>
                {overview.stats.confirmedBookings} / {overview.stats.totalBookings}
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>Confirmed / Total Bookings</div>
            </div>
            <div className="card">
              <CalendarClock size={18} style={{ color: '#fbbf24', marginBottom: 6 }} />
              <div style={{ fontSize: '1.7rem', fontWeight: 800 }}>{overview.stats.pendingPayments}</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>Pending Payments</div>
            </div>
            <div className="card">
              <IndianRupee size={18} style={{ color: 'var(--accent-emerald)', marginBottom: 6 }} />
              <div style={{ fontSize: '1.7rem', fontWeight: 800 }}>₹{overview.stats.totalRevenue}</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>Verified Revenue</div>
            </div>
          </div>

          <div className="card">
            <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Recent Booking Activity</h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '8px' }}>Ref</th>
                    <th style={{ padding: '8px' }}>Customer</th>
                    <th style={{ padding: '8px' }}>Movie</th>
                    <th style={{ padding: '8px' }}>Amount</th>
                    <th style={{ padding: '8px' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.recentBookings?.map((b) => (
                    <tr key={b._id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '8px', fontWeight: 600 }}>{b.bookingReference}</td>
                      <td style={{ padding: '8px' }}>{b.userId?.name || 'User'}</td>
                      <td style={{ padding: '8px' }}>{b.showId?.movieId?.title || '-'}</td>
                      <td style={{ padding: '8px' }}>₹{b.totalAmount}</td>
                      <td style={{ padding: '8px' }}>
                        <span className="tag">{b.bookingStatus}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 1b. ADMIN UPI PAYMENT VERIFICATION */}
      {activeTab === 'payments' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: '1.15rem' }}>UPI Payment Verification Queue</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                Confirm a payment ONLY after verifying the UTR and amount in your PhonePe / bank statement.
              </p>
            </div>
            <div className="filter-bar">
              {['UNDER_VERIFICATION', 'ALL', 'PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`pill ${paymentFilter === st ? 'active' : ''}`}
                  onClick={() => setPaymentFilter(st)}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {payments.length === 0 ? (
            <div className="state-box" style={{ padding: 28 }}>
              <p>No payments with status {paymentFilter}.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {payments.map((p) => (
                <div
                  key={p._id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 0',
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong>UTR: {p.utrNumber || 'Not submitted'}</strong>
                      <span className="tag">{p.status}</span>
                      <span className="tag tag-distance">₹{p.amountInInr}</span>
                      {p.isLateConflict && <span className="tag tag-demo">LATE SEAT CONFLICT</span>}
                    </div>
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                      Customer: {p.userId?.name} ({p.userId?.phone}) • Booking: {p.bookingId?.bookingReference} •{' '}
                      {p.bookingId?.showId?.movieId?.title}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      Pay Ref: {p.paymentReference} • Seats:{' '}
                      {p.bookingId?.seats?.map((s) => s.seatNumber).join(', ')}
                    </div>
                  </div>

                  {p.status === 'UNDER_VERIFICATION' && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => handleVerifyUpiPayment(p._id)}
                      >
                        Verify & Issue Ticket
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleRejectUpiPayment(p._id)}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. QR TICKET VERIFICATION */}
      {activeTab === 'qr' && (
        <div className="card" style={{ maxWidth: 640 }}>
          <h2 style={{ fontSize: '1.2rem', marginBottom: 8 }}>
            <QrCode size={20} style={{ display: 'inline', marginRight: 8, color: 'var(--accent-crimson)' }} />
            Theatre Gate QR Ticket Verification
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: 16 }}>
            Scan or paste a digital QR token (<code>IMV1....</code>) or Booking Reference (<code>IMV-...</code>).
          </p>

          <form onSubmit={handleVerifyQr} style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
            <input
              className="form-input"
              type="text"
              placeholder="Paste QR token (IMV1....) or Ref (IMV-XXXXXX)"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              required
            />
            <button type="submit" className="btn btn-primary">
              Verify
            </button>
          </form>

          {qrResult && (
            <div
              className={`alert ${
                qrResult.status === 'VALID'
                  ? 'alert-success'
                  : qrResult.status === 'ALREADY_USED'
                    ? 'alert-info'
                    : 'alert-error'
              }`}
              style={{ flexDirection: 'column', gap: 8 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '1.05rem' }}>
                {qrResult.status === 'VALID' ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
                <span>{qrResult.status}: {qrResult.message}</span>
              </div>
              {qrResult.booking && (
                <div style={{ fontSize: '0.86rem' }}>
                  Ref: <strong>{qrResult.booking.bookingReference}</strong> • Movie:{' '}
                  <strong>{qrResult.booking.movie}</strong> • Seats:{' '}
                  <strong>{qrResult.booking.seats?.join(', ')}</strong>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. MOVIES */}
      {activeTab === 'movies' && (
        <div style={{ display: 'grid', gap: 20 }}>
          <form className="card" onSubmit={handleCreateMovie}>
            <h2 style={{ fontSize: '1.1rem', marginBottom: 14 }}>Add New Movie (Cloudinary Poster Ready)</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              <input className="form-input" placeholder="Movie Title" value={movieForm.title} onChange={(e) => setMovieForm({ ...movieForm, title: e.target.value })} required />
              <input className="form-input" placeholder="Genres (comma separated)" value={movieForm.genres} onChange={(e) => setMovieForm({ ...movieForm, genres: e.target.value })} />
              <input className="form-input" placeholder="Languages (comma separated)" value={movieForm.languages} onChange={(e) => setMovieForm({ ...movieForm, languages: e.target.value })} />
              <input className="form-input" type="number" placeholder="Duration (mins)" value={movieForm.durationMinutes} onChange={(e) => setMovieForm({ ...movieForm, durationMinutes: e.target.value })} required />
              <input className="form-input" type="date" value={movieForm.releaseDate} onChange={(e) => setMovieForm({ ...movieForm, releaseDate: e.target.value })} required />
              <select className="form-input" value={movieForm.status} onChange={(e) => setMovieForm({ ...movieForm, status: e.target.value })}>
                <option value="now_showing">Now Showing</option>
                <option value="trending">Trending</option>
                <option value="upcoming">Coming Soon</option>
              </select>
              <input className="form-input" placeholder="Poster URL (vertical card)" value={movieForm.posterUrl} onChange={(e) => setMovieForm({ ...movieForm, posterUrl: e.target.value })} />
              <input className="form-input" placeholder="Wide Banner URL (home carousel)" value={movieForm.backdropUrl} onChange={(e) => setMovieForm({ ...movieForm, backdropUrl: e.target.value })} />
              <input className="form-input" placeholder="YouTube Trailer URL (optional)" value={movieForm.trailerUrl} onChange={(e) => setMovieForm({ ...movieForm, trailerUrl: e.target.value })} />
              <input className="form-input" type="file" accept="image/*" onChange={(e) => setPosterFile(e.target.files?.[0] || null)} />
            </div>
            <textarea className="form-input" style={{ marginTop: 12 }} rows={2} placeholder="Movie description" value={movieForm.description} onChange={(e) => setMovieForm({ ...movieForm, description: e.target.value })} required />
            <button type="submit" className="btn btn-primary" style={{ marginTop: 12 }}>Add Movie</button>
          </form>

          <div className="card">
            <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>All Movies ({movies.length})</h2>
            <div style={{ display: 'grid', gap: 10 }}>
              {movies.map((m) => (
                <div key={m._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                  <div>
                    <strong>{m.title}</strong>{' '}
                    <span className="tag" style={{ marginLeft: 8 }}>{m.status}</span>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {m.genres?.join(', ')} • {m.languages?.join(', ')}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleUpdateMovieName(m._id, m.title)}
                    >
                      Edit Name
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleUpdatePosterUrl(m._id, m.posterUrl)}
                    >
                      Edit Poster
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleUpdateBannerUrl(m._id, m.backdropUrl)}
                    >
                      Edit Banner
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleUpdateTrailerUrl(m._id, m.trailerUrl)}
                    >
                      Edit Trailer
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => handleToggleMovie(m._id)}>
                      {m.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. CITIES */}
      {activeTab === 'cities' && (
        <div style={{ display: 'grid', gap: 20 }}>
          <form className="card" onSubmit={handleCreateCity}>
            <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Add City</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <input className="form-input" placeholder="City Name" value={cityForm.name} onChange={(e) => setCityForm({ ...cityForm, name: e.target.value })} required />
              <input className="form-input" placeholder="State" value={cityForm.state} onChange={(e) => setCityForm({ ...cityForm, state: e.target.value })} required />
              <input className="form-input" placeholder="Latitude (e.g. 17.3850)" value={cityForm.latitude} onChange={(e) => setCityForm({ ...cityForm, latitude: e.target.value })} required />
              <input className="form-input" placeholder="Longitude (e.g. 78.4867)" value={cityForm.longitude} onChange={(e) => setCityForm({ ...cityForm, longitude: e.target.value })} required />
            </div>
            <button type="submit" className="btn btn-primary" style={{ marginTop: 12 }}>Add City</button>
          </form>

          <div className="card">
            <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Cities</h2>
            {overview?.cities?.map((c) => (
              <div key={c._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <div>
                  <MapPin size={14} style={{ display: 'inline', marginRight: 6, color: 'var(--accent-crimson)' }} />
                  <strong>{c.name}</strong> ({c.state})
                </div>
                <button type="button" className="btn btn-secondary" onClick={() => handleToggleCity(c._id)}>
                  {c.isActive ? 'Active' : 'Inactive'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. THEATRES */}
      {activeTab === 'theatres' && (
        <div style={{ display: 'grid', gap: 20 }}>
          <form className="card" onSubmit={handleCreateTheatre}>
            <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Add Theatre (Duplicate Protected)</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              <input className="form-input" placeholder="Theatre Name" value={theatreForm.name} onChange={(e) => setTheatreForm({ ...theatreForm, name: e.target.value })} required />
              <select
                className="form-input"
                value={theatreForm.cityId}
                onChange={(e) => {
                  const chosen = overview?.cities?.find((c) => c._id === e.target.value);
                  setTheatreForm({
                    ...theatreForm,
                    cityId: e.target.value,
                    district: chosen?.district || '',
                    state: chosen?.state || '',
                    latitude: chosen?.center?.coordinates?.[1] ? String(chosen.center.coordinates[1]) : theatreForm.latitude,
                    longitude: chosen?.center?.coordinates?.[0] ? String(chosen.center.coordinates[0]) : theatreForm.longitude,
                  });
                }}
                required
              >
                <option value="">Select City / Town</option>
                {overview?.cities?.map((c) => (
                  <option key={c._id} value={c._id}>{c.name} ({c.state})</option>
                ))}
              </select>
              <input className="form-input" placeholder="Full Address" value={theatreForm.address} onChange={(e) => setTheatreForm({ ...theatreForm, address: e.target.value })} required />
              <input className="form-input" placeholder="District" value={theatreForm.district} onChange={(e) => setTheatreForm({ ...theatreForm, district: e.target.value })} />
              <input className="form-input" placeholder="State" value={theatreForm.state} onChange={(e) => setTheatreForm({ ...theatreForm, state: e.target.value })} />
              <input className="form-input" placeholder="PIN Code (6 digits)" value={theatreForm.pinCode} onChange={(e) => setTheatreForm({ ...theatreForm, pinCode: e.target.value })} />
              <input className="form-input" placeholder="Contact Phone (optional)" value={theatreForm.phone} onChange={(e) => setTheatreForm({ ...theatreForm, phone: e.target.value })} />
              <select className="form-input" value={theatreForm.venueType} onChange={(e) => setTheatreForm({ ...theatreForm, venueType: e.target.value })}>
                <option value="Multiplex">Multiplex</option>
                <option value="Single Screen">Single Screen</option>
                <option value="Local Cinema">Local Cinema</option>
              </select>
              <input className="form-input" type="number" min="1" max="20" placeholder="Screens Count" value={theatreForm.screensCount} onChange={(e) => setTheatreForm({ ...theatreForm, screensCount: e.target.value })} />
              <input className="form-input" placeholder="Latitude" value={theatreForm.latitude} onChange={(e) => setTheatreForm({ ...theatreForm, latitude: e.target.value })} required />
              <input className="form-input" placeholder="Longitude" value={theatreForm.longitude} onChange={(e) => setTheatreForm({ ...theatreForm, longitude: e.target.value })} required />
            </div>
            <button type="submit" className="btn btn-primary" style={{ marginTop: 12 }}>Add Theatre</button>
          </form>

          <div className="card">
            <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Registered Theatres ({overview?.theatres?.length})</h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-muted)' }}>
                    <th style={{ padding: 8 }}>Theatre</th>
                    <th style={{ padding: 8 }}>City / State</th>
                    <th style={{ padding: 8 }}>Type / Screens</th>
                    <th style={{ padding: 8 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {overview?.theatres?.map((t) => (
                    <tr key={t._id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: 8, fontWeight: 600 }}>
                        {t.name}
                        {!t.isActive && <span className="tag" style={{ marginLeft: 6 }}>Inactive</span>}
                      </td>
                      <td style={{ padding: 8 }}>
                        {t.cityId?.name}, {t.state || t.cityId?.state}
                        {t.pinCode ? ` (${t.pinCode})` : ''}
                      </td>
                      <td style={{ padding: 8 }}>{t.venueType || 'Multiplex'} • {t.screens} Screen(s)</td>
                      <td style={{ padding: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '0.78rem' }} onClick={() => handleEditTheatre(t)}>Edit</button>
                        <button type="button" className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '0.78rem' }} onClick={() => handleAddScreenToTheatre(t)}>+ Screen</button>
                        {t.isActive && (
                          <button type="button" className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '0.78rem' }} onClick={() => handleDeleteTheatre(t)}>Remove</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5b. THEATRE OWNER REQUESTS */}
      {activeTab === 'requests' && (
        <div className="card">
          <h2 style={{ fontSize: '1.1rem', marginBottom: 14 }}>
            Theatre Owner Cinema Requests ({theatreRequests.length})
          </h2>
          {theatreRequests.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)' }}>No cinema requests submitted yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {theatreRequests.map((r) => (
                <div
                  key={r._id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 0',
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <strong>{r.theatreName}</strong>{' '}
                    <span className="tag" style={{ marginLeft: 6 }}>{r.status}</span>
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                      Owner: {r.ownerId?.name} ({r.ownerId?.phone}) • City: {r.cityId?.name} •{' '}
                      {r.screensRequested} Screen(s)
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {r.address} {r.notes ? `• Note: ${r.notes}` : ''}
                    </div>
                  </div>
                  {r.status === 'PENDING' && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => handleApproveRequest(r._id)}
                      >
                        Approve & Launch
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleRejectRequest(r._id)}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 6. SHOWS */}
      {activeTab === 'shows' && (
        <div style={{ display: 'grid', gap: 20 }}>
          {/* Find Nearest Theatres by PIN Code */}
          <div className="card">
            <h2 style={{ fontSize: '1.05rem', marginBottom: 8 }}>Find Nearest Theatres by PIN Code / Location</h2>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
              Enter any Indian 6-digit PIN code or town name to find nearest registered or OpenStreetMap theatres for scheduling.
            </p>
            <form onSubmit={handleFindTheatresByPin} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input
                className="form-input"
                style={{ flex: 1, minWidth: 220 }}
                placeholder="Enter PIN Code or City (e.g. 516115, 144514, Warangal)"
                value={showPinCode}
                onChange={(e) => setShowPinCode(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-secondary" disabled={pinLookupLoading}>
                <Search size={15} />
                {pinLookupLoading ? 'Searching...' : 'Find Nearest Theatres'}
              </button>
              {pinLocationInfo && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setPinLocationInfo(null);
                    setNearestRegisteredTheatres([]);
                    setNearestOsmTheatres([]);
                    setShowPinCode('');
                  }}
                >
                  Clear Filter
                </button>
              )}
            </form>

            {nearestOsmTheatres.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 8 }}>
                  Discovered Theatres near {pinLocationInfo?.displayName || pinLocationInfo?.name} (Register to schedule shows):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {nearestOsmTheatres.slice(0, 6).map((t) => (
                    <button
                      key={t._id}
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: '0.78rem', padding: '6px 12px' }}
                      onClick={() => handleRegisterAndSelectOsmTheatre(t)}
                    >
                      + Register "{t.name}" ({t.distanceKm} km)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <form className="card" onSubmit={handleCreateShow}>
            <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Schedule Show (Conflict Protected)</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
              <select className="form-input" value={showForm.movieId} onChange={(e) => setShowForm({ ...showForm, movieId: e.target.value })} required>
                <option value="">Select Movie</option>
                {movies.map((m) => (
                  <option key={m._id} value={m._id}>{m.title}</option>
                ))}
              </select>
              <select className="form-input" value={showForm.theatreId} onChange={(e) => setShowForm({ ...showForm, theatreId: e.target.value })} required>
                <option value="">Select Theatre</option>
                {(nearestRegisteredTheatres.length > 0 ? nearestRegisteredTheatres : overview?.theatres || []).map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name} ({t.cityName || t.cityId?.name || ''})
                    {t.distanceKm !== undefined ? ` — ${t.distanceKm} km` : ''}
                  </option>
                ))}
              </select>
              <select className="form-input" value={showForm.screenId} onChange={(e) => setShowForm({ ...showForm, screenId: e.target.value })} required>
                <option value="">Select Screen</option>
                {theatreScreens.map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
              <input className="form-input" type="date" value={showForm.showDate} onChange={(e) => setShowForm({ ...showForm, showDate: e.target.value })} required />
              <input className="form-input" type="time" value={showForm.startTime} onChange={(e) => setShowForm({ ...showForm, startTime: e.target.value })} required />
              <input className="form-input" type="number" placeholder="Regular ₹" value={showForm.Regular} onChange={(e) => setShowForm({ ...showForm, Regular: e.target.value })} />
              <input className="form-input" type="number" placeholder="Premium ₹" value={showForm.Premium} onChange={(e) => setShowForm({ ...showForm, Premium: e.target.value })} />
              <input className="form-input" type="number" placeholder="Recliner ₹" value={showForm.Recliner} onChange={(e) => setShowForm({ ...showForm, Recliner: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-primary" style={{ marginTop: 12 }}>Schedule Show</button>
          </form>

          <div className="card">
            <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Scheduled Shows (Latest {shows.length})</h2>
            <div style={{ display: 'grid', gap: 8, fontSize: '0.86rem' }}>
              {shows.slice(0, 20).map((s) => (
                <div key={s._id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                  <span>
                    <strong>{s.movieId?.title}</strong> @ {s.theatreId?.name} ({s.screenId?.name})
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {s.showDate} {s.startTime} • ₹{s.pricing?.Regular}/₹{s.pricing?.Premium}/₹{s.pricing?.Recliner}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 7. BOOKINGS */}
      {activeTab === 'bookings' && (
        <div className="card">
          <form onSubmit={handleSearchBookings} style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
            <input
              className="form-input"
              placeholder="Search by Booking Reference (e.g. IMV-...)"
              value={bookingSearch}
              onChange={(e) => setBookingSearch(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary">
              <Search size={16} /> Search
            </button>
          </form>

          <div style={{ display: 'grid', gap: 10 }}>
            {bookings.map((b) => (
              <div key={b._id} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '10px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <div>
                  <strong>{b.bookingReference}</strong> • {b.userId?.name} ({b.userId?.phone})
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    {b.showId?.movieId?.title} • Seats: {b.seats.map((s) => s.seatNumber).join(', ')} • ₹{b.totalAmount}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="tag">{b.bookingStatus}</span>
                  <span className="tag">{b.paymentStatus}</span>
                  {b.bookingStatus === 'CONFIRMED' && (
                    <button type="button" className="btn btn-secondary" onClick={() => handleAdminCancelBooking(b._id)}>
                      Cancel & Refund
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
