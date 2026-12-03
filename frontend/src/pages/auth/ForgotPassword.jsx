import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Mail,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isValidEmailOrMobile } from './authValidation';
import './auth.css';

const ForgotPassword = () => {
  const navigate = useNavigate();
  const { requestPasswordReset } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState('');
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');

    if (!identifier.trim()) {
      setError('Registered email or mobile number is required.');
      return;
    }
    if (!isValidEmailOrMobile(identifier)) {
      setError('Enter a valid email address or 10-digit Indian mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const target = await requestPasswordReset(identifier);
      navigate('/reset-password', { state: { target } });
    } catch (err) {
      setServerError(err.message || 'Unable to process password recovery.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-container">
        <Link to="/login" className="auth-brand">
          <div className="auth-brand-icon" aria-hidden="true">
            <TrendingUp size={22} strokeWidth={2.4} />
          </div>
          <div className="auth-brand-copy">
            <h2>
              Vyapar<span>Desk</span>
            </h2>
            <p>Business. Simple Way.</p>
          </div>
        </Link>

        <div className="auth-card">
          <div className="auth-card-head">
            <h1>
              <KeyRound
                size={20}
                style={{ verticalAlign: 'text-bottom', marginRight: 8, color: '#ff8500' }}
              />
              Forgot Password?
            </h1>
            <p>
              Enter your registered email or mobile number and we&apos;ll help you reset your
              password.
            </p>
          </div>

          {serverError && (
            <div className="auth-banner-error" role="alert">
              <AlertCircle size={16} />
              <span>{serverError}</span>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-field">
              <label htmlFor="fp-id">Registered Email or Mobile Number</label>
              <div className="auth-input-wrap">
                <span className="auth-input-icon">
                  <Mail size={16} />
                </span>
                <input
                  id="fp-id"
                  type="text"
                  className={`auth-input ${error ? 'invalid' : ''}`}
                  placeholder="ashish@vyapardesk.in or 9829012345"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError('');
                  }}
                />
              </div>
              {error && <span className="auth-error">{error}</span>}
            </div>

            <button type="submit" className="auth-btn-primary" disabled={submitting}>
              <span>{submitting ? 'Verifying...' : 'Continue'}</span>
              <ArrowRight size={17} />
            </button>
          </form>

          <div style={{ textAlign: 'center' }}>
            <Link to="/login" className="auth-link-navy">
              <ArrowLeft size={15} /> Back to Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
