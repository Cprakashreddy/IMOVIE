import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Star, Clock, Calendar, MapPin, Ticket, Play, X, ExternalLink } from 'lucide-react';
import api from '../services/api';
import { useLocation } from '../context/LocationContext';
import { useSocket } from '../context/SocketContext';

const getYouTubeId = (url) => {
  if (!url) return null;
  const match = String(url).match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
};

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
  const { subscribe, reconnectTick } = useSocket();
  const dates = useMemo(() => getUpcomingDates(), []);

  const [selectedDate, setSelectedDate] = useState(dates[0].iso);
  const [movie, setMovie] = useState(null);
  const [shows, setShows] = useState([]);
  const [discoveredTheatres, setDiscoveredTheatres] = useState([]);
  const [nearbyRadiusKm, setNearbyRadiusKm] = useState(25);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDetails = useCallback(async () => {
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

        if (selectedCity.center?.coordinates) {
          const discRes = await api.get('/theatres/discover', {
            params: {
              longitude: selectedCity.center.coordinates[0],
              latitude: selectedCity.center.coordinates[1],
              radius: nearbyRadiusKm,
              source: 'city_center',
            },
          });
          setDiscoveredTheatres((discRes.data.theatres || []).filter((t) => !t.isRegistered));
        }
      } else {
        setShows([]);
        setDiscoveredTheatres([]);
      }
    } catch (err) {
      setError(err.friendlyMessage || 'Unable to load movie details.');
    } finally {
      setLoading(false);
    }
  }, [id, selectedCity, selectedDate, nearbyRadiusKm]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails, reconnectTick]);

  useEffect(() => {
    return subscribe(['catalog:movies_updated', 'catalog:shows_updated'], loadDetails);
  }, [subscribe, loadDetails]);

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

  const youtubeId = getYouTubeId(movie.trailerUrl);

  return (
    <div>
      <section className="hero" style={{ minHeight: 380 }}>
        {youtubeId ? (
          <div
            className="hero-backdrop"
            style={{ overflow: 'hidden', pointerEvents: 'none', filter: 'brightness(0.85)' }}
          >
            <iframe
              title={`${movie.title} Trailer Background`}
              src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&mute=1&loop=1&playlist=${youtubeId}&controls=0&showinfo=0&rel=0&modestbranding=1`}
              allow="autoplay; encrypted-media"
              style={{
                width: '100%',
                height: '180%',
                border: 0,
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                pointerEvents: 'none',
              }}
            />
          </div>
        ) : (
          <div className="hero-backdrop" style={{ backgroundImage: `url(${movie.backdropUrl})` }} />
        )}
        <div
          className="hero-gradient"
          style={
            youtubeId
              ? {
                  background:
                    'linear-gradient(90deg, rgba(9, 11, 16, 0.72) 0%, rgba(9, 11, 16, 0.38) 55%, rgba(9, 11, 16, 0.12) 100%), linear-gradient(180deg, rgba(9, 11, 16, 0.1) 0%, #090b10 100%)',
                }
              : undefined
          }
        />
        <div className="container" style={{ position: 'relative', zIndex: 2 }}>
          <Link to="/" className="btn btn-ghost" style={{ marginBottom: 18, paddingLeft: 0 }}>
            <ArrowLeft size={16} /> Back to Movies
          </Link>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'flex-end' }}>
            <img
              src={
                movie.posterUrl ||
                'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=80'
              }
              alt={movie.title}
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src =
                  'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=80';
              }}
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

              {youtubeId && (
                <div style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setTrailerOpen(true)}
                  >
                    <Play size={16} fill="currentColor" /> Watch Trailer
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {trailerOpen && youtubeId && (
        <div
          className="modal-backdrop"
          onClick={() => setTrailerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Watch Trailer"
        >
          <div
            className="modal-panel"
            style={{ maxWidth: 860, padding: 16 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontSize: '1.15rem' }}>{movie.title} — Official Trailer</h3>
              <button type="button" className="btn btn-ghost" onClick={() => setTrailerOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div style={{ position: 'relative', paddingBottom: '56.25%', height: 0, overflow: 'hidden', borderRadius: 10 }}>
              <iframe
                title={`${movie.title} Official Trailer`}
                src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0`}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 0 }}
              />
            </div>
          </div>
        </div>
      )}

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

        {discoveredTheatres.length > 0 && (
          <div style={{ marginTop: 42 }}>
            <div className="section-header">
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                  Other Nearby Cinemas in {selectedCity?.name} (Discovered via OpenStreetMap)
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  These local theatres are not yet registered with IMovies for online seat booking.
                </p>
              </div>
              <div className="filter-bar">
                {[5, 10, 25, 50, 100].map((km) => (
                  <button
                    key={km}
                    type="button"
                    className={`pill ${nearbyRadiusKm === km ? 'active' : ''}`}
                    onClick={() => setNearbyRadiusKm(km)}
                  >
                    {km} km
                  </button>
                ))}
              </div>
            </div>

            <div className="theatre-grid">
              {discoveredTheatres.slice(0, 6).map((t) => (
                <div key={t._id} className="theatre-card">
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                      <span className="tag">Discovered (OSM)</span>
                      <span className="tag tag-distance">{t.distanceKm} km away</span>
                    </div>
                    <h4 style={{ fontSize: '1.02rem', marginBottom: 4 }}>{t.name}</h4>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{t.address}</p>
                  </div>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${t.location.coordinates[1]},${t.location.coordinates[0]}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary"
                    style={{ width: '100%' }}
                  >
                    <ExternalLink size={15} /> Get Directions
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
