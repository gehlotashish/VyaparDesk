import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getPendingResetTarget, maskIdentifier } from '../../services/authService';
import { evaluatePasswordStrength } from './authValidation';
import './auth.css';

const ResetPassword = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { resetPassword, requestPasswordReset } = useAuth();
  const { success, error: showError } = useToast();

  const [target, setTarget] = useState(
    () => location.state?.target || getPendingResetTarget()
  );
  const maskedTarget = maskIdentifier(
    target?.deliveryTarget || target?.raw || target?.email || target?.mobile || ''
  );

  const [otp, setOtp] = useState(() => target?.devOtpHint || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [resetDone, setResetDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(30);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const strength = useMemo(
    () => evaluatePasswordStrength(newPassword),
    [newPassword]
  );

  const deliveryHintText = useMemo(() => {
    if (!maskedTarget) {
      return 'No active reset request found. Return to Forgot Password to request a code.';
    }
    if (target?.deliveryChannel === 'email') {
      return `6-digit OTP sent via Email to ${maskedTarget}. Valid for 15 minutes.`;
    }
    if (target?.deliveryChannel === 'sms') {
      return `6-digit OTP sent via SMS to ${maskedTarget}. Valid for 15 minutes.`;
    }
    if (target?.devOtpHint) {
      return `SMTP/SMS not configured (dev mode). Use demo OTP: ${target.devOtpHint}`;
    }
    return `Verification code ready for ${maskedTarget}.`;
  }, [maskedTarget, target]);

  const handleResendOtp = async () => {
    const rawId = target?.raw || target?.email || target?.mobile;
    if (!rawId || resendCooldown > 0 || resending) return;

    setResending(true);
    setServerError('');
    try {
      const updatedTarget = await requestPasswordReset(rawId);
      setTarget(updatedTarget);
      if (updatedTarget?.devOtpHint) {
        setOtp(updatedTarget.devOtpHint);
      }
      setResendCooldown(30);
      success('A new verification code has been sent.');
    } catch (err) {
      showError(err.message || 'Unable to resend verification code.');
    } finally {
      setResending(false);
    }
  };

  const validate = () => {
    const next = {};
    if (!otp.trim() || otp.trim().length !== 6) {
      next.otp = 'Enter the 6-digit verification code.';
    }
    if (!newPassword) {
      next.newPassword = 'New password is required.';
    } else if (newPassword.length < 8) {
      next.newPassword = 'Password must be at least 8 characters.';
    }
    if (!confirmPassword) {
      next.confirmPassword = 'Confirm your new password.';
    } else if (confirmPassword !== newPassword) {
      next.confirmPassword = 'Passwords do not match.';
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
      await resetPassword({
        identifier: target?.raw || target?.email || target?.mobile,
        otp: otp.trim(),
        newPassword,
      });
      setResetDone(true);
      success('Password updated successfully!');
    } catch (err) {
      setServerError(err.message || 'Unable to reset password.');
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
          {resetDone ? (
            <>
              <div className="auth-card-head" style={{ textAlign: 'center' }}>
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 16,
                    background: '#ecfdf5',
                    color: '#16a34a',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 10,
                  }}
                >
                  <CheckCircle2 size={30} />
                </div>
                <h1>Password Reset Successful</h1>
                <p>
                  Your VyaparDesk password has been updated. You can now sign in with your new
                  credentials.
                </p>
              </div>

              <button
                type="button"
                className="auth-btn-primary"
                onClick={() => navigate('/login', { replace: true })}
              >
                Continue to Login
              </button>
            </>
          ) : (
            <>
              <div className="auth-card-head">
                <h1>Reset Your Password</h1>
                <p>
                  {maskedTarget
                    ? `Verification instructions sent to ${maskedTarget}.`
                    : 'Enter your verification code and choose a new password.'}
                </p>
              </div>

              <div className="auth-banner-success">
                <ShieldCheck size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{deliveryHintText}</span>
              </div>

              {serverError && (
                <div className="auth-banner-error" role="alert">
                  <AlertCircle size={16} />
                  <span>{serverError}</span>
                </div>
              )}

              <form className="auth-form" onSubmit={handleSubmit} noValidate>
                <div className="auth-field">
                  <div className="auth-row-between">
                    <label htmlFor="rp-otp">Verification Code (OTP)</label>
                    {maskedTarget && (
                      <button
                        type="button"
                        className="auth-link"
                        style={{
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          cursor: resendCooldown > 0 ? 'default' : 'pointer',
                          opacity: resendCooldown > 0 ? 0.6 : 1,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                        disabled={resendCooldown > 0 || resending}
                        onClick={handleResendOtp}
                      >
                        <RefreshCw size={12} />
                        <span>
                          {resendCooldown > 0
                            ? `Resend in ${resendCooldown}s`
                            : resending
                            ? 'Sending...'
                            : 'Resend OTP'}
                        </span>
                      </button>
                    )}
                  </div>
                  <input
                    id="rp-otp"
                    maxLength={6}
                    className={`auth-input no-icon ${errors.otp ? 'invalid' : ''}`}
                    value={otp}
                    onChange={(e) => {
                      setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (errors.otp) setErrors({ ...errors, otp: '' });
                    }}
                    placeholder="Enter 6-digit OTP"
                  />
                  {errors.otp && <span className="auth-error">{errors.otp}</span>}
                </div>

                <div className="auth-field">
                  <label htmlFor="rp-new">New Password</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon">
                      <Lock size={16} />
                    </span>
                    <input
                      id="rp-new"
                      type={showNew ? 'text' : 'password'}
                      className={`auth-input has-toggle ${errors.newPassword ? 'invalid' : ''}`}
                      placeholder="Min. 8 characters"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (errors.newPassword) setErrors({ ...errors, newPassword: '' });
                      }}
                    />
                    <button
                      type="button"
                      className="auth-eye-btn"
                      onClick={() => setShowNew((prev) => !prev)}
                      aria-label={showNew ? 'Hide password' : 'Show password'}
                    >
                      {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {errors.newPassword && <span className="auth-error">{errors.newPassword}</span>}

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
                  <label htmlFor="rp-confirm">Confirm New Password</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon">
                      <Lock size={16} />
                    </span>
                    <input
                      id="rp-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      className={`auth-input has-toggle ${
                        errors.confirmPassword ? 'invalid' : ''
                      }`}
                      placeholder="Re-enter new password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (errors.confirmPassword)
                          setErrors({ ...errors, confirmPassword: '' });
                      }}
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

                <button type="submit" className="auth-btn-primary" disabled={submitting}>
                  {submitting ? 'Updating Password...' : 'Confirm Password Reset'}
                </button>
              </form>

              <div style={{ textAlign: 'center' }}>
                <Link to="/login" className="auth-link-navy">
                  <ArrowLeft size={15} /> Back to Login
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
