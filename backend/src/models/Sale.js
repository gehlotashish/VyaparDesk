import mongoose from 'mongoose';

const saleItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    productName: { type: String, required: true },
    category: { type: String, default: 'Others' },
    sellingPrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    discount: { type: Number, default: 0, min: 0 },
    tax: { type: Number, default: 0, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const saleSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    invoiceNumber: { type: String, required: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
    customerName: { type: String, default: 'Walk-in Customer' },
    customerPhone: { type: String, default: '' },
    customerGstin: { type: String, default: '' },
    customerState: { type: String, default: 'Rajasthan' },
    date: { type: Date, default: Date.now },
    supplyType: { type: String, enum: ['intra', 'inter'], default: 'intra' },
    items: { type: [saleItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    tax: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    remainingAmount: { type: Number, default: 0, min: 0 },
    paymentMethod: { type: String, default: 'UPI' },
    status: { type: String, enum: ['Paid', 'Partial', 'Pending'], default: 'Paid' },
  },
  { timestamps: true }
);

saleSchema.index({ userId: 1, invoiceNumber: 1 }, { unique: true });

export default mongoose.model('Sale', saleSchema);
