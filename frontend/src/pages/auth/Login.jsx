import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Phone,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { isValidEmailOrMobile } from './authValidation';
import './auth.css';

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user, login } = useAuth();
  const { success } = useToast();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return (
      <Navigate
        to={user?.onboardingCompleted ? '/dashboard' : '/onboarding'}
        replace
      />
    );
  }

  const validate = () => {
    const next = {};
    if (!identifier.trim()) {
      next.identifier = 'Mobile number or email is required.';
    } else if (!isValidEmailOrMobile(identifier)) {
      next.identifier = 'Enter a valid email or 10-digit Indian mobile number.';
    }

    if (!password) {
      next.password = 'Password is required.';
    } else if (password.length < 6) {
      next.password = 'Password must be at least 6 characters.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      const loggedUser = await login({ identifier, password, rememberMe });
      success(`Welcome back, ${loggedUser.fullName}!`);
      const redirectTo =
        location.state?.from?.pathname ||
        (loggedUser.onboardingCompleted ? '/dashboard' : '/onboarding');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setServerError(err.message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoCredentials = () => {
    setIdentifier('ashish@vyapardesk.in');
    setPassword('Vyapar@123');
    setErrors({});
    setServerError('');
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
            <h1>Welcome Back</h1>
            <p>
              Sign in to manage your billing, inventory, customers, and GST reports.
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
              <label htmlFor="login-id">Mobile Number or Email</label>
              <div className="auth-input-wrap">
                <span className="auth-input-icon">
                  <Phone size={16} />
                </span>
                <input
                  id="login-id"
                  type="text"
                  className={`auth-input ${errors.identifier ? 'invalid' : ''}`}
                  placeholder="9829012345 or you@business.in"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (errors.identifier) setErrors({ ...errors, identifier: '' });
                  }}
                />
              </div>
              {errors.identifier && <span className="auth-error">{errors.identifier}</span>}
            </div>

            <div className="auth-field">
              <label htmlFor="login-pw">Password</label>
              <div className="auth-input-wrap">
                <span className="auth-input-icon">
                  <Lock size={16} />
                </span>
                <input
                  id="login-pw"
                  type={showPassword ? 'text' : 'password'}
                  className={`auth-input has-toggle ${errors.password ? 'invalid' : ''}`}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors({ ...errors, password: '' });
                  }}
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.password && <span className="auth-error">{errors.password}</span>}
            </div>

            <div className="auth-row-between">
              <label className="auth-checkbox-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember Me</span>
              </label>

              <Link to="/forgot-password" className="auth-link">
                Forgot Password?
              </Link>
            </div>

            <button type="submit" className="auth-btn-primary" disabled={submitting}>
              <span>{submitting ? 'Signing in...' : 'Login to VyaparDesk'}</span>
              <ArrowRight size={17} />
            </button>
          </form>

          <div className="auth-demo-box">
            <div>
              <strong>Frontend Demo Account</strong>
              <div>ashish@vyapardesk.in • Vyapar@123</div>
            </div>
            <button type="button" className="auth-demo-btn" onClick={fillDemoCredentials}>
              Auto-Fill
            </button>
          </div>
        </div>

        <p className="auth-footer-note">
          New to VyaparDesk?{' '}
          <Link to="/register" className="auth-link">
            Create New Account
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Login;
