import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    ownerName: { type: String, default: 'Ashish Gehlot' },
    businessName: { type: String, default: 'Sharma General Store' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    address: { type: String, default: '' },
    state: { type: String, default: 'Rajasthan' },
    gstin: { type: String, default: '' },
    pan: { type: String, default: '' },
    defaultTaxRate: { type: Number, default: 18 },
    defaultSupplyType: { type: String, enum: ['intra', 'inter'], default: 'intra' },
    invoicePrefix: { type: String, default: 'INV-' },
    nextInvoiceNumber: { type: Number, default: 1026 },
    upiId: { type: String, default: '' },
    invoiceFooter: {
      type: String,
      default: 'Thank you for your business! Goods once sold will be exchanged within 7 days.',
    },
    showGstBreakdown: { type: Boolean, default: true },
    lowStockAlerts: { type: Boolean, default: true },
    currencySymbol: { type: String, default: '₹' },
  },
  { timestamps: true }
);

export default mongoose.model('Settings', settingsSchema);
