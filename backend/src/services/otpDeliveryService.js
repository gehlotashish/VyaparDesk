import nodemailer from 'nodemailer';
import { AppError } from '../utils/asyncHandler.js';

let customMailTransporter = null;
let customSmsSender = null;

export const setMailTransporterForTests = (transporter) => {
  customMailTransporter = transporter || null;
};

export const setSmsSenderForTests = (senderFn) => {
  customSmsSender = senderFn || null;
};

export const isSmtpConfigured = () =>
  Boolean(
    customMailTransporter ||
      (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
  );

export const isSmsConfigured = () =>
  Boolean(
    customSmsSender ||
      process.env.SMS_WEBHOOK_URL ||
      (process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_FROM_NUMBER)
  );

const createMailTransporter = () => {
  if (customMailTransporter) return customMailTransporter;

  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
};

export const sendOtpEmail = async ({ to, fullName, otp }) => {
  const transporter = createMailTransporter();
  const from = process.env.SMTP_FROM || `"VyaparDesk" <${process.env.SMTP_USER}>`;
  const greetingName = fullName || 'Partner';

  await transporter.sendMail({
    from,
    to,
    subject: `${otp} is your VyaparDesk password reset code`,
    text: `Hello ${greetingName},\n\nYour VyaparDesk verification code is ${otp}. It expires in 15 minutes.\n\nIf you did not request a password reset, please ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5eaf2; border-radius: 12px; overflow: hidden;">
        <div style="background: #102447; color: #ffffff; padding: 18px 24px;">
          <strong style="font-size: 18px;">Vyapar<span style="color: #ff8500;">Desk</span></strong>
        </div>
        <div style="padding: 24px; color: #172554;">
          <p style="margin-top: 0;">Hello ${greetingName},</p>
          <p>Use the verification code below to reset your VyaparDesk password:</p>
          <div style="margin: 20px 0; padding: 14px; text-align: center; background: #f5f7fc; border-radius: 10px; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #102447;">
            ${otp}
          </div>
          <p style="font-size: 13px; color: #64748b;">This code is valid for 15 minutes. Never share it with anyone.</p>
        </div>
      </div>
    `,
  });
};

export const sendOtpSms = async ({ toMobile, otp }) => {
  const formattedNumber = toMobile.startsWith('+') ? toMobile : `+91${toMobile}`;
  const messageBody = `Your VyaparDesk password reset OTP is ${otp}. Valid for 15 minutes.`;

  if (customSmsSender) {
    await customSmsSender({ to: formattedNumber, message: messageBody, otp });
    return;
  }

  if (process.env.SMS_WEBHOOK_URL) {
    const res = await fetch(process.env.SMS_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.SMS_WEBHOOK_TOKEN
          ? { Authorization: `Bearer ${process.env.SMS_WEBHOOK_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({ to: formattedNumber, message: messageBody, otp }),
    });
    if (!res.ok) {
      throw new Error(`SMS webhook failed with status ${res.status}`);
    }
    return;
  }

  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');

  const params = new URLSearchParams({
    To: formattedNumber,
    From: from,
    Body: messageBody,
  });

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    }
  );

  if (!res.ok) {
    throw new Error(`Twilio SMS API failed with status ${res.status}`);
  }
};

export const deliverPasswordResetOtp = async ({ user, otp, identifier }) => {
  const isMobileInput = /^[6-9]\d{9}$/.test(identifier.trim());

  if (isMobileInput && isSmsConfigured() && user.mobile) {
    await sendOtpSms({ toMobile: user.mobile, otp });
    return { channel: 'sms', target: user.mobile };
  }

  if (isSmtpConfigured() && user.email) {
    await sendOtpEmail({ to: user.email, fullName: user.fullName, otp });
    return { channel: 'email', target: user.email };
  }

  if (isSmsConfigured() && user.mobile) {
    await sendOtpSms({ toMobile: user.mobile, otp });
    return { channel: 'sms', target: user.mobile };
  }

  if (process.env.NODE_ENV === 'production') {
    throw new AppError(
      'Password reset delivery service (SMTP or SMS) is not configured.',
      503
    );
  }

  return { channel: 'dev-fallback', target: identifier.trim() };
};
