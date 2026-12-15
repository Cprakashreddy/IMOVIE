import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { useSocket } from './SocketContext';

const LocationContext = createContext(null);

const STORAGE_KEY_CITY = 'imovies_selected_city';

export const LocationProvider = ({ children }) => {
  const [cities, setCities] = useState([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [citiesError, setCitiesError] = useState(null);

  const [selectedCity, setSelectedCityState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CITY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [userCoords, setUserCoords] = useState(null); // { latitude, longitude }
  const [gpsStatus, setGpsStatus] = useState('idle'); // idle | requesting | granted | denied | error
  const [gpsError, setGpsError] = useState(null);
  const [isCityModalOpen, setIsCityModalOpen] = useState(false);

  const { subscribe, reconnectTick } = useSocket();

  const loadCities = useCallback(async () => {
    try {
      setCitiesLoading(true);
      const { data } = await api.get('/cities');
      setCities(data.cities || []);

      setSelectedCityState((prev) => {
        if (prev && data.cities?.some((c) => c._id === prev._id)) {
          return prev;
        }
        const defaultCity =
          data.cities?.find((c) => c.slug === 'hyderabad') || data.cities?.[0] || null;
        if (defaultCity) {
          localStorage.setItem(STORAGE_KEY_CITY, JSON.stringify(defaultCity));
        }
        return defaultCity;
      });
    } catch (err) {
      setCitiesError(err.friendlyMessage || 'Failed to load cities');
    } finally {
      setCitiesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCities();
  }, [loadCities, reconnectTick]);

  useEffect(() => {
    return subscribe('catalog:cities_updated', loadCities);
  }, [subscribe, loadCities]);

  const selectCity = useCallback((city) => {
    setSelectedCityState(city);
    if (city) {
      localStorage.setItem(STORAGE_KEY_CITY, JSON.stringify(city));
    } else {
      localStorage.removeItem(STORAGE_KEY_CITY);
    }
    setIsCityModalOpen(false);
  }, []);

  const clearGpsLocation = useCallback(() => {
    setUserCoords(null);
    setGpsStatus('idle');
    setGpsError(null);
  }, []);

  const selectIndiaSuggestion = useCallback(
    async (suggestion) => {
      try {
        const { data } = await api.post('/cities/resolve', suggestion);
        if (data.city) {
          selectCity(data.city);
          setCities((prev) =>
            prev.some((c) => c._id === data.city._id) ? prev : [data.city, ...prev]
          );
        }
      } catch (err) {
        setCitiesError(err.friendlyMessage || 'Could not select location.');
      }
    },
    [selectCity]
  );

  const detectLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    setGpsStatus('requesting');
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const coords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setUserCoords(coords);
        setGpsStatus('granted');

        try {
          const { data } = await api.get('/cities/reverse', {
            params: { latitude: coords.latitude, longitude: coords.longitude },
          });
          if (data.city) {
            selectCity(data.city);
            setCities((prev) =>
              prev.some((c) => c._id === data.city._id) ? prev : [data.city, ...prev]
            );
          }
        } catch {
          // Keep GPS coords even if reverse geocoding fails
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
          setGpsError('Location permission denied. You can search any Indian city, district, or PIN code manually.');
        } else {
          setGpsStatus('error');
          setGpsError('Unable to detect your location. Please try again or search manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, [selectCity]);

  return (
    <LocationContext.Provider
      value={{
        cities,
        citiesLoading,
        citiesError,
        selectedCity,
        selectCity,
        selectIndiaSuggestion,
        userCoords,
        gpsStatus,
        gpsError,
        detectLocation,
        clearGpsLocation,
        isCityModalOpen,
        setIsCityModalOpen,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};

export const useLocation = () => {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useLocation must be used inside LocationProvider');
  return ctx;
};
