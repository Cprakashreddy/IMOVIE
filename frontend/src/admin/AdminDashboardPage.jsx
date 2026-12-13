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

const TABS = [
  { id: 'overview', label: 'Analytics' },
  { id: 'qr', label: 'QR Ticket Verify' },
  { id: 'movies', label: 'Movies' },
  { id: 'cities', label: 'Cities' },
  { id: 'theatres', label: 'Theatres' },
  { id: 'requests', label: 'Cinema Requests' },
  { id: 'shows', label: 'Shows' },
  { id: 'bookings', label: 'Bookings' },
];

export const AdminDashboardPage = () => {
  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [movies, setMovies] = useState([]);
  const [shows, setShows] = useState([]);
  const [bookings, setBookings] = useState([]);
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

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [ovRes, mvRes, shRes, bkRes, reqRes] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/admin/movies'),
        api.get('/admin/shows'),
        api.get('/admin/bookings'),
        api.get('/admin/theatre-requests'),
      ]);
      setOverview(ovRes.data);
      setMovies(mvRes.data.movies || []);
      setShows(shRes.data.shows || []);
      setBookings(bkRes.data.bookings || []);
      setTheatreRequests(reqRes.data.requests || []);
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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
      setMovieForm({ ...movieForm, title: '', description: '', posterUrl: '' });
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
      setFeedback(`Theatre ${theatreForm.name} added with default Screen 1.`);
      setTheatreForm({ name: '', cityId: '', address: '', latitude: '', longitude: '' });
      loadAll();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to add theatre.');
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
              <input className="form-input" placeholder="Poster URL (or upload file)" value={movieForm.posterUrl} onChange={(e) => setMovieForm({ ...movieForm, posterUrl: e.target.value })} />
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
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleUpdatePosterUrl(m._id, m.posterUrl)}
                    >
                      Edit Poster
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
            <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Add Theatre</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              <input className="form-input" placeholder="Theatre Name" value={theatreForm.name} onChange={(e) => setTheatreForm({ ...theatreForm, name: e.target.value })} required />
              <select className="form-input" value={theatreForm.cityId} onChange={(e) => setTheatreForm({ ...theatreForm, cityId: e.target.value })} required>
                <option value="">Select City</option>
                {overview?.cities?.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
              <input className="form-input" placeholder="Full Address" value={theatreForm.address} onChange={(e) => setTheatreForm({ ...theatreForm, address: e.target.value })} required />
              <input className="form-input" placeholder="Latitude" value={theatreForm.latitude} onChange={(e) => setTheatreForm({ ...theatreForm, latitude: e.target.value })} required />
              <input className="form-input" placeholder="Longitude" value={theatreForm.longitude} onChange={(e) => setTheatreForm({ ...theatreForm, longitude: e.target.value })} required />
            </div>
            <button type="submit" className="btn btn-primary" style={{ marginTop: 12 }}>Add Theatre</button>
          </form>

          <div className="card">
            <h2 style={{ fontSize: '1.1rem', marginBottom: 12 }}>Theatres ({overview?.theatres?.length})</h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-muted)' }}>
                    <th style={{ padding: 8 }}>Theatre</th>
                    <th style={{ padding: 8 }}>City</th>
                    <th style={{ padding: 8 }}>Screens</th>
                  </tr>
                </thead>
                <tbody>
                  {overview?.theatres?.map((t) => (
                    <tr key={t._id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: 8, fontWeight: 600 }}>{t.name}</td>
                      <td style={{ padding: 8 }}>{t.cityId?.name}</td>
                      <td style={{ padding: 8 }}>{t.screens}</td>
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
                {overview?.theatres?.map((t) => (
                  <option key={t._id} value={t._id}>{t.name} ({t.cityId?.name})</option>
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
