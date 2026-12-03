import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import app from '../src/app.js';
import {
  setMailTransporterForTests,
  setSmsSenderForTests,
} from '../src/services/otpDeliveryService.js';

dotenv.config();

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/vyapardesk_otp_test';

const startServer = () =>
  new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });

test('Forgot & Reset Password via Email OTP, SMS OTP, and attempt lockout', async (t) => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_key';
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  const { server, baseUrl } = await startServer();

  t.after(async () => {
    setMailTransporterForTests(null);
    setSmsSenderForTests(null);
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  // Register user first
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'OTP Test User',
      businessName: 'OTP Test Store',
      mobile: '9829098765',
      email: 'otptest@vyapardesk.in',
      password: 'OldPassword@123',
    }),
  });
  assert.equal(regRes.status, 201);

  // 1. Test Email OTP Delivery via Nodemailer stub
  let capturedEmailOtp = null;
  let capturedEmailTo = null;
  setMailTransporterForTests({
    sendMail: async (mailOptions) => {
      capturedEmailTo = mailOptions.to;
      const match = mailOptions.subject.match(/(\d{6})/);
      capturedEmailOtp = match?.[1] || null;
    },
  });

  const fpEmailRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'otptest@vyapardesk.in' }),
  });
  assert.equal(fpEmailRes.status, 200);
  const fpEmailJson = await fpEmailRes.json();
  assert.equal(fpEmailJson.data.deliveryChannel, 'email');
  assert.equal(fpEmailJson.data.devOtpHint, undefined);
  assert.equal(capturedEmailTo, 'otptest@vyapardesk.in');
  assert.match(capturedEmailOtp, /^\d{6}$/);

  // 2. Test SMS OTP Delivery via SMS sender stub
  let capturedSmsOtp = null;
  let capturedSmsTo = null;
  setSmsSenderForTests(async ({ to, otp }) => {
    capturedSmsTo = to;
    capturedSmsOtp = otp;
  });

  const fpSmsRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: '9829098765' }),
  });
  assert.equal(fpSmsRes.status, 200);
  const fpSmsJson = await fpSmsRes.json();
  assert.equal(fpSmsJson.data.deliveryChannel, 'sms');
  assert.equal(fpSmsJson.data.devOtpHint, undefined);
  assert.equal(capturedSmsTo, '+919829098765');
  assert.match(capturedSmsOtp, /^\d{6}$/);

  // 3. Test brute-force lockout after 5 wrong OTP attempts
  for (let i = 1; i <= 4; i++) {
    const badRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: '9829098765',
        otp: '000000',
        newPassword: 'NewPassword@123',
      }),
    });
    assert.equal(badRes.status, 400);
  }
  const lockRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: '9829098765',
      otp: '000000',
      newPassword: 'NewPassword@123',
    }),
  });
  assert.equal(lockRes.status, 429);

  // 4. Request fresh OTP and successfully reset password
  const fpFreshRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: '9829098765' }),
  });
  assert.equal(fpFreshRes.status, 200);

  const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: '9829098765',
      otp: capturedSmsOtp,
      newPassword: 'NewPassword@123',
    }),
  });
  assert.equal(resetRes.status, 200);

  // 5. Login with new password succeeds
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'otptest@vyapardesk.in',
      password: 'NewPassword@123',
    }),
  });
  assert.equal(loginRes.status, 200);
});
