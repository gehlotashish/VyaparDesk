import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    gstin: { type: String, trim: true, uppercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: 'Rajasthan' },
    isDefaultWalkIn: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('Customer', customerSchema);
