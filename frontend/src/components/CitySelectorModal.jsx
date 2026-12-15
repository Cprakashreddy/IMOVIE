import { useState, useEffect, useMemo } from 'react';
import { MapPin, Navigation, Search, X, Check } from 'lucide-react';
import api from '../services/api';
import { useLocation } from '../context/LocationContext';
import { useDebounce } from '../hooks/useDebounce';

export const CitySelectorModal = () => {
  const {
    cities,
    selectedCity,
    selectCity,
    selectIndiaSuggestion,
    isCityModalOpen,
    setIsCityModalOpen,
    detectLocation,
    gpsStatus,
    gpsError,
    userCoords,
  } = useLocation();

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 350);
  const [indiaSuggestions, setIndiaSuggestions] = useState([]);
  const [searchingIndia, setSearchingIndia] = useState(false);

  const filteredCities = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cities;
    return cities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.district || '').toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q) ||
        (c.pinCode || '').includes(q)
    );
  }, [cities, query]);

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (!isCityModalOpen || q.length < 2) {
      setIndiaSuggestions([]);
      return;
    }

    let cancelled = false;
    const runSearch = async () => {
      try {
        setSearchingIndia(true);
        const { data } = await api.get('/cities', { params: { search: q } });
        if (!cancelled) {
          setIndiaSuggestions(data.suggestions || []);
        }
      } catch {
        if (!cancelled) setIndiaSuggestions([]);
      } finally {
        if (!cancelled) setSearchingIndia(false);
      }
    };
    runSearch();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, isCityModalOpen]);

  if (!isCityModalOpen) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={() => setIsCityModalOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Select Location"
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
            <h2 style={{ fontSize: '1.3rem', fontWeight: 700 }}>Choose Your Location (All India)</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              Search any Indian city, district, town, village, or 6-digit PIN code across all 28 states & 8 UTs.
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
              placeholder="Search city, district, town, or PIN code (e.g. Nellore, 516115)..."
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
            {gpsStatus === 'requesting' ? 'Detecting...' : 'Detect My Location'}
          </button>
        </div>

        {userCoords && (
          <div className="alert alert-success" style={{ marginBottom: 12 }}>
            <Navigation size={16} />
            <span>
              GPS detected ({userCoords.latitude.toFixed(4)}, {userCoords.longitude.toFixed(4)})
              {selectedCity ? ` — ${selectedCity.displayName || `${selectedCity.name}, ${selectedCity.state}`}` : ''}.
            </span>
          </div>
        )}

        {gpsError && (
          <div className="alert alert-error" style={{ marginBottom: 12 }}>
            <span>{gpsError}</span>
          </div>
        )}

        {filteredCities.length > 0 && (
          <>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 6 }}>
              {query.trim() ? 'Matching Saved Locations' : 'Popular & Saved Indian Locations'}
            </div>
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
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 3 }}>
                      {[city.district, city.state, city.pinCode].filter(Boolean).join(' • ')}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {searchingIndia && (
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 14 }}>
            Searching across India...
          </p>
        )}

        {indiaSuggestions.length > 0 && (
          <>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 16 }}>
              India-Wide Suggestions (OpenStreetMap)
            </div>
            <div className="city-grid">
              {indiaSuggestions.map((s, idx) => (
                <button
                  key={`${s.displayName}-${idx}`}
                  type="button"
                  className="city-option"
                  onClick={() => selectIndiaSuggestion(s)}
                >
                  <div style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <MapPin size={14} style={{ color: 'var(--accent-sky)' }} />
                    {s.name}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 3 }}>
                    {[s.district, s.state, s.pinCode].filter(Boolean).join(' • ')}
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {!searchingIndia && filteredCities.length === 0 && indiaSuggestions.length === 0 && (
          <div className="state-box" style={{ padding: 28, marginTop: 12 }}>
            <p>No locations matched "{query}". Try a city, district, or 6-digit Indian PIN code.</p>
          </div>
        )}
      </div>
    </div>
  );
};
