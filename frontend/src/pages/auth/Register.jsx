import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  TrendingUp,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  evaluatePasswordStrength,
  isValidEmail,
  isValidIndianMobile,
} from './authValidation';
import './auth.css';

const Register = () => {
  const navigate = useNavigate();
  const { isAuthenticated, user, register } = useAuth();
  const { success } = useToast();

  const [form, setForm] = useState({
    fullName: '',
    businessName: '',
    mobile: '',
    email: '',
    password: '',
    confirmPassword: '',
    acceptTerms: false,
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const strength = useMemo(
    () => evaluatePasswordStrength(form.password),
    [form.password]
  );

  if (isAuthenticated) {
    return (
      <Navigate
        to={user?.onboardingCompleted ? '/dashboard' : '/onboarding'}
        replace
      />
    );
  }

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const validate = () => {
    const next = {};
    if (!form.fullName.trim()) next.fullName = 'Full name is required.';
    if (!form.businessName.trim()) next.businessName = 'Business name is required.';

    if (!form.mobile.trim()) {
      next.mobile = 'Mobile number is required.';
    } else if (!isValidIndianMobile(form.mobile)) {
      next.mobile = 'Enter a valid 10-digit Indian mobile number (starts with 6-9).';
    }

    if (!form.email.trim()) {
      next.email = 'Email address is required.';
    } else if (!isValidEmail(form.email)) {
      next.email = 'Enter a valid email address.';
    }

    if (!form.password) {
      next.password = 'Password is required.';
    } else if (form.password.length < 8) {
      next.password = 'Password must be at least 8 characters.';
    }

    if (!form.confirmPassword) {
      next.confirmPassword = 'Please confirm your password.';
    } else if (form.confirmPassword !== form.password) {
      next.confirmPassword = 'Passwords do not match.';
    }

    if (!form.acceptTerms) {
      next.acceptTerms = 'You must agree to the Terms and Conditions.';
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
      await register(form);
      success('Account created! Complete your business setup.');
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setServerError(err.message || 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-container wide">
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
            <h1>Create Your VyaparDesk Account</h1>
            <p>
              Start billing, tracking stock, and generating GST reports in minutes.
            </p>
          </div>

          {serverError && (
            <div className="auth-banner-error" role="alert">
              <AlertCircle size={16} />
              <span>{serverError}</span>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-grid-2">
              <div className="auth-field">
                <label htmlFor="reg-name">Full Name *</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon">
                    <User size={16} />
                  </span>
                  <input
                    id="reg-name"
                    type="text"
                    className={`auth-input ${errors.fullName ? 'invalid' : ''}`}
                    placeholder="e.g., Ashish Gehlot"
                    value={form.fullName}
                    onChange={(e) => updateField('fullName', e.target.value)}
                  />
                </div>
                {errors.fullName && <span className="auth-error">{errors.fullName}</span>}
              </div>

              <div className="auth-field">
                <label htmlFor="reg-biz">Business Name *</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon">
                    <Building2 size={16} />
                  </span>
                  <input
                    id="reg-biz"
                    type="text"
                    className={`auth-input ${errors.businessName ? 'invalid' : ''}`}
                    placeholder="e.g., Sharma General Store"
                    value={form.businessName}
                    onChange={(e) => updateField('businessName', e.target.value)}
                  />
                </div>
                {errors.businessName && (
                  <span className="auth-error">{errors.businessName}</span>
                )}
              </div>

              <div className="auth-field">
                <label htmlFor="reg-mobile">Mobile Number *</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon">
                    <Phone size={16} />
                  </span>
                  <input
                    id="reg-mobile"
                    type="tel"
                    maxLength={10}
                    className={`auth-input ${errors.mobile ? 'invalid' : ''}`}
                    placeholder="10-digit mobile (e.g., 9829012345)"
                    value={form.mobile}
                    onChange={(e) =>
                      updateField('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                  />
                </div>
                {errors.mobile && <span className="auth-error">{errors.mobile}</span>}
              </div>

              <div className="auth-field">
                <label htmlFor="reg-email">Email Address *</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon">
                    <Mail size={16} />
                  </span>
                  <input
                    id="reg-email"
                    type="email"
                    className={`auth-input ${errors.email ? 'invalid' : ''}`}
                    placeholder="owner@business.in"
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                  />
                </div>
                {errors.email && <span className="auth-error">{errors.email}</span>}
              </div>

              <div className="auth-field">
                <label htmlFor="reg-pw">Password *</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon">
                    <Lock size={16} />
                  </span>
                  <input
                    id="reg-pw"
                    type={showPassword ? 'text' : 'password'}
                    className={`auth-input has-toggle ${errors.password ? 'invalid' : ''}`}
                    placeholder="Min. 8 characters"
                    value={form.password}
                    onChange={(e) => updateField('password', e.target.value)}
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

                <div className="pw-strength-wrap">
                  <div className="pw-strength-bars">
                    {[1, 2, 3, 4].map((level) => (
                      <div
                        key={level}
                        className="pw-strength-bar"
                        style={{
                          backgroundColor:
                            strength.score >= level ? strength.color : '#e5eaf2',
                        }}
                      />
                    ))}
                  </div>
                  <div className="pw-strength-text">
                    <span>Password strength</span>
                    <span style={{ color: strength.score ? strength.color : '#64748b' }}>
                      {strength.label}
                    </span>
                  </div>
                </div>
              </div>

              <div className="auth-field">
                <label htmlFor="reg-cpw">Confirm Password *</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon">
                    <Lock size={16} />
                  </span>
                  <input
                    id="reg-cpw"
                    type={showConfirm ? 'text' : 'password'}
                    className={`auth-input has-toggle ${
                      errors.confirmPassword ? 'invalid' : ''
                    }`}
                    placeholder="Re-enter password"
                    value={form.confirmPassword}
                    onChange={(e) => updateField('confirmPassword', e.target.value)}
                  />
                  <button
                    type="button"
                    className="auth-eye-btn"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <span className="auth-error">{errors.confirmPassword}</span>
                )}
              </div>
            </div>

            <div className="auth-field">
              <label className="auth-checkbox-label">
                <input
                  type="checkbox"
                  checked={form.acceptTerms}
                  onChange={(e) => updateField('acceptTerms', e.target.checked)}
                />
                <span>
                  I agree to the VyaparDesk <strong>Terms of Service</strong> and{' '}
                  <strong>Privacy Policy</strong>.
                </span>
              </label>
              {errors.acceptTerms && <span className="auth-error">{errors.acceptTerms}</span>}
            </div>

            <button type="submit" className="auth-btn-primary" disabled={submitting}>
              <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
              <ArrowRight size={17} />
            </button>
          </form>
        </div>

        <p className="auth-footer-note">
          Already have an account?{' '}
          <Link to="/login" className="auth-link">
            Login
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Register;
