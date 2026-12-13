import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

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

  useEffect(() => {
    const loadCities = async () => {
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
    };
    loadCities();
  }, []);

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

  const detectLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    setGpsStatus('requesting');
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setUserCoords(coords);
        setGpsStatus('granted');
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
          setGpsError('Location permission denied. You can still browse theatres by selecting a city.');
        } else {
          setGpsStatus('error');
          setGpsError('Unable to detect your location. Please try again or select a city.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  return (
    <LocationContext.Provider
      value={{
        cities,
        citiesLoading,
        citiesError,
        selectedCity,
        selectCity,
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
