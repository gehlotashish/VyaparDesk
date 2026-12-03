export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
export const PINCODE_REGEX = /^\d{6}$/;

export const isValidEmail = (value = '') => EMAIL_REGEX.test(value.trim());

export const isValidIndianMobile = (value = '') =>
  INDIAN_MOBILE_REGEX.test(value.trim());

export const isValidEmailOrMobile = (value = '') =>
  isValidEmail(value) || isValidIndianMobile(value);

export const evaluatePasswordStrength = (password = '') => {
  if (!password) {
    return { score: 0, label: 'Enter a password', color: '#e5eaf2' };
  }

  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', color: '#ef4444' };
  if (score === 2) return { score: 2, label: 'Fair', color: '#f59e0b' };
  if (score === 3) return { score: 3, label: 'Good', color: '#3b82f6' };
  return { score: 4, label: 'Strong', color: '#16a34a' };
};
