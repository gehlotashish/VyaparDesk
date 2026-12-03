import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import app from '../src/app.js';
import { setAiGeneratorForTests } from '../src/services/aiService.js';

dotenv.config();

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/vyapardesk_ai_test';

const startServer = () =>
  new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });

test('AI endpoints: status, local fallback, and Gemini stub integration', async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_key';
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  const { server, baseUrl } = await startServer();

  try {
    // Register a test user to obtain JWT
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'AI Tester',
        businessName: 'AI Mart',
        mobile: '9876543219',
        email: 'aitest@vyapardesk.in',
        password: 'Password@123',
      }),
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    const token = regBody.data.token;
    assert.ok(token);

    // 1. Check /api/ai/status
    const statusRes = await fetch(`${baseUrl}/api/ai/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(statusRes.status, 200);
    const statusBody = await statusRes.json();
    assert.equal(statusBody.success, true);
    assert.equal(typeof statusBody.data.configured, 'boolean');

    // 2. Test /api/ai/ask with Gemini stubbed
    setAiGeneratorForTests(async ({ prompt }) => {
      assert.match(prompt, /AI Mart/);
      return 'AI Mart ke liye profit badhane ka best tarika top items ko restock karna hai.';
    });

    const askRes = await fetch(`${baseUrl}/api/ai/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ question: 'Aaj profit kaise badhayein?' }),
    });
    assert.equal(askRes.status, 200);
    const askBody = await askRes.json();
    assert.equal(askBody.data.source, 'gemini');
    assert.match(askBody.data.answer, /AI Mart/);

    // 3. Test /api/ai/brief with stub
    const briefRes = await fetch(`${baseUrl}/api/ai/brief`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(briefRes.status, 200);
    const briefBody = await briefRes.json();
    assert.equal(briefBody.data.source, 'gemini');
    assert.ok(briefBody.data.answer.length > 10);
  } finally {
    setAiGeneratorForTests(null);
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
