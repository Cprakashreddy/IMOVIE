import { useState, useEffect, useCallback } from 'react';
import {
  MapPin,
  Navigation,
  List,
  Map as MapIcon,
  ExternalLink,
  MonitorPlay,
  Phone,
  Globe,
} from 'lucide-react';
import api from '../services/api';
import { useLocation } from '../context/LocationContext';
import { useSocket } from '../context/SocketContext';
import { TheatreMapView } from '../components/TheatreMapView';

const DISTANCE_FILTERS = [
  { label: '5 km', value: 5 },
  { label: '10 km', value: 10 },
  { label: '25 km', value: 25 },
  { label: '50 km', value: 50 },
  { label: '100 km', value: 100 },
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
  const [viewMode, setViewMode] = useState('list');
  const [theatres, setTheatres] = useState([]);
  const [referencePoint, setReferencePoint] = useState(null);
  const [expandedSearch, setExpandedSearch] = useState(false);
  const [attribution, setAttribution] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { subscribe, reconnectTick } = useSocket();

  const fetchTheatres = useCallback(async () => {
    const coords = userCoords
      ? { latitude: userCoords.latitude, longitude: userCoords.longitude, source: 'gps' }
      : selectedCity?.center?.coordinates
        ? {
            latitude: selectedCity.center.coordinates[1],
            longitude: selectedCity.center.coordinates[0],
            source: 'city_center',
          }
        : null;

    if (!coords) {
      setTheatres([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const { data } = await api.get('/theatres/discover', {
        params: {
          longitude: coords.longitude,
          latitude: coords.latitude,
          radius: radiusKm,
          source: coords.source,
        },
      });
      setTheatres(data.theatres || []);
      setReferencePoint(data.referencePoint);
      setExpandedSearch(Boolean(data.expandedSearch));
      setAttribution(data.attribution || '');
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to discover nearby theatres.');
    } finally {
      setLoading(false);
    }
  }, [selectedCity, userCoords, radiusKm]);

  useEffect(() => {
    fetchTheatres();
  }, [fetchTheatres, reconnectTick]);

  useEffect(() => {
    return subscribe('catalog:theatres_updated', fetchTheatres);
  }, [subscribe, fetchTheatres]);

  return (
    <div className="container section">
      <div className="section-header">
        <div>
          <h1 className="section-title">
            <MapPin size={24} style={{ color: 'var(--accent-crimson)' }} />
            <span>
              {userCoords
                ? 'Nearby Theatres (Live GPS)'
                : `Theatres near ${selectedCity?.displayName || selectedCity?.name || 'Your Location'}`}
            </span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
            Showing IMovies-registered cinemas and OpenStreetMap-discovered theatres sorted by nearest distance.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setIsCityModalOpen(true)}
          >
            <MapPin size={16} />
            {selectedCity ? selectedCity.name : 'Select Location'}
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={detectLocation}
            disabled={gpsStatus === 'requesting'}
          >
            <Navigation size={16} />
            {gpsStatus === 'requesting' ? 'Detecting GPS...' : 'Detect My Location'}
          </button>

          {userCoords && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={clearGpsLocation}
            >
              Use Selected City
            </button>
          )}
        </div>
      </div>

      {gpsError && (
        <div className="alert alert-error">
          <span>{gpsError}</span>
        </div>
      )}

      {expandedSearch && (
        <div className="alert alert-info">
          <span>
            No theatres found within {radiusKm} km of this location — showing theatres in nearby towns and cities within 100 km.
          </span>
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
          <p>Discovering nearby theatres across IMovies & OpenStreetMap...</p>
        </div>
      ) : error ? (
        <div className="alert alert-error">{error}</div>
      ) : theatres.length === 0 ? (
        <div className="state-box">
          <p style={{ marginBottom: 12 }}>
            No theatres were found within 100 km in our database or OpenStreetMap for this location.
            OpenStreetMap coverage may be incomplete in some rural areas.
          </p>
          <button type="button" className="btn btn-secondary" onClick={() => setIsCityModalOpen(true)}>
            Try Another Indian City or PIN Code
          </button>
        </div>
      ) : viewMode === 'map' ? (
        <TheatreMapView
          theatres={theatres}
          referencePoint={referencePoint}
          radiusKm={referencePoint?.radiusKm || radiusKm}
        />
      ) : (
        <div className="theatre-grid">
          {theatres.map((theatre) => (
            <div key={theatre._id} className="theatre-card">
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <span className={`tag ${theatre.isRegistered ? 'tag-demo' : ''}`}>
                    {theatre.isRegistered ? 'IMovies Partner' : 'Discovered (OSM)'}
                  </span>
                  <span className="tag tag-distance">{theatre.distanceKm} km away</span>
                </div>

                <h3 style={{ fontSize: '1.12rem', marginBottom: 6 }}>{theatre.name}</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', marginBottom: 8 }}>
                  <MapPin size={14} style={{ display: 'inline', marginRight: 5 }} />
                  {theatre.address}
                </p>

                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 10 }}>
                  {[theatre.cityName, theatre.district, theatre.state, theatre.pinCode]
                    .filter(Boolean)
                    .join(' • ')}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {theatre.venueType && <span className="tag">{theatre.venueType}</span>}
                  {theatre.screens > 0 && (
                    <span className="tag">
                      <MonitorPlay size={13} /> {theatre.screens} Screen{theatre.screens > 1 ? 's' : ''}
                    </span>
                  )}
                  {theatre.phone && (
                    <span className="tag">
                      <Phone size={12} /> {theatre.phone}
                    </span>
                  )}
                  {theatre.website && (
                    <a
                      href={theatre.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="tag"
                      style={{ color: 'var(--accent-sky)' }}
                    >
                      <Globe size={12} /> Website
                    </a>
                  )}
                </div>

                {!theatre.isRegistered && (
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 10 }}>
                    Online ticket booking is not yet enabled for this theatre on IMovies.
                  </p>
                )}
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

      {attribution && (
        <p style={{ marginTop: 24, fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center' }}>
          Location & discovered cinema data: {attribution}. Theatre coverage depends on community & partner listings.
        </p>
      )}
    </div>
  );
};
