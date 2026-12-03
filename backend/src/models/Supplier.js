import mongoose from 'mongoose';

const supplierSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    contact: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    gstin: { type: String, trim: true, uppercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    paymentTerms: { type: String, default: 'Net 15 Days' },
  },
  { timestamps: true }
);

export default mongoose.model('Supplier', supplierSchema);
