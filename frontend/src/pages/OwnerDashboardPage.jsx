import { useState, useEffect, useCallback } from 'react';
import { Building2, Send, CheckCircle2, Clock, XCircle } from 'lucide-react';
import api from '../services/api';
import { useLocation } from '../context/LocationContext';
import { useSocket } from '../context/SocketContext';

export const OwnerDashboardPage = () => {
  const { cities } = useLocation();
  const { subscribe, reconnectTick } = useSocket();
  const [requests, setRequests] = useState([]);
  const [approvedTheatres, setApprovedTheatres] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [form, setForm] = useState({
    theatreName: '',
    cityId: '',
    address: '',
    latitude: '17.3850',
    longitude: '78.4867',
    screensRequested: '2',
    notes: '',
  });

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/owner/dashboard');
      setRequests(data.requests || []);
      setApprovedTheatres(data.approvedTheatres || []);
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to load Theatre Owner dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, reconnectTick]);

  useEffect(() => {
    return subscribe('owner:request_updated', loadDashboard);
  }, [subscribe, loadDashboard]);

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const { data } = await api.post('/owner/requests', form);
      setSuccess(data.message);
      setForm({
        theatreName: '',
        cityId: '',
        address: '',
        latitude: '17.3850',
        longitude: '78.4867',
        screensRequested: '2',
        notes: '',
      });
      loadDashboard();
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to submit cinema request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container section">
      <div className="section-header">
        <div>
          <h1 className="section-title">
            <Building2 size={24} style={{ color: 'var(--accent-sky)' }} />
            <span>Theatre Owner Portal</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Submit requests to IMovies Admin to launch your new cinema with 400-seat A–Z auditoriums.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 22 }}>
        {/* Request Form */}
        <form className="card" onSubmit={handleSubmitRequest}>
          <h2 style={{ fontSize: '1.15rem', marginBottom: 14 }}>Request to Run a New Cinema</h2>

          <div className="form-group">
            <label className="form-label">Cinema / Theatre Name</label>
            <input
              className="form-input"
              placeholder="e.g. Sri Venkateswara Multiplex"
              value={form.theatreName}
              onChange={(e) => setForm({ ...form, theatreName: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">City</label>
            <select
              className="form-input"
              value={form.cityId}
              onChange={(e) => setForm({ ...form, cityId: e.target.value })}
              required
            >
              <option value="">Select City</option>
              {cities.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}, {c.state}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Full Address</label>
            <input
              className="form-input"
              placeholder="Street, Landmark, PIN Code"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Latitude</label>
              <input
                className="form-input"
                value={form.latitude}
                onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Longitude</label>
              <input
                className="form-input"
                value={form.longitude}
                onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Number of Screens (400 seats each, A–Z + Balcony)</label>
            <input
              className="form-input"
              type="number"
              min="1"
              max="20"
              value={form.screensRequested}
              onChange={(e) => setForm({ ...form, screensRequested: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Notes for Admin</label>
            <textarea
              className="form-input"
              rows={2}
              placeholder="Sound system, parking, license info..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            <Send size={16} />
            {submitting ? 'Submitting Request...' : 'Submit Request to Admin'}
          </button>
        </form>

        {/* Requests & Approved Theatres */}
        <div style={{ display: 'grid', gap: 18, alignContent: 'start' }}>
          <div className="card">
            <h2 style={{ fontSize: '1.15rem', marginBottom: 12 }}>My Cinema Requests ({requests.length})</h2>
            {loading ? (
              <div className="spinner" />
            ) : requests.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                You have not submitted any cinema requests yet.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                {requests.map((r) => (
                  <div key={r._id} style={{ paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <strong>{r.theatreName}</strong>
                      <span
                        className={`tag ${
                          r.status === 'APPROVED'
                            ? 'tag-distance'
                            : r.status === 'PENDING'
                              ? 'tag-demo'
                              : ''
                        }`}
                      >
                        {r.status === 'APPROVED' && <CheckCircle2 size={12} />}
                        {r.status === 'PENDING' && <Clock size={12} />}
                        {r.status === 'REJECTED' && <XCircle size={12} />}
                        {r.status}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {r.cityId?.name} • {r.screensRequested} Screen(s)
                    </div>
                    {r.adminRemarks && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
                        Admin Remarks: {r.adminRemarks}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {approvedTheatres.length > 0 && (
            <div className="card">
              <h2 style={{ fontSize: '1.15rem', marginBottom: 12 }}>Live Approved Cinemas</h2>
              {approvedTheatres.map((t) => (
                <div key={t._id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                  <strong>{t.name}</strong>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    {t.cityId?.name} • {t.screens} Screen(s) (400 seats each)
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
