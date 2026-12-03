import SupportTicket from '../models/SupportTicket.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const createTicket = asyncHandler(async (req, res) => {
  const { category = 'General', subject, message } = req.body || {};
  if (!subject?.trim() || !message?.trim()) {
    throw new AppError('Subject and message are required.', 400);
  }

  const ticketRef = `VD-${Math.floor(10000 + Math.random() * 90000)}`;
  const ticket = await SupportTicket.create({
    userId: req.user.sub,
    ticketRef,
    category,
    subject: subject.trim(),
    message: message.trim(),
  });

  return sendSuccess(res, ticket.toObject(), 'Support request submitted', 201);
});
