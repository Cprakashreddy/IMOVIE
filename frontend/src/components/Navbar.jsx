import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Film,
  MapPin,
  Search,
  User,
  LogOut,
  Shield,
  Menu,
  X,
  Ticket,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';

export const Navbar = () => {
  const { isAuthenticated, isAdmin, isOwner, user, logout } = useAuth();
  const { selectedCity, setIsCityModalOpen, userCoords } = useLocation();
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/?search=${encodeURIComponent(q)}` : '/');
    setMobileOpen(false);
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" onClick={() => setMobileOpen(false)}>
          <span className="brand-badge">
            <Film size={20} />
          </span>
          <span>
            I<span style={{ color: 'var(--accent-crimson)' }}>Movies</span>
          </span>
        </Link>

        <div className="nav-controls">
          <button
            type="button"
            className="city-trigger"
            onClick={() => setIsCityModalOpen(true)}
            title="Select City or Detect GPS Location"
          >
            <MapPin size={16} style={{ color: 'var(--accent-crimson)' }} />
            <span>{selectedCity ? selectedCity.name : 'Select City'}</span>
            {userCoords && (
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: 'var(--accent-emerald)',
                }}
                title="GPS Active"
              />
            )}
          </button>

          <form className="nav-search" onSubmit={handleSearchSubmit}>
            <Search size={16} className="nav-search-icon" />
            <input
              type="search"
              placeholder="Search movies, genres, cast..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search movies"
            />
          </form>
        </div>

        <nav className={`nav-links ${mobileOpen ? 'open' : ''}`}>
          <NavLink
            to="/"
            end
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            onClick={() => setMobileOpen(false)}
          >
            Movies
          </NavLink>
          <NavLink
            to="/theatres"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            onClick={() => setMobileOpen(false)}
          >
            Theatres
          </NavLink>

          {isAuthenticated ? (
            <>
              <NavLink
                to="/bookings"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setMobileOpen(false)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Ticket size={15} /> Bookings
                </span>
              </NavLink>

              {isOwner && (
                <NavLink
                  to="/owner"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={() => setMobileOpen(false)}
                >
                  <span style={{ color: 'var(--accent-sky)' }}>Owner Portal</span>
                </NavLink>
              )}

              {isAdmin && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={() => setMobileOpen(false)}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      color: 'var(--accent-gold)',
                    }}
                  >
                    <Shield size={15} /> Admin
                  </span>
                </NavLink>
              )}

              <NavLink
                to="/profile"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setMobileOpen(false)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <User size={15} /> {user?.name?.split(' ')[0]}
                </span>
              </NavLink>

              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '7px 10px' }}
                onClick={() => {
                  logout();
                  setMobileOpen(false);
                  navigate('/');
                }}
                title="Logout"
              >
                <LogOut size={16} />
              </button>
            </>
          ) : (
            <>
              <NavLink
                to="/login"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setMobileOpen(false)}
              >
                Login
              </NavLink>
              <Link
                to="/register"
                className="btn btn-primary"
                style={{ padding: '8px 14px' }}
                onClick={() => setMobileOpen(false)}
              >
                Sign Up
              </Link>
            </>
          )}
        </nav>

        <button
          type="button"
          className="mobile-menu-btn"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
    </header>
  );
};
