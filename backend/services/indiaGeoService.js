import LocationCache from '../models/LocationCache.js';
import { calculateDistanceKm } from './geoService.js';

const NOMINATIM_HEADERS = {
  'User-Agent': 'IMovies-India-Discovery/1.0 (https://github.com/Cprakashreddy/IMOVIE)',
  'Accept-Language': 'en',
};

let lastNominatimCallMs = 0;

const throttleNominatim = async () => {
  const now = Date.now();
  const waitMs = 1050 - (now - lastNominatimCallMs);
  if (waitMs > 0) {
    await new Promise((r) => setTimeout(r, waitMs));
  }
  lastNominatimCallMs = Date.now();
};

const fetchWithTimeout = async (url, options = {}, timeoutMs = 9000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
};

const extractIndianLocationFields = (item) => {
  const addr = item.address || {};
  const state = addr.state || addr.union_territory || '';
  const district = (addr.state_district || addr.county || '').replace(/\s+district$/i, '').trim();
  const name =
    addr.city ||
    addr.town ||
    addr.village ||
    addr.municipality ||
    addr.suburb ||
    addr.locality ||
    district ||
    (item.display_name ? item.display_name.split(',')[0].trim() : '');

  const pinCode = addr.postcode && /^\d{6}$/.test(addr.postcode.trim()) ? addr.postcode.trim() : '';
  const lat = Number(item.lat);
  const lng = Number(item.lon);

  if (!name || !state || Number.isNaN(lat) || Number.isNaN(lng)) return null;

  let type = 'city';
  if (addr.village) type = 'village';
  else if (addr.town) type = 'town';
  else if (!addr.city && district === name) type = 'district';

  const parts = [name];
  if (district && district.toLowerCase() !== name.toLowerCase()) parts.push(district);
  if (state && state.toLowerCase() !== name.toLowerCase()) parts.push(state);

  return {
    name,
    district,
    state,
    pinCode,
    type,
    source: 'nominatim',
    displayName: parts.join(', '),
    center: {
      type: 'Point',
      coordinates: [lng, lat],
    },
  };
};

export const searchIndiaLocations = async (rawQuery) => {
  const query = String(rawQuery || '').trim();
  if (query.length < 2) return [];

  const cacheKey = `nom_search:${query.toLowerCase()}`;
  const cached = await LocationCache.findOne({ cacheKey }).lean();
  if (cached) return cached.payload;

  const isPinCode = /^\d{6}$/.test(query);
  const params = new URLSearchParams({
    countrycodes: 'in',
    format: 'json',
    addressdetails: '1',
    limit: '12',
  });
  if (isPinCode) {
    params.set('postalcode', query);
  } else {
    params.set('q', query);
  }

  try {
    await throttleNominatim();
    const data = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      { headers: NOMINATIM_HEADERS }
    );

    const seen = new Set();
    const results = [];
    for (const item of Array.isArray(data) ? data : []) {
      const parsed = extractIndianLocationFields(item);
      if (!parsed) continue;
      const dedupeKey = `${parsed.name.toLowerCase()}|${parsed.district.toLowerCase()}|${parsed.state.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      results.push(parsed);
    }

    await LocationCache.findOneAndUpdate(
      { cacheKey },
      { cacheKey, kind: 'nominatim_search', payload: results, createdAt: new Date() },
      { upsert: true }
    );

    return results;
  } catch (err) {
    console.warn('Nominatim search fallback (network/rate):', err.message);
    return [];
  }
};

export const reverseGeocodeIndia = async (latitude, longitude) => {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const cacheKey = `nom_rev:${lat.toFixed(3)},${lng.toFixed(3)}`;

  const cached = await LocationCache.findOne({ cacheKey }).lean();
  if (cached) return cached.payload;

  try {
    await throttleNominatim();
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      format: 'json',
      addressdetails: '1',
      zoom: '12',
    });

    const data = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      { headers: NOMINATIM_HEADERS }
    );

    const parsed = extractIndianLocationFields(data);
    if (parsed) {
      await LocationCache.findOneAndUpdate(
        { cacheKey },
        { cacheKey, kind: 'nominatim_reverse', payload: parsed, createdAt: new Date() },
        { upsert: true }
      );
    }
    return parsed;
  } catch (err) {
    console.warn('Nominatim reverse geocode fallback:', err.message);
    return null;
  }
};

export const discoverOsmTheatres = async (longitude, latitude, radiusKm = 25) => {
  const lng = Number(longitude);
  const lat = Number(latitude);
  const clampedRadiusKm = Math.min(Math.max(Number(radiusKm) || 25, 1), 100);
  const radiusMeters = Math.round(clampedRadiusKm * 1000);

  const cacheKey = `overpass:${lat.toFixed(2)},${lng.toFixed(2)}:${clampedRadiusKm}`;
  const cached = await LocationCache.findOne({ cacheKey }).lean();
  if (cached) {
    return cached.payload.map((t) => ({
      ...t,
      distanceKm: calculateDistanceKm(lng, lat, t.location.coordinates[0], t.location.coordinates[1]),
    }));
  }

  const overpassQuery = `[out:json][timeout:12];(node["amenity"="cinema"](around:${radiusMeters},${lat},${lng});way["amenity"="cinema"](around:${radiusMeters},${lat},${lng});relation["amenity"="cinema"](around:${radiusMeters},${lat},${lng}););out center tags;`;

  try {
    const data = await fetchWithTimeout(
      'https://overpass-api.de/api/interpreter',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': NOMINATIM_HEADERS['User-Agent'],
        },
        body: `data=${encodeURIComponent(overpassQuery)}`,
      },
      12000
    );

    const elements = Array.isArray(data?.elements) ? data.elements : [];
    const results = [];

    for (const el of elements) {
      const tags = el.tags || {};
      const name = tags.name || tags['name:en'];
      if (!name) continue;

      const tLat = el.lat ?? el.center?.lat;
      const tLng = el.lon ?? el.center?.lon;
      if (tLat === undefined || tLng === undefined) continue;

      const addressParts = [
        tags['addr:housenumber'],
        tags['addr:street'],
        tags['addr:suburb'],
        tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
        tags['addr:state'],
        tags['addr:postcode'],
      ].filter(Boolean);

      const address = tags['addr:full'] || addressParts.join(', ') || 'Address listed on OpenStreetMap';
      const screens = Number(tags.screens) || undefined;
      const isMultiplex =
        (screens && screens >= 2) ||
        /pvr|inox|cinepolis|multiplex|imax|asian|carnival|miraj/i.test(name);

      results.push({
        _id: `osm_${el.type}_${el.id}`,
        osmId: `${el.type}/${el.id}`,
        name: name.trim(),
        address,
        cityName: tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || '',
        district: tags['addr:district'] || '',
        state: tags['addr:state'] || '',
        pinCode: tags['addr:postcode'] || '',
        phone: tags['contact:phone'] || tags.phone || '',
        website: tags['contact:website'] || tags.website || '',
        venueType: isMultiplex ? 'Multiplex' : 'Single Screen',
        screens: screens || 1,
        location: {
          type: 'Point',
          coordinates: [Number(tLng), Number(tLat)],
        },
        source: 'openstreetmap',
        isRegistered: false,
        distanceKm: calculateDistanceKm(lng, lat, Number(tLng), Number(tLat)),
      });
    }

    results.sort((a, b) => a.distanceKm - b.distanceKm);

    await LocationCache.findOneAndUpdate(
      { cacheKey },
      { cacheKey, kind: 'overpass_theatres', payload: results, createdAt: new Date() },
      { upsert: true }
    );

    return results;
  } catch (err) {
    console.warn('Overpass theatre discovery fallback:', err.message);
    return [];
  }
};
