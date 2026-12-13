import { useState } from 'react';
import { MapPin, Navigation, ExternalLink } from 'lucide-react';

/**
 * Interactive Map View with configurable provider support (Google Maps / Mapbox)
 * and a zero-dependency interactive Geo-Radar SVG fallback when API keys are unavailable.
 */
export const TheatreMapView = ({ theatres, referencePoint, radiusKm }) => {
  const [selectedTheatre, setSelectedTheatre] = useState(theatres?.[0] || null);

  const mapProvider = import.meta.env.VITE_MAP_PROVIDER || 'fallback';
  const googleKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const mapboxToken = import.meta.env.VITE_MAPBOX_TOKEN;

  const refLng = referencePoint?.longitude ?? 78.4867;
  const refLat = referencePoint?.latitude ?? 17.385;

  // Optional Google Maps Embed when API key is configured
  if (mapProvider === 'google' && googleKey) {
    const queryTarget = selectedTheatre
      ? `${selectedTheatre.location.coordinates[1]},${selectedTheatre.location.coordinates[0]}`
      : `${refLat},${refLng}`;
    return (
      <div className="map-container" style={{ padding: 0 }}>
        <iframe
          title="IMovies Google Maps View"
          width="100%"
          height="460"
          style={{ border: 0, borderRadius: 12 }}
          loading="lazy"
          allowFullScreen
          src={`https://www.google.com/maps/embed/v1/place?key=${googleKey}&q=${encodeURIComponent(queryTarget)}`}
        />
      </div>
    );
  }

  // Optional Mapbox Static Preview when token is configured
  if (mapProvider === 'mapbox' && mapboxToken) {
    const pins = theatres
      .slice(0, 10)
      .map((t) => `pin-s+e50914(${t.location.coordinates[0]},${t.location.coordinates[1]})`)
      .join(',');
    const staticUrl = `https://api.mapbox.com/styles/v1/mapbox/dark-v11/static/${pins ? `${pins}/` : ''}${refLng},${refLat},11,0/900x450@2x?access_token=${mapboxToken}`;
    return (
      <div className="map-container">
        <img
          src={staticUrl}
          alt="Mapbox Theatre Locations"
          style={{ width: '100%', height: 420, objectFit: 'cover', borderRadius: 10 }}
        />
      </div>
    );
  }

  // Working Fallback: Interactive SVG Geo-Radar Plot
  const maxDist = Math.max(
    radiusKm || 25,
    ...theatres.map((t) => t.distanceKm || 1),
    5
  );

  const projectPoint = (tLng, tLat) => {
    const dLatKm = (tLat - refLat) * 111;
    const dLngKm = (tLng - refLng) * 111 * Math.cos((refLat * Math.PI) / 180);
    const scale = 155 / maxDist;
    const x = Math.max(30, Math.min(370, 200 + dLngKm * scale));
    const y = Math.max(30, Math.min(370, 200 - dLatKm * scale));
    return { x, y };
  };

  return (
    <div className="map-container">
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 20,
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <svg
            viewBox="0 0 400 400"
            style={{ width: '100%', maxWidth: 380, height: 'auto' }}
            aria-label="Interactive Theatre Proximity Map"
          >
            {/* Distance Rings */}
            {[0.25, 0.5, 0.75, 1].map((ratio, idx) => (
              <g key={idx}>
                <circle
                  cx="200"
                  cy="200"
                  r={155 * ratio}
                  fill="none"
                  stroke="rgba(255,255,255,0.09)"
                  strokeDasharray="4 4"
                />
                <text
                  x="204"
                  y={200 - 155 * ratio + 12}
                  fill="#6f7c99"
                  fontSize="10"
                >
                  {Math.round(maxDist * ratio)} km
                </text>
              </g>
            ))}

            {/* Crosshairs */}
            <line x1="200" y1="20" x2="200" y2="380" stroke="rgba(255,255,255,0.06)" />
            <line x1="20" y1="200" x2="380" y2="200" stroke="rgba(255,255,255,0.06)" />

            {/* Reference Point (User GPS or City Center) */}
            <circle cx="200" cy="200" r="8" fill="#38bdf8" />
            <circle cx="200" cy="200" r="16" fill="rgba(56, 189, 248, 0.2)" />

            {/* Theatre Pins */}
            {theatres.map((theatre, idx) => {
              const [tLng, tLat] = theatre.location.coordinates;
              const { x, y } = projectPoint(tLng, tLat);
              const isSelected = selectedTheatre?._id === theatre._id;
              return (
                <g
                  key={theatre._id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedTheatre(theatre)}
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected ? 11 : 8}
                    fill={isSelected ? '#f5c518' : '#e50914'}
                    stroke="#090b10"
                    strokeWidth="2"
                  />
                  <text
                    x={x}
                    y={y + 3.5}
                    textAnchor="middle"
                    fill="#fff"
                    fontSize="9"
                    fontWeight="700"
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}
          </svg>

          <div style={{ display: 'flex', gap: 16, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#38bdf8' }} />
              {referencePoint?.source === 'gps' ? 'Your GPS Location' : 'City Center'}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#e50914' }} />
              Theatre Pin
            </span>
          </div>
        </div>

        {/* Selected Theatre Inspector */}
        <div>
          <div className="alert alert-info" style={{ marginBottom: 14 }}>
            <Navigation size={16} />
            <span>
              Interactive Map Fallback Active (configure <code>VITE_GOOGLE_MAPS_API_KEY</code> or{' '}
              <code>VITE_MAPBOX_TOKEN</code> to switch providers).
            </span>
          </div>

          {selectedTheatre ? (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 8 }}>
                <span className="tag tag-distance">{selectedTheatre.distanceKm} km away</span>
              </div>
              <h3 style={{ fontSize: '1.15rem', marginBottom: 6 }}>{selectedTheatre.name}</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: 12 }}>
                <MapPin size={14} style={{ display: 'inline', marginRight: 5 }} />
                {selectedTheatre.address}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
                {selectedTheatre.amenities?.map((a) => (
                  <span key={a} className="tag">
                    {a}
                  </span>
                ))}
              </div>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedTheatre.location.coordinates[1]},${selectedTheatre.location.coordinates[0]}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ width: '100%' }}
              >
                <ExternalLink size={16} /> Open Directions in Google Maps
              </a>
            </div>
          ) : (
            <div className="state-box">Select a pin on the map to inspect theatre details.</div>
          )}
        </div>
      </div>
    </div>
  );
};
