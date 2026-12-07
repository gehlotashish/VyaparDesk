import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import User from '../models/User.js';
import Settings from '../models/Settings.js';
import { AppError } from '../utils/asyncHandler.js';
import { signAuthToken } from '../utils/jwt.js';
import {
  ensureDemoAccountSeeded,
  ensureUserDefaults,
  seedSampleBusinessData,
} from './seedService.js';
import {
  deliverPasswordResetOtp,
  isSmsConfigured,
  isSmtpConfigured,
} from './otpDeliveryService.js';

export const sanitizeUser = (userDoc) => ({
  id: String(userDoc._id),
  fullName: userDoc.fullName,
  businessName: userDoc.businessName,
  mobile: userDoc.mobile,
  email: userDoc.email,
  onboardingCompleted: Boolean(userDoc.onboardingCompleted),
  businessType: userDoc.businessType,
  businessCategory: userDoc.businessCategory,
  address: userDoc.address,
  state: userDoc.state,
  city: userDoc.city,
  pincode: userDoc.pincode,
  gstRegistered: userDoc.gstRegistered ? 'Yes' : 'No',
  gstin: userDoc.gstin,
  pan: userDoc.pan,
});

export const registerUser = async ({ fullName, businessName, mobile, email, password }) => {
  const cleanEmail = email.trim().toLowerCase();
  const cleanMobile = mobile.trim();

  const existing = await User.findOne({
    $or: [{ email: cleanEmail }, { mobile: cleanMobile }],
  });

  if (existing) {
    throw new AppError('An account with this email or mobile number already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await User.create({
    fullName: fullName.trim(),
    businessName: businessName.trim(),
    mobile: cleanMobile,
    email: cleanEmail,
    passwordHash,
    onboardingCompleted: false,
  });

  await ensureUserDefaults(user);
  await seedSampleBusinessData(user._id);

  const token = signAuthToken(user);
  return { token, user: sanitizeUser(user) };
};

export const loginUser = async ({ identifier, password }) => {
  const raw = identifier.trim();
  const cleanEmail = raw.toLowerCase();

  if (cleanEmail === 'ashish@vyapardesk.in' || raw === '9829012345') {
    await ensureDemoAccountSeeded();
  }

  const user = await User.findOne({
    $or: [{ email: cleanEmail }, { mobile: raw }],
  });

  if (!user) {
    throw new AppError('No account found with this mobile number or email.', 401);
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError('Incorrect password. Please try again.', 401);
  }

  await ensureUserDefaults(user);

  const token = signAuthToken(user);
  return { token, user: sanitizeUser(user) };
};

export const getCurrentUser = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User account not found.', 404);
  }
  return sanitizeUser(user);
};

export const saveOnboarding = async (userId, payload) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User account not found.', 404);
  }

  const gstBool =
    payload.gstRegistered === true || payload.gstRegistered === 'Yes';

  user.businessName = payload.businessName?.trim() || user.businessName;
  user.businessType = payload.businessType || user.businessType;
  user.businessCategory = payload.businessCategory || user.businessCategory;
  user.address = payload.address ?? user.address;
  if (payload.mobile?.trim()) user.mobile = payload.mobile.trim();
  if (payload.email?.trim()) user.email = payload.email.trim().toLowerCase();
  user.state = payload.state || user.state;
  user.city = payload.city ?? user.city;
  user.pincode = payload.pincode ?? user.pincode;
  user.gstRegistered = gstBool;
  user.gstin = gstBool ? (payload.gstin || '').trim().toUpperCase() : '';
  user.pan = (payload.pan || '').trim().toUpperCase();
  user.onboardingCompleted = true;

  await user.save();

  await Settings.findOneAndUpdate(
    { userId: user._id },
    {
      $set: {
        ownerName: user.fullName,
        businessName: user.businessName,
        phone: user.mobile,
        email: user.email,
        address: user.address,
        state: user.state,
        gstin: user.gstin,
        pan: user.pan,
      },
    },
    { upsert: true, new: true }
  );

  return sanitizeUser(user);
};

const hashOtp = (otp) => crypto.createHash('sha256').update(String(otp)).digest('hex');

const MAX_RESET_ATTEMPTS = 5;

export const initiatePasswordReset = async (identifier) => {
  const raw = identifier.trim();
  const user = await User.findOne({
    $or: [{ email: raw.toLowerCase() }, { mobile: raw }],
  });

  if (!user) {
    throw new AppError('No registered account found for this email or mobile number.', 404);
  }

  const hasRealChannel = isSmtpConfigured() || isSmsConfigured();
  const otp =
    process.env.NODE_ENV === 'production' || hasRealChannel
      ? String(crypto.randomInt(100000, 1000000))
      : '123456';

  user.resetCodeHash = hashOtp(otp);
  user.resetCodeExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  user.resetAttempts = 0;
  await user.save();

  const delivery = await deliverPasswordResetOtp({ user, otp, identifier: raw });

  return {
    email: user.email,
    mobile: user.mobile,
    deliveryChannel: delivery.channel,
    deliveryTarget: delivery.target,
    ...(delivery.channel === 'dev-fallback' && process.env.NODE_ENV !== 'production'
      ? { devOtpHint: otp }
      : {}),
  };
};

export const resetUserPassword = async ({ identifier, otp, newPassword }) => {
  const raw = (identifier || '').trim();
  const user = await User.findOne({
    $or: [{ email: raw.toLowerCase() }, { mobile: raw }],
  });

  if (!user || !user.resetCodeHash || !user.resetCodeExpiresAt) {
    throw new AppError('Reset session expired. Please request a new reset code.', 400);
  }

  if (user.resetCodeExpiresAt.getTime() < Date.now()) {
    user.resetCodeHash = null;
    user.resetCodeExpiresAt = null;
    user.resetAttempts = 0;
    await user.save();
    throw new AppError('Verification code has expired. Request a new one.', 400);
  }

  if (hashOtp(otp) !== user.resetCodeHash) {
    user.resetAttempts = (user.resetAttempts || 0) + 1;
    if (user.resetAttempts >= MAX_RESET_ATTEMPTS) {
      user.resetCodeHash = null;
      user.resetCodeExpiresAt = null;
      user.resetAttempts = 0;
      await user.save();
      throw new AppError('Too many invalid OTP attempts. Please request a new code.', 429);
    }
    await user.save();
    throw new AppError('Invalid verification code.', 400);
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  user.resetCodeHash = null;
  user.resetCodeExpiresAt = null;
  user.resetAttempts = 0;
  await user.save();

  return true;
};
