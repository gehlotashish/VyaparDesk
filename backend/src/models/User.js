import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    businessName: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, unique: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    onboardingCompleted: { type: Boolean, default: false },
    businessType: { type: String, default: 'Retail Store' },
    businessCategory: { type: String, default: 'Grocery & FMCG' },
    address: { type: String, default: '' },
    state: { type: String, default: 'Rajasthan' },
    city: { type: String, default: '' },
    pincode: { type: String, default: '' },
    gstRegistered: { type: Boolean, default: false },
    gstin: { type: String, default: '' },
    pan: { type: String, default: '' },
    resetCodeHash: { type: String, default: null },
    resetCodeExpiresAt: { type: Date, default: null },
    resetAttempts: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
