import Settings from '../models/Settings.js';
import User from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { seedSampleBusinessData } from '../services/seedService.js';

export const getSettings = asyncHandler(async (req, res) => {
  let settings = await Settings.findOne({ userId: req.user.sub }).lean();
  if (!settings) {
    const user = await User.findById(req.user.sub).lean();
    settings = await Settings.create({
      userId: req.user.sub,
      ownerName: user?.fullName || 'Ashish Gehlot',
      businessName: user?.businessName || 'Sharma General Store',
      phone: user?.mobile || '',
      email: user?.email || '',
    });
    settings = settings.toObject();
  }
  return sendSuccess(res, settings, 'Settings fetched');
});

export const updateSettings = asyncHandler(async (req, res) => {
  const body = { ...req.body };
  delete body.userId;
  delete body._id;

  const updated = await Settings.findOneAndUpdate(
    { userId: req.user.sub },
    { $set: body },
    { new: true, upsert: true, runValidators: true }
  ).lean();

  if (body.businessName || body.ownerName) {
    await User.findByIdAndUpdate(req.user.sub, {
      ...(body.businessName ? { businessName: body.businessName } : {}),
      ...(body.ownerName ? { fullName: body.ownerName } : {}),
    });
  }

  return sendSuccess(res, updated, 'Settings saved');
});

export const resetDemoWorkspace = asyncHandler(async (req, res) => {
  await seedSampleBusinessData(req.user.sub, { reset: true });
  return sendSuccess(res, { reset: true }, 'Demo workspace data reset in MongoDB');
});
