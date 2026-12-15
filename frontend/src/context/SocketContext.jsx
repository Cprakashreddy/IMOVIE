import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

const getSocketUrl = () => {
  const apiUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api';
  return apiUrl.replace(/\/api\/?$/, '');
};

export const SocketProvider = ({ children }) => {
  const { token } = useAuth();
  const socketRef = useRef(null);
  const [isConnected, setIsConnected] = useState(false);
  const [reconnectTick, setReconnectTick] = useState(0);
  const hasConnectedOnce = useRef(false);

  useEffect(() => {
    const socket = io(getSocketUrl(), {
      auth: { token: token || undefined },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
      if (hasConnectedOnce.current) {
        setReconnectTick((t) => t + 1);
      }
      hasConnectedOnce.current = true;
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token]);

  const subscribe = useCallback((eventNames, handler) => {
    const socket = socketRef.current;
    if (!socket) return () => {};

    const names = Array.isArray(eventNames) ? eventNames : [eventNames];
    let timer = null;

    const debouncedHandler = (payload) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => handler(payload), 150);
    };

    names.forEach((name) => socket.on(name, debouncedHandler));

    return () => {
      if (timer) clearTimeout(timer);
      names.forEach((name) => socket.off(name, debouncedHandler));
    };
  }, []);

  const joinShowRoom = useCallback((showId) => {
    const socket = socketRef.current;
    if (!socket || !showId) return () => {};

    const join = () => socket.emit('show:join', showId);
    if (socket.connected) join();
    socket.on('connect', join);

    return () => {
      socket.off('connect', join);
      if (socket.connected) {
        socket.emit('show:leave', showId);
      }
    };
  }, []);

  return (
    <SocketContext.Provider
      value={{
        isConnected,
        reconnectTick,
        subscribe,
        joinShowRoom,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
};
