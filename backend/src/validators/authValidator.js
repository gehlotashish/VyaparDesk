const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

export const validateRegister = (req, res, next) => {
  const { fullName, businessName, mobile, email, password } = req.body || {};

  if (!fullName?.trim() || !businessName?.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Full name and business name are required.',
    });
  }
  if (!INDIAN_MOBILE_REGEX.test(String(mobile || '').trim())) {
    return res.status(400).json({
      success: false,
      message: 'Valid 10-digit Indian mobile number is required.',
    });
  }
  if (!EMAIL_REGEX.test(String(email || '').trim())) {
    return res.status(400).json({
      success: false,
      message: 'Valid email address is required.',
    });
  }
  if (!password || String(password).length < 8) {
    return res.status(400).json({
      success: false,
      message: 'Password must be at least 8 characters.',
    });
  }

  return next();
};

export const validateLogin = (req, res, next) => {
  const { identifier, password } = req.body || {};
  if (!identifier?.trim() || !password) {
    return res.status(400).json({
      success: false,
      message: 'Email/mobile and password are required.',
    });
  }
  return next();
};

export const validateResetPassword = (req, res, next) => {
  const { identifier, otp, newPassword } = req.body || {};
  if (!identifier?.trim() || !otp?.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Account identifier and verification code are required.',
    });
  }
  if (!newPassword || String(newPassword).length < 8) {
    return res.status(400).json({
      success: false,
      message: 'New password must be at least 8 characters.',
    });
  }
  return next();
};
