import mongoose from 'mongoose';

const expenseSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: Date, default: Date.now },
    description: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    paymentMethod: { type: String, default: 'UPI' },
    referenceNumber: { type: String, trim: true, default: '' },
    amount: { type: Number, required: true, min: 0 },
    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('Expense', expenseSchema);
