import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { UserPlus, Smartphone, CheckCircle2, RefreshCw } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { isFirebaseClientConfigured, sendFirebasePhoneOtp } from '../services/firebase';

export const RegisterPage = () => {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [step, setStep] = useState(location.state?.step || 'form'); // form | otp
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState(location.state?.pendingPhone || '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('customer');

  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState(null);
  const [firebaseConfirmation, setFirebaseConfirmation] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);

  const handleRegister = async (e) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      const { data } = await api.post('/auth/register', {
        name,
        email,
        phone,
        password,
        role,
      });

      const canonicalPhone = data.user.phone;
      setPhone(canonicalPhone);

      if (isFirebaseClientConfigured) {
        const confirmation = await sendFirebasePhoneOtp(canonicalPhone, 'recaptcha-container');
        setFirebaseConfirmation(confirmation);
        setInfo(`SMS OTP sent to ${canonicalPhone} via Firebase Authentication.`);
      } else if (data.devOtp) {
        setDevOtpHint(data.devOtp);
        setInfo(`Development OTP Mode: Use code ${data.devOtp} to verify ${canonicalPhone}.`);
      } else {
        setInfo(`OTP generated for ${canonicalPhone}.`);
      }

      setStep('otp');
    } catch (err) {
      setError(err.friendlyMessage || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      let payload = { phone, otp };

      if (firebaseConfirmation) {
        const result = await firebaseConfirmation.confirm(otp);
        const firebaseIdToken = await result.user.getIdToken();
        payload = { phone, firebaseIdToken };
      }

      const { data } = await api.post('/auth/verify-otp', payload);
      setSession(data.token, data.user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.friendlyMessage || err.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError(null);
    setInfo(null);
    try {
      if (isFirebaseClientConfigured) {
        const confirmation = await sendFirebasePhoneOtp(phone, 'recaptcha-container');
        setFirebaseConfirmation(confirmation);
        setInfo(`New SMS OTP sent to ${phone}.`);
      } else {
        const { data } = await api.post('/auth/resend-otp', { phone });
        if (data.devOtp) {
          setDevOtpHint(data.devOtp);
          setInfo(`New Development OTP: ${data.devOtp}`);
        }
      }
    } catch (err) {
      setError(err.friendlyMessage || 'Failed to resend OTP.');
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div id="recaptcha-container" />

        {step === 'form' ? (
          <>
            <div style={{ marginBottom: 22 }}>
              <h1 style={{ fontSize: '1.7rem', fontWeight: 800, marginBottom: 6 }}>Create Account</h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Verify your Indian mobile number with SMS OTP to start booking.
              </p>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            <form onSubmit={handleRegister}>
              <div className="form-group">
                <label className="form-label">Account Type</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className={`pill ${role === 'customer' ? 'active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setRole('customer')}
                  >
                    Movie Customer
                  </button>
                  <button
                    type="button"
                    className={`pill ${role === 'owner' ? 'active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setRole('owner')}
                  >
                    Theatre Owner
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-name">
                  Full Name
                </label>
                <input
                  id="reg-name"
                  className="form-input"
                  type="text"
                  placeholder="Prakash Reddy"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-email">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  className="form-input"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-phone">
                  Indian Mobile Number (+91)
                </label>
                <input
                  id="reg-phone"
                  className="form-input"
                  type="tel"
                  placeholder="9876543210 or +919876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-password">
                  Password (min 6 characters)
                </label>
                <input
                  id="reg-password"
                  className="form-input"
                  type="password"
                  placeholder="Create a strong password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={6}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', marginTop: 6 }}
                disabled={loading}
              >
                <UserPlus size={17} />
                {loading ? 'Sending OTP...' : 'Register & Send OTP'}
              </button>
            </form>
          </>
        ) : (
          <>
            <div style={{ marginBottom: 20 }}>
              <h1 style={{ fontSize: '1.6rem', fontWeight: 800, marginBottom: 6 }}>
                <Smartphone size={22} style={{ display: 'inline', marginRight: 8, color: 'var(--accent-crimson)' }} />
                Verify Mobile OTP
              </h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Enter the 6-digit OTP sent to <strong>{phone}</strong>.
              </p>
            </div>

            {error && <div className="alert alert-error">{error}</div>}
            {info && <div className="alert alert-info">{info}</div>}

            <form onSubmit={handleVerifyOtp}>
              <div className="form-group">
                <label className="form-label" htmlFor="reg-otp">
                  6-Digit OTP
                </label>
                <input
                  id="reg-otp"
                  className="form-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder={devOtpHint || 'Enter 6-digit OTP'}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%' }}
                disabled={loading}
              >
                <CheckCircle2 size={17} />
                {loading ? 'Verifying...' : 'Verify & Complete Sign Up'}
              </button>
            </form>

            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%', marginTop: 12 }}
              onClick={handleResendOtp}
            >
              <RefreshCw size={15} /> Resend OTP
            </button>
          </>
        )}

        <p style={{ marginTop: 20, textAlign: 'center', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--accent-crimson)', fontWeight: 600 }}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
