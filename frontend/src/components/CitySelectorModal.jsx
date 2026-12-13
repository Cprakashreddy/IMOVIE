import { useState, useMemo } from 'react';
import { MapPin, Navigation, Search, X, Check } from 'lucide-react';
import { useLocation } from '../context/LocationContext';

export const CitySelectorModal = () => {
  const {
    cities,
    selectedCity,
    selectCity,
    isCityModalOpen,
    setIsCityModalOpen,
    detectLocation,
    gpsStatus,
    gpsError,
    userCoords,
  } = useLocation();

  const [query, setQuery] = useState('');

  const filteredCities = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cities;
    return cities.filter(
      (c) => c.name.toLowerCase().includes(q) || c.state.toLowerCase().includes(q)
    );
  }, [cities, query]);

  if (!isCityModalOpen) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={() => setIsCityModalOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Select City"
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 16,
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 700 }}>Choose Your City</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              Movies and theatres update automatically for your selected city.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setIsCityModalOpen(false)}
            aria-label="Close city modal"
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <div className="nav-search" style={{ flex: 1, minWidth: 200 }}>
            <Search size={16} className="nav-search-icon" />
            <input
              type="text"
              placeholder="Search Hyderabad, Rajampet, Kadapa, Mumbai..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={detectLocation}
            disabled={gpsStatus === 'requesting'}
          >
            <Navigation size={16} style={{ color: 'var(--accent-sky)' }} />
            {gpsStatus === 'requesting' ? 'Detecting...' : 'Detect GPS'}
          </button>
        </div>

        {userCoords && (
          <div className="alert alert-success" style={{ marginBottom: 12 }}>
            <Navigation size={16} />
            <span>
              GPS coordinates active ({userCoords.latitude.toFixed(4)}, {userCoords.longitude.toFixed(4)}).
              Nearby theatre distances use your live location.
            </span>
          </div>
        )}

        {gpsError && (
          <div className="alert alert-error" style={{ marginBottom: 12 }}>
            <span>{gpsError}</span>
          </div>
        )}

        {filteredCities.length === 0 ? (
          <div className="state-box" style={{ padding: 28 }}>
            <p>No cities matched "{query}". Try another Indian city name.</p>
          </div>
        ) : (
          <div className="city-grid">
            {filteredCities.map((city) => {
              const isSelected = selectedCity?._id === city._id;
              return (
                <button
                  key={city._id}
                  type="button"
                  className={`city-option ${isSelected ? 'selected' : ''}`}
                  onClick={() => selectCity(city)}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <MapPin size={14} style={{ color: 'var(--accent-crimson)' }} />
                      {city.name}
                    </span>
                    {isSelected && <Check size={15} style={{ color: 'var(--accent-emerald)' }} />}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 3 }}>
                    {city.state}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
