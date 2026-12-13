import { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Flame, Calendar, MapPin, Star, Sparkles, Filter } from 'lucide-react';
import api from '../services/api';
import { useLocation } from '../context/LocationContext';
import { MovieCard } from '../components/MovieCard';

const GENRES = ['All', 'Action', 'Sci-Fi', 'Thriller', 'Drama', 'Crime', 'Romance', 'History'];
const LANGUAGES = ['All', 'Telugu', 'Hindi', 'English', 'Tamil', 'Kannada', 'Malayalam'];

export const HomePage = () => {
  const { selectedCity, setIsCityModalOpen } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get('search') || '';

  const [genre, setGenre] = useState('All');
  const [language, setLanguage] = useState('All');
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchMovies = async () => {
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
    };
    fetchMovies();
  }, [selectedCity?._id, genre, language, searchQuery]);

  const trendingMovies = useMemo(
    () => movies.filter((m) => m.status === 'trending' || m.status === 'now_showing'),
    [movies]
  );
  const upcomingMovies = useMemo(
    () => movies.filter((m) => m.status === 'upcoming'),
    [movies]
  );

  const featured = trendingMovies[0] || movies[0];

  return (
    <div>
      {/* Hero Banner */}
      {featured && (
        <section className="hero">
          <div
            className="hero-backdrop"
            style={{ backgroundImage: `url(${featured.backdropUrl})` }}
          />
          <div className="hero-gradient" />
          <div className="container hero-content">
            <div className="hero-eyebrow">
              <Sparkles size={14} />
              <span>
                Featured in {selectedCity ? selectedCity.name : 'India'}
              </span>
            </div>
            <h1 className="hero-title">{featured.title}</h1>
            <div className="hero-meta">
              {featured.rating > 0 && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent-gold)', fontWeight: 700 }}>
                  <Star size={16} fill="currentColor" /> {featured.rating.toFixed(1)}/10
                </span>
              )}
              <span>{featured.genres?.join(' • ')}</span>
              <span>{featured.languages?.join(', ')}</span>
              <span className="tag">{featured.certificate}</span>
            </div>
            <p className="hero-desc">{featured.description}</p>
            <div className="hero-actions">
              <Link to={`/movies/${featured._id}`} className="btn btn-primary">
                View Showtimes & Details
              </Link>
              <Link to="/theatres" className="btn btn-secondary">
                <MapPin size={16} /> Nearby Theatres
              </Link>
            </div>
          </div>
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
