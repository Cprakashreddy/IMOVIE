import { User, Mail, Phone, Shield, MapPin, CheckCircle2, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';

export const ProfilePage = () => {
  const { user, logout } = useAuth();
  const { selectedCity, setIsCityModalOpen } = useLocation();

  return (
    <div className="container section" style={{ maxWidth: 720 }}>
      <h1 className="section-title" style={{ marginBottom: 22 }}>
        <User size={24} style={{ color: 'var(--accent-crimson)' }} />
        <span>My Profile</span>
      </h1>

      <div className="card" style={{ display: 'grid', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: '1.4rem' }}>{user?.name}</h2>
            <span className="tag" style={{ marginTop: 6 }}>
              <Shield size={13} /> Role: {user?.role?.toUpperCase()}
            </span>
          </div>

          {user?.isPhoneVerified && (
            <span className="tag tag-distance">
              <CheckCircle2 size={14} /> Mobile Verified
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gap: 12, paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-secondary)' }}>
            <Mail size={16} /> <span>{user?.email}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-secondary)' }}>
            <Phone size={16} /> <span>{user?.phone}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-secondary)' }}>
              <MapPin size={16} /> Selected City: <strong style={{ color: 'var(--text-primary)' }}>{selectedCity?.name || 'Not selected'}</strong>
            </span>
            <button type="button" className="btn btn-secondary" onClick={() => setIsCityModalOpen(true)}>
              Change City
            </button>
          </div>
        </div>

        <div style={{ paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}>
          <button type="button" className="btn btn-primary" onClick={logout}>
            <LogOut size={16} /> Logout
          </button>
        </div>
      </div>
    </div>
  );
};
