import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { LogIn, ShieldCheck, Smartphone, Chrome } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  isFirebaseClientConfigured,
  sendFirebasePhoneOtp,
  signInWithFirebaseGoogle,
} from '../services/firebase';

export const LoginPage = () => {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState('password'); // password | firebase_otp
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { identifier, password });
      setSession(data.token, data.user);
      const dest =
        data.user.role === 'admin'
          ? '/admin'
          : data.user.role === 'owner'
            ? '/owner'
            : from;
      navigate(dest, { replace: true });
    } catch (err) {
      if (err.data?.requiresOtpVerification) {
        navigate('/register', {
          state: { pendingPhone: err.data.phone, step: 'otp' },
        });
        return;
      }
      setError(err.friendlyMessage || 'Login failed. Check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const { idToken } = await signInWithFirebaseGoogle();
      const { data } = await api.post('/auth/firebase-login', { firebaseIdToken: idToken });
      setSession(data.token, data.user);
      navigate(data.user.role === 'admin' ? '/admin' : data.user.role === 'owner' ? '/owner' : from, {
        replace: true,
      });
    } catch (err) {
      setError(err.friendlyMessage || err.message || 'Firebase Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendFirebaseOtp = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const cleaned = otpPhone.trim().startsWith('+91') ? otpPhone.trim() : `+91${otpPhone.trim()}`;
      const conf = await sendFirebasePhoneOtp(cleaned, 'login-recaptcha-container');
      setConfirmationResult(conf);
    } catch (err) {
      setError(err.message || 'Failed to send Firebase SMS OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyFirebaseOtp = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await confirmationResult.confirm(otpCode);
      const idToken = await result.user.getIdToken();
      const { data } = await api.post('/auth/firebase-login', { firebaseIdToken: idToken });
      setSession(data.token, data.user);
      navigate(data.user.role === 'admin' ? '/admin' : data.user.role === 'owner' ? '/owner' : from, {
        replace: true,
      });
    } catch (err) {
      setError(err.friendlyMessage || err.message || 'Invalid Firebase OTP.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (email, pass) => {
    setIdentifier(email);
    setPassword(pass);
    setError(null);
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div id="login-recaptcha-container" />
        <div style={{ marginBottom: 18 }}>
          <h1 style={{ fontSize: '1.7rem', fontWeight: 800, marginBottom: 6 }}>Welcome Back</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Sign in with password or Firebase Authentication.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            className={`pill ${authMode === 'password' ? 'active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => {
              setAuthMode('password');
              setError(null);
            }}
          >
            Password
          </button>
          <button
            type="button"
            className={`pill ${authMode === 'firebase_otp' ? 'active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => {
              setAuthMode('firebase_otp');
              setError(null);
            }}
          >
            Firebase SMS OTP
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {authMode === 'password' ? (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="login-identifier">
                Email or Mobile Number
              </label>
              <input
                id="login-identifier"
                className="form-input"
                type="text"
                placeholder="e.g. customer@imovies.in or 9876543210"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="login-password">
                Password
              </label>
              <input
                id="login-password"
                className="form-input"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 6 }}
              disabled={loading}
            >
              <LogIn size={17} />
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : !isFirebaseClientConfigured ? (
          <div className="alert alert-info">
            <span>
              Add your <code>VITE_FIREBASE_*</code> keys in <code>frontend/.env</code> and{' '}
              <code>FIREBASE_*</code> keys in <code>backend/.env</code> to enable live Firebase SMS OTP.
            </span>
          </div>
        ) : !confirmationResult ? (
          <form onSubmit={handleSendFirebaseOtp}>
            <div className="form-group">
              <label className="form-label">Indian Mobile Number</label>
              <input
                className="form-input"
                type="tel"
                placeholder="9876543210 or +919876543210"
                value={otpPhone}
                onChange={(e) => setOtpPhone(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
              <Smartphone size={17} />
              {loading ? 'Sending SMS OTP...' : 'Send Firebase SMS OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyFirebaseOtp}>
            <div className="form-group">
              <label className="form-label">Enter 6-Digit SMS OTP</label>
              <input
                className="form-input"
                type="text"
                maxLength={6}
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
              {loading ? 'Verifying...' : 'Verify & Sign In'}
            </button>
          </form>
        )}

        {isFirebaseClientConfigured && (
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%', marginTop: 12 }}
            onClick={handleGoogleSignIn}
            disabled={loading}
          >
            <Chrome size={17} /> Continue with Google (Firebase)
          </button>
        )}

        <p style={{ marginTop: 20, textAlign: 'center', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          New to IMovies?{' '}
          <Link to="/register" style={{ color: 'var(--accent-crimson)', fontWeight: 600 }}>
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
};
