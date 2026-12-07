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

    // 4. Test /api/ai/parse-bill-image validation errors
    const missingImgRes = await fetch(`${baseUrl}/api/ai/parse-bill-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(missingImgRes.status, 400);

    const badMimeRes = await fetch(`${baseUrl}/api/ai/parse-bill-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        imageBase64: 'dGVzdA==',
        mimeType: 'application/pdf',
      }),
    });
    assert.equal(badMimeRes.status, 400);

    // 5. Seed catalog products and test /api/ai/parse-bill-image matching + stock cap
    const createProd = async (payload) => {
      const res = await fetch(`${baseUrl}/api/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 201);
      return (await res.json()).data;
    };

    const milk = await createProd({
      productName: 'Amul Gold Milk 1L',
      sku: 'AMUL-01',
      category: 'Dairy',
      unit: 'ltr',
      purchasePrice: 54,
      sellingPrice: 66,
      currentStock: 10,
    });
    const oil = await createProd({
      productName: 'Saffola Gold Oil 2L',
      sku: 'SAF-01',
      category: 'Grocery',
      unit: 'ltr',
      purchasePrice: 280,
      sellingPrice: 325,
      currentStock: 2,
    });
    const maggi = await createProd({
      productName: 'Maggi Noodles 70g',
      sku: 'MAGGI-01',
      category: 'Snacks',
      unit: 'pkt',
      purchasePrice: 11,
      sellingPrice: 14,
      currentStock: 0,
    });

    setAiGeneratorForTests(async ({ prompt, inlineData, responseMimeType }) => {
      assert.equal(inlineData?.mimeType, 'image/jpeg');
      assert.equal(inlineData?.data, 'dGVzdGltYWdl');
      assert.equal(responseMimeType, 'application/json');
      assert.match(prompt, /Amul Gold Milk 1L/);

      return JSON.stringify({
        customerHint: 'Ramesh',
        matched: [
          {
            productId: milk.productId,
            quantity: 2,
            rawText: 'Amul Doodh 2 ltr',
            confidence: 'high',
          },
          {
            productId: 'hallucinated-id',
            quantity: 1,
            rawText: 'Amul Gold Milk',
            confidence: 'medium',
          },
          {
            productId: oil.productId,
            quantity: 5,
            rawText: 'Saffola Tel 5 ltr',
            confidence: 'high',
          },
          {
            productId: maggi.productId,
            quantity: 3,
            rawText: 'Maggi 3 pkt',
            confidence: 'high',
          },
        ],
        unmatched: [
          {
            rawText: 'Chai patti 250g',
            quantity: 1,
            reason: 'Not found in catalog',
          },
        ],
      });
    });

    const scanRes = await fetch(`${baseUrl}/api/ai/parse-bill-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        imageBase64: 'data:image/jpg;base64,dGVzdGltYWdl',
      }),
    });
    assert.equal(scanRes.status, 200);
    const scanBody = await scanRes.json();
    assert.equal(scanBody.data.customerHint, 'Ramesh');
    assert.equal(scanBody.data.matchedItems.length, 2);

    const matchedMilk = scanBody.data.matchedItems.find((i) => i.productId === milk.productId);
    const matchedOil = scanBody.data.matchedItems.find((i) => i.productId === oil.productId);
    assert.equal(matchedMilk.quantity, 3);
    assert.equal(matchedMilk.stockWarning, null);
    assert.equal(matchedOil.requestedQty, 5);
    assert.equal(matchedOil.quantity, 2);
    assert.ok(matchedOil.stockWarning);

    assert.equal(scanBody.data.unmatchedItems.length, 2);
    const outMaggi = scanBody.data.unmatchedItems.find(
      (i) => i.suggestedProductId === maggi.productId
    );
    assert.equal(outMaggi?.outOfStock, true);
    const missingTea = scanBody.data.unmatchedItems.find((i) => /Chai patti/i.test(i.rawText));
    assert.equal(missingTea?.outOfStock, false);
    assert.deepEqual(scanBody.data.summary, {
      totalLinesDetected: 4,
      matchedCount: 2,
      unmatchedCount: 2,
      stockAdjustedCount: 1,
    });
  } finally {
    setAiGeneratorForTests(null);
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
