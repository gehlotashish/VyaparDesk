import api, { extractApiError, setApiAuthToken } from './api';

const AUTH_SESSION_KEY = 'vyapardesk_auth_session_v1';
let pendingResetTarget = null;

const persistSession = ({ token, user }, rememberMe = true) => {
  const safeUser = { ...user };
  delete safeUser.password;

  setApiAuthToken(token);

  const payload = {
    token,
    user: safeUser,
    issuedAt: new Date().toISOString(),
  };

  try {
    if (rememberMe) {
      localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(payload));
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    } else {
      sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(payload));
      localStorage.removeItem(AUTH_SESSION_KEY);
    }
  } catch {
    // Ignore storage quota issues
  }

  return safeUser;
};

export const getStoredSession = () => {
  try {
    const raw =
      localStorage.getItem(AUTH_SESSION_KEY) || sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.token) {
      setApiAuthToken(parsed.token);
    }
    return parsed?.user || null;
  } catch {
    return null;
  }
};

export const clearSession = () => {
  setApiAuthToken(null);
  try {
    localStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // Ignore
  }
};

export const loginWithCredentials = async ({ identifier, password, rememberMe = true }) => {
  try {
    const { data } = await api.post('/auth/login', { identifier, password });
    return persistSession(data.data, rememberMe);
  } catch (err) {
    throw new Error(extractApiError(err, 'Unable to sign in.'), { cause: err });
  }
};

export const registerNewUser = async ({ fullName, businessName, mobile, email, password }) => {
  try {
    const { data } = await api.post('/auth/register', {
      fullName,
      businessName,
      mobile,
      email,
      password,
    });
    return persistSession(data.data, true);
  } catch (err) {
    throw new Error(extractApiError(err, 'Unable to create account.'), { cause: err });
  }
};

export const saveOnboardingProfile = async (_currentUser, onboardingData) => {
  try {
    const { data } = await api.put('/auth/onboarding', onboardingData);
    const raw =
      localStorage.getItem(AUTH_SESSION_KEY) || sessionStorage.getItem(AUTH_SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const rememberMe = Boolean(localStorage.getItem(AUTH_SESSION_KEY));
    return persistSession({ token: parsed.token, user: data.data.user }, rememberMe);
  } catch (err) {
    throw new Error(extractApiError(err, 'Unable to save onboarding details.'), { cause: err });
  }
};

export const initiatePasswordReset = async (identifier) => {
  try {
    const { data } = await api.post('/auth/forgot-password', { identifier });
    pendingResetTarget = {
      raw: identifier.trim(),
      ...data.data,
    };
    return pendingResetTarget;
  } catch (err) {
    throw new Error(extractApiError(err, 'Unable to request password reset.'), { cause: err });
  }
};

export const getPendingResetTarget = () => pendingResetTarget;

export const completePasswordReset = async ({ identifier, otp = '123456', newPassword }) => {
  try {
    await api.post('/auth/reset-password', {
      identifier: identifier || pendingResetTarget?.raw,
      otp,
      newPassword,
    });
    pendingResetTarget = null;
    return true;
  } catch (err) {
    throw new Error(extractApiError(err, 'Unable to reset password.'), { cause: err });
  }
};

export const maskIdentifier = (value = '') => {
  const str = String(value).trim();
  if (!str) return '';
  if (str.includes('@')) {
    const [local, domain] = str.split('@');
    const visible = local.slice(0, 2);
    return `${visible}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
  }
  return `${str.slice(0, 2)}******${str.slice(-2)}`;
};
