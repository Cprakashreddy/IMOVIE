import { Link } from 'react-router-dom';
import { Star, Clock } from 'lucide-react';

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=80';

export const MovieCard = ({ movie }) => {
  const statusLabel =
    movie.status === 'upcoming'
      ? 'Upcoming'
      : movie.status === 'trending'
        ? 'Trending'
        : 'Now Showing';

  return (
    <Link to={`/movies/${movie._id}`} className="movie-card">
      <div className="movie-poster-wrap">
        <img
          src={movie.posterUrl || FALLBACK_POSTER}
          alt={movie.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(e) => {
            if (e.currentTarget.src !== FALLBACK_POSTER) {
              e.currentTarget.src = FALLBACK_POSTER;
            }
          }}
        />
        <span className="movie-badge">{statusLabel}</span>
        {movie.rating > 0 && (
          <span className="movie-rating">
            <Star size={13} fill="currentColor" />
            {movie.rating.toFixed(1)}
          </span>
        )}
      </div>

      <div className="movie-card-body">
        <h3 className="movie-card-title">{movie.title}</h3>
        <div className="movie-card-meta">
          {movie.genres?.slice(0, 2).join(' • ')} • {movie.certificate}
        </div>
        <div
          className="movie-card-meta"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 6 }}
        >
          <span>{movie.languages?.slice(0, 2).join(', ')}</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Clock size={12} /> {movie.durationMinutes}m
          </span>
        </div>
      </div>
    </Link>
  );
};
