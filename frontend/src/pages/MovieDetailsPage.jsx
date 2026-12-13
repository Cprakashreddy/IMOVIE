import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Star, Clock, Calendar, MapPin, Ticket } from 'lucide-react';
import api from '../services/api';
import { useLocation } from '../context/LocationContext';

const getUpcomingDates = () => {
  return [0, 1, 2].map((offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return {
      iso: d.toISOString().slice(0, 10),
      label:
        offset === 0
          ? 'Today'
          : offset === 1
            ? 'Tomorrow'
            : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
    };
  });
};

export const MovieDetailsPage = () => {
  const { id } = useParams();
  const { selectedCity, setIsCityModalOpen } = useLocation();
  const dates = useMemo(() => getUpcomingDates(), []);

  const [selectedDate, setSelectedDate] = useState(dates[0].iso);
  const [movie, setMovie] = useState(null);
  const [shows, setShows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadDetails = async () => {
      try {
        setLoading(true);
        setError(null);
        const movieRes = await api.get(`/movies/${id}`);
        setMovie(movieRes.data.movie);

        if (selectedCity?._id) {
          const showsRes = await api.get('/shows', {
            params: {
              movieId: id,
              cityId: selectedCity._id,
              date: selectedDate,
            },
          });
          setShows(showsRes.data.shows || []);
        } else {
          setShows([]);
        }
      } catch (err) {
        setError(err.friendlyMessage || 'Unable to load movie details.');
      } finally {
        setLoading(false);
      }
    };
    loadDetails();
  }, [id, selectedCity?._id, selectedDate]);

  const showsByTheatre = useMemo(() => {
    const map = new Map();
    for (const show of shows) {
      const tId = show.theatreId?._id;
      if (!tId) continue;
      if (!map.has(tId)) {
        map.set(tId, { theatre: show.theatreId, shows: [] });
      }
      map.get(tId).shows.push(show);
    }
    return Array.from(map.values());
  }, [shows]);

  if (loading) {
    return (
      <div className="container section">
        <div className="state-box">
          <div className="spinner" />
          <p>Loading movie and showtimes...</p>
        </div>
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="container section">
        <div className="alert alert-error">{error || 'Movie not found.'}</div>
        <Link to="/" className="btn btn-secondary">
          <ArrowLeft size={16} /> Back to Movies
        </Link>
      </div>
    );
  }

  return (
    <div>
      <section className="hero" style={{ minHeight: 380 }}>
        <div className="hero-backdrop" style={{ backgroundImage: `url(${movie.backdropUrl})` }} />
        <div className="hero-gradient" />
        <div className="container" style={{ position: 'relative', zIndex: 2 }}>
          <Link to="/" className="btn btn-ghost" style={{ marginBottom: 18, paddingLeft: 0 }}>
            <ArrowLeft size={16} /> Back to Movies
          </Link>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'flex-end' }}>
            <img
              src={movie.posterUrl}
              alt={movie.title}
              style={{
                width: 190,
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
                boxShadow: 'var(--shadow-card)',
              }}
            />
            <div style={{ flex: 1, minWidth: 260 }}>
              <h1 className="hero-title">{movie.title}</h1>
              {movie.tagline && (
                <p style={{ color: 'var(--accent-gold)', fontStyle: 'italic', marginBottom: 10 }}>
                  "{movie.tagline}"
                </p>
              )}
              <div className="hero-meta">
                {movie.rating > 0 && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent-gold)', fontWeight: 700 }}>
                    <Star size={16} fill="currentColor" /> {movie.rating.toFixed(1)}
                  </span>
                )}
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Clock size={15} /> {movie.durationMinutes} mins
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Calendar size={15} /> {new Date(movie.releaseDate).toLocaleDateString('en-IN')}
                </span>
                <span className="tag">{movie.certificate}</span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                {movie.genres?.map((g) => (
                  <span key={g} className="tag">
                    {g}
                  </span>
                ))}
                {movie.formats?.map((f) => (
                  <span key={f} className="tag" style={{ borderColor: 'var(--border-accent)' }}>
                    {f}
                  </span>
                ))}
              </div>

              <p className="hero-desc" style={{ marginBottom: 10 }}>
                {movie.description}
              </p>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                <strong>Cast:</strong> {movie.cast?.join(', ')} • <strong>Languages:</strong>{' '}
                {movie.languages?.join(', ')}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="container section">
        <div className="section-header">
          <div>
            <h2 className="section-title">
              <Ticket size={20} style={{ color: 'var(--accent-crimson)' }} />
              <span>Select Showtime in {selectedCity?.name || 'Your City'}</span>
            </h2>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {dates.map((d) => (
              <button
                key={d.iso}
                type="button"
                className={`pill ${selectedDate === d.iso ? 'active' : ''}`}
                onClick={() => setSelectedDate(d.iso)}
              >
                {d.label}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '7px 14px', fontSize: '0.85rem' }}
              onClick={() => setIsCityModalOpen(true)}
            >
              <MapPin size={14} /> Switch City
            </button>
          </div>
        </div>

        {movie.status === 'upcoming' ? (
          <div className="state-box">
            <p>
              <strong>Coming Soon!</strong> Advance ticket bookings will open closer to{' '}
              {new Date(movie.releaseDate).toLocaleDateString('en-IN')}.
            </p>
          </div>
        ) : showsByTheatre.length === 0 ? (
          <div className="state-box">
            <p style={{ marginBottom: 12 }}>
              No shows scheduled for this movie in <strong>{selectedCity?.name}</strong> on{' '}
              {selectedDate}.
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setIsCityModalOpen(true)}
            >
              Try Another City
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            {showsByTheatre.map(({ theatre, shows: theatreShows }) => (
              <div key={theatre._id} className="card">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    marginBottom: 14,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <h3 style={{ fontSize: '1.1rem' }}>{theatre.name}</h3>
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                      <MapPin size={13} style={{ display: 'inline', marginRight: 4 }} />
                      {theatre.address}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                  {theatreShows.map((show) => (
                    <Link
                      key={show._id}
                      to={`/shows/${show._id}/seats`}
                      className="showtime-pill"
                    >
                      <span>{show.startTime}</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                        {show.screenId?.name?.split(' - ')[0]} • ₹{show.pricing?.Regular}+
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
