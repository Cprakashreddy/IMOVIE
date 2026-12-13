import { useState, useEffect } from 'react';
import {
  MapPin,
  Navigation,
  List,
  Map as MapIcon,
  ExternalLink,
  MonitorPlay,
} from 'lucide-react';
import api from '../services/api';
import { useLocation } from '../context/LocationContext';
import { TheatreMapView } from '../components/TheatreMapView';

const DISTANCE_FILTERS = [
  { label: 'All in City', value: null },
  { label: '5 km', value: 5 },
  { label: '10 km', value: 10 },
  { label: '25 km', value: 25 },
  { label: '50 km', value: 50 },
];

export const TheatresPage = () => {
  const {
    selectedCity,
    setIsCityModalOpen,
    userCoords,
    gpsStatus,
    gpsError,
    detectLocation,
    clearGpsLocation,
  } = useLocation();

  const [radiusKm, setRadiusKm] = useState(25);
  const [viewMode, setViewMode] = useState('list'); // list | map
  const [useGpsNearby, setUseGpsNearby] = useState(false);
  const [theatres, setTheatres] = useState([]);
  const [referencePoint, setReferencePoint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (userCoords && gpsStatus === 'granted') {
      setUseGpsNearby(true);
    }
  }, [userCoords, gpsStatus]);

  useEffect(() => {
    const fetchTheatres = async () => {
      try {
        setLoading(true);
        setError(null);

        if (useGpsNearby && userCoords) {
          const params = {
            longitude: userCoords.longitude,
            latitude: userCoords.latitude,
            radius: radiusKm || 50,
          };
          const { data } = await api.get('/theatres/nearby', { params });
          setTheatres(data.theatres || []);
          setReferencePoint(data.referencePoint);
        } else if (selectedCity?._id) {
          const params = { cityId: selectedCity._id };
          if (radiusKm) params.radius = radiusKm;
          if (userCoords) {
            params.longitude = userCoords.longitude;
            params.latitude = userCoords.latitude;
          }
          const { data } = await api.get('/theatres', { params });
          setTheatres(data.theatres || []);
          setReferencePoint(data.referencePoint);
        } else {
          setTheatres([]);
        }
      } catch (err) {
        setError(err.friendlyMessage || 'Failed to load theatres.');
      } finally {
        setLoading(false);
      }
    };

    fetchTheatres();
  }, [selectedCity?._id, userCoords, useGpsNearby, radiusKm]);

  return (
    <div className="container section">
      <div className="section-header">
        <div>
          <h1 className="section-title">
            <MapPin size={24} style={{ color: 'var(--accent-crimson)' }} />
            <span>
              {useGpsNearby && userCoords
                ? 'Nearby Theatres (Live GPS)'
                : `Theatres in ${selectedCity?.name || 'Selected City'}`}
            </span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
            Sorted by distance from{' '}
            {referencePoint?.source === 'gps'
              ? 'your GPS coordinates'
              : `${selectedCity?.name || 'city'} center`}
            .
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setUseGpsNearby(false);
              setIsCityModalOpen(true);
            }}
          >
            <MapPin size={16} />
            {selectedCity ? selectedCity.name : 'Select City'}
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={detectLocation}
            disabled={gpsStatus === 'requesting'}
          >
            <Navigation size={16} />
            {gpsStatus === 'requesting' ? 'Detecting GPS...' : 'Use My GPS'}
          </button>

          {useGpsNearby && userCoords && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setUseGpsNearby(false);
                clearGpsLocation();
              }}
            >
              Switch to City Mode
            </button>
          )}
        </div>
      </div>

      {gpsError && (
        <div className="alert alert-error">
          <span>{gpsError}</span>
        </div>
      )}

      {/* Distance Filter Pills & List/Map View Toggle */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 24,
        }}
      >
        <div className="filter-bar">
          {DISTANCE_FILTERS.map((df) => (
            <button
              key={df.label}
              type="button"
              className={`pill ${radiusKm === df.value ? 'active' : ''}`}
              onClick={() => setRadiusKm(df.value)}
            >
              {df.label}
            </button>
          ))}
        </div>

        <div className="filter-bar">
          <button
            type="button"
            className={`pill ${viewMode === 'list' ? 'active' : ''}`}
            onClick={() => setViewMode('list')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <List size={15} /> List View
            </span>
          </button>
          <button
            type="button"
            className={`pill ${viewMode === 'map' ? 'active' : ''}`}
            onClick={() => setViewMode('map')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <MapIcon size={15} /> Map View
            </span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="state-box">
          <div className="spinner" />
          <p>Searching theatres and calculating distances...</p>
        </div>
      ) : error ? (
        <div className="alert alert-error">{error}</div>
      ) : theatres.length === 0 ? (
        <div className="state-box">
          <p style={{ marginBottom: 12 }}>
            No theatres found within {radiusKm ? `${radiusKm} km` : 'this city'}. Try increasing the
            distance filter to 50 km or selecting All in City.
          </p>
          <button type="button" className="btn btn-secondary" onClick={() => setRadiusKm(null)}>
            Show All Theatres in {selectedCity?.name || 'City'}
          </button>
        </div>
      ) : viewMode === 'map' ? (
        <TheatreMapView
          theatres={theatres}
          referencePoint={referencePoint}
          radiusKm={radiusKm || 50}
        />
      ) : (
        <div className="theatre-grid">
          {theatres.map((theatre) => (
            <div key={theatre._id} className="theatre-card">
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <span className="tag tag-distance">{theatre.distanceKm} km away</span>
                </div>

                <h3 style={{ fontSize: '1.12rem', marginBottom: 6 }}>{theatre.name}</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: 12 }}>
                  <MapPin size={14} style={{ display: 'inline', marginRight: 5 }} />
                  {theatre.address}
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <span className="tag">
                    <MonitorPlay size={13} /> {theatre.screens} Screens
                  </span>
                  {theatre.amenities?.map((a) => (
                    <span key={a} className="tag">
                      {a}
                    </span>
                  ))}
                </div>
              </div>

              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${theatre.location.coordinates[1]},${theatre.location.coordinates[0]}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary"
                style={{ width: '100%' }}
              >
                <ExternalLink size={16} /> Get Directions
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
