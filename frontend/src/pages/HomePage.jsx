import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Flame, Calendar, Filter, ChevronLeft, ChevronRight } from 'lucide-react';
import api from '../services/api';
import { useLocation } from '../context/LocationContext';
import { useSocket } from '../context/SocketContext';
import { MovieCard } from '../components/MovieCard';

const GENRES = ['All', 'Action', 'Sci-Fi', 'Thriller', 'Drama', 'Crime', 'Romance', 'History'];
const LANGUAGES = ['All', 'Telugu', 'Hindi', 'English', 'Tamil', 'Kannada', 'Malayalam'];

export const HomePage = () => {
  const { selectedCity, setIsCityModalOpen } = useLocation();
  const { subscribe, reconnectTick } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get('search') || '';

  const [genre, setGenre] = useState('All');
  const [language, setLanguage] = useState('All');
  const [movies, setMovies] = useState([]);
  const [slideIdx, setSlideIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchMovies = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {};
      if (selectedCity?._id) params.cityId = selectedCity._id;
      if (genre !== 'All') params.genre = genre;
      if (language !== 'All') params.language = language;
      if (searchQuery.trim()) params.search = searchQuery.trim();

      const { data } = await api.get('/movies', { params });
      setMovies(data.movies || []);
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to load movies.');
    } finally {
      setLoading(false);
    }
  }, [selectedCity?._id, genre, language, searchQuery]);

  useEffect(() => {
    fetchMovies();
  }, [fetchMovies, reconnectTick]);

  useEffect(() => {
    return subscribe(['catalog:movies_updated', 'catalog:shows_updated'], fetchMovies);
  }, [subscribe, fetchMovies]);

  const trendingMovies = useMemo(
    () => movies.filter((m) => m.status === 'trending' || m.status === 'now_showing'),
    [movies]
  );
  const upcomingMovies = useMemo(
    () => movies.filter((m) => m.status === 'upcoming'),
    [movies]
  );

  useEffect(() => {
    if (movies.length <= 1) return undefined;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % movies.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [movies.length]);

  useEffect(() => {
    if (slideIdx >= movies.length) setSlideIdx(0);
  }, [movies.length, slideIdx]);

  return (
    <div>
      {/* Wide Horizontal Banner Carousel */}
      {movies.length > 0 && (
        <section className="banner-carousel-section" aria-label="Featured Movie Banners">
          <div className="banner-carousel-viewport">
            {movies.length > 1 && (
              <>
                <button
                  type="button"
                  className="banner-arrow left"
                  onClick={() => setSlideIdx((prev) => (prev - 1 + movies.length) % movies.length)}
                  aria-label="Previous banner"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  className="banner-arrow right"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % movies.length)}
                  aria-label="Next banner"
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}

            <div
              className="banner-carousel-track"
              style={{
                transform: `translateX(calc(-${slideIdx} * (min(90vw, 1120px) + 16px)))`,
              }}
            >
              {movies.map((movie) => (
                <Link
                  key={movie._id}
                  to={`/movies/${movie._id}`}
                  className="banner-slide"
                  title={movie.title}
                >
                  <img
                    src={
                      movie.backdropUrl ||
                      movie.posterUrl ||
                      'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1400&q=80'
                    }
                    alt={movie.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src =
                        movie.posterUrl ||
                        'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1400&q=80';
                    }}
                  />
                </Link>
              ))}
            </div>
          </div>

          {movies.length > 1 && (
            <div className="banner-dots">
              {movies.map((m, idx) => (
                <button
                  key={m._id}
                  type="button"
                  className={`banner-dot ${idx === slideIdx ? 'active' : ''}`}
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Go to ${m.title}`}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <div className="container section">
        {/* City & Filter Controls */}
        <div className="section-header">
          <div>
            <h2 className="section-title">
              <Flame size={22} style={{ color: 'var(--accent-crimson)' }} />
              <span>
                Trending & Now Showing{' '}
                {selectedCity ? `in ${selectedCity.name}` : ''}
              </span>
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: 4 }}>
              Showing movies with active listings in{' '}
              <button
                type="button"
                onClick={() => setIsCityModalOpen(true)}
                style={{ color: 'var(--accent-sky)', textDecoration: 'underline', fontWeight: 600 }}
              >
                {selectedCity ? `${selectedCity.name}, ${selectedCity.state}` : 'all cities'}
              </button>
              {searchQuery && (
                <>
                  {' '}
                  • Search: <strong>"{searchQuery}"</strong>{' '}
                  <button
                    type="button"
                    onClick={() => setSearchParams({})}
                    style={{ color: 'var(--accent-crimson)', marginLeft: 6 }}
                  >
                    Clear
                  </button>
                </>
              )}
            </p>
          </div>

          <div className="filter-bar">
            <Filter size={16} style={{ color: 'var(--text-muted)' }} />
            <select
              className="select-input"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              aria-label="Filter by genre"
            >
              {GENRES.map((g) => (
                <option key={g} value={g}>
                  Genre: {g}
                </option>
              ))}
            </select>

            <select
              className="select-input"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              aria-label="Filter by language"
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  Language: {l}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Loading / Error / Content */}
        {loading ? (
          <div className="state-box">
            <div className="spinner" />
            <p>Loading movies for {selectedCity?.name || 'your city'}...</p>
          </div>
        ) : error ? (
          <div className="alert alert-error">
            <span>{error}</span>
          </div>
        ) : trendingMovies.length === 0 ? (
          <div className="state-box">
            <p style={{ marginBottom: 12 }}>
              No active movies matched your filters in {selectedCity?.name || 'this city'}.
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setGenre('All');
                setLanguage('All');
                setSearchParams({});
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="movies-grid">
            {trendingMovies.map((movie) => (
              <MovieCard key={movie._id} movie={movie} />
            ))}
          </div>
        )}

        {/* Upcoming Movies Section */}
        <div style={{ marginTop: 56 }}>
          <div className="section-header">
            <h2 className="section-title">
              <Calendar size={22} style={{ color: 'var(--accent-gold)' }} />
              <span>Upcoming Releases</span>
            </h2>
          </div>

          {!loading && upcomingMovies.length === 0 ? (
            <div className="state-box">
              <p>No upcoming movies match the current filter.</p>
            </div>
          ) : (
            <div className="movies-grid">
              {upcomingMovies.map((movie) => (
                <MovieCard key={movie._id} movie={movie} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
