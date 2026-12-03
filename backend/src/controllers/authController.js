import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getCurrentUser,
  initiatePasswordReset,
  loginUser,
  registerUser,
  resetUserPassword,
  saveOnboarding,
} from '../services/authService.js';

export const register = asyncHandler(async (req, res) => {
  const result = await registerUser(req.body);
  return sendSuccess(res, result, 'Account created successfully', 201);
});

export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body);
  return sendSuccess(res, result, 'Login successful');
});

export const me = asyncHandler(async (req, res) => {
  const user = await getCurrentUser(req.user.sub);
  return sendSuccess(res, { user }, 'Authenticated user profile');
});

export const onboarding = asyncHandler(async (req, res) => {
  const user = await saveOnboarding(req.user.sub, req.body);
  return sendSuccess(res, { user }, 'Business onboarding completed');
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const target = await initiatePasswordReset(req.body.identifier);
  return sendSuccess(res, target, 'Verification code generated');
});

export const resetPassword = asyncHandler(async (req, res) => {
  await resetUserPassword(req.body);
  return sendSuccess(res, { reset: true }, 'Password updated successfully');
});
