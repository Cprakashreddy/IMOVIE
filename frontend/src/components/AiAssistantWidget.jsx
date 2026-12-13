import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Send, X, ArrowRight } from 'lucide-react';
import api from '../services/api';
import { useLocation } from '../context/LocationContext';

const QUICK_PROMPTS = [
  'Recommend Telugu action movies',
  'Movies available in my city today',
  'Tickets under ₹200',
  'Family viewing movies',
];

export const AiAssistantWidget = () => {
  const { selectedCity, userCoords } = useLocation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);
  const [error, setError] = useState(null);

  const askAi = async (promptText) => {
    const q = (promptText ?? query).trim();
    if (!q) return;
    setQuery(q);
    setError(null);
    setLoading(true);
    try {
      const { data } = await api.post('/ai/recommend', {
        query: q,
        cityId: selectedCity?._id,
        latitude: userCoords?.latitude,
        longitude: userCoords?.longitude,
      });
      setResponse(data);
    } catch (err) {
      setError(err.friendlyMessage || 'AI assistant is currently unavailable.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="btn btn-primary"
        style={{
          position: 'fixed',
          bottom: 24,
          right: 24,
          zIndex: 180,
          borderRadius: 999,
          padding: '12px 18px',
          boxShadow: '0 10px 28px rgba(229, 9, 20, 0.45)',
        }}
        aria-label="Open IMovies AI Assistant"
      >
        <Sparkles size={18} />
        <span>AI Movie Guide</span>
      </button>

      {open && (
        <div
          className="card"
          style={{
            position: 'fixed',
            bottom: 82,
            right: 24,
            width: 'min(400px, calc(100vw - 32px))',
            maxHeight: '72vh',
            overflowY: 'auto',
            zIndex: 185,
            background: 'var(--bg-secondary)',
            borderColor: 'var(--border-accent)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={18} style={{ color: 'var(--accent-gold)' }} />
              <h3 style={{ fontSize: '1.05rem' }}>IMovies AI Assistant</h3>
            </div>
            <button type="button" className="btn btn-ghost" style={{ padding: 4 }} onClick={() => setOpen(false)}>
              <X size={18} />
            </button>
          </div>

          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: 10 }}>
            Grounded in live MongoDB shows{selectedCity ? ` for ${selectedCity.name}` : ''}.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                className="pill"
                style={{ fontSize: '0.75rem', padding: '5px 10px' }}
                onClick={() => askAi(p)}
              >
                {p}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askAi();
            }}
            style={{ display: 'flex', gap: 8, marginBottom: 12 }}
          >
            <input
              className="form-input"
              type="text"
              placeholder="Ask e.g. Telugu action under ₹200..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Send size={16} />
            </button>
          </form>

          {loading && (
            <div className="state-box" style={{ padding: 20 }}>
              <div className="spinner" />
              <p style={{ fontSize: '0.85rem' }}>Checking live movies & showtimes...</p>
            </div>
          )}

          {error && <div className="alert alert-error">{error}</div>}

          {!loading && response && (
            <div style={{ display: 'grid', gap: 10 }}>
              <div className="alert alert-info" style={{ marginBottom: 0 }}>
                <span style={{ fontSize: '0.86rem' }}>{response.reply}</span>
              </div>

              {response.recommendations?.map((rec) => (
                <Link
                  key={rec.movieId}
                  to={rec.bookingLink}
                  onClick={() => setOpen(false)}
                  className="card"
                  style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{rec.title}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {rec.genres?.join(', ')} • {rec.languages?.join('/')}
                    </div>
                    {rec.minPrice && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--accent-emerald)', marginTop: 2 }}>
                        From ₹{rec.minPrice} • {rec.nextShows?.length} upcoming show(s)
                      </div>
                    )}
                  </div>
                  <ArrowRight size={16} style={{ color: 'var(--accent-crimson)', flexShrink: 0 }} />
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
};
