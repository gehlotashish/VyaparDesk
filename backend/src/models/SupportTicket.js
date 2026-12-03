import mongoose from 'mongoose';

const supportTicketSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ticketRef: { type: String, required: true, unique: true },
    category: { type: String, required: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    status: { type: String, enum: ['Open', 'In Progress', 'Resolved'], default: 'Open' },
  },
  { timestamps: true }
);

export default mongoose.model('SupportTicket', supportTicketSchema);
