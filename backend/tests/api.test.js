import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import app from '../src/app.js';

dotenv.config();

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/vyapardesk_test';

const startServer = () =>
  new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });

test('Full MERN Auth, Onboarding, Product CRUD, POS Sale, and Snapshot APIs', async (t) => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_key';
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  const { server, baseUrl } = await startServer();

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  // 1. Register user
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Test Merchant',
      businessName: 'Merchant Mart',
      mobile: '9876501234',
      email: 'merchant@test.in',
      password: 'Password@123',
    }),
  });
  assert.equal(regRes.status, 201);
  const regJson = await regRes.json();
  assert.equal(regJson.success, true);
  assert.ok(regJson.data.token);
  assert.equal(regJson.data.user.onboardingCompleted, false);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${regJson.data.token}`,
  };

  // 2. Onboarding completion
  const obRes = await fetch(`${baseUrl}/api/auth/onboarding`, {
    method: 'PUT',
    headers: authHeaders,
    body: JSON.stringify({
      businessName: 'Merchant Super Mart',
      businessType: 'Retail Store',
      gstRegistered: 'Yes',
      gstin: '08AABCS1429B1Z5',
    }),
  });
  assert.equal(obRes.status, 200);
  const obJson = await obRes.json();
  assert.equal(obJson.data.user.onboardingCompleted, true);
  assert.equal(obJson.data.user.businessName, 'Merchant Super Mart');

  // 3. Login with mobile & password
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: '9876501234',
      password: 'Password@123',
    }),
  });
  assert.equal(loginRes.status, 200);
  const loginJson = await loginRes.json();
  assert.ok(loginJson.data.token);

  // 4. Create product & verify stock decrement on sale
  const prodRes = await fetch(`${baseUrl}/api/products`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      productName: 'Test Basmati Rice 5kg',
      sku: 'TST-BR-01',
      category: 'Grocery',
      purchasePrice: 300,
      sellingPrice: 400,
      taxRate: 5,
      currentStock: 20,
      minimumStock: 5,
    }),
  });
  assert.equal(prodRes.status, 201);
  const prodJson = await prodRes.json();
  const productId = prodJson.data.productId;

  const saleRes = await fetch(`${baseUrl}/api/sales`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      supplyType: 'intra',
      items: [{ productId, quantity: 3, tax: 5, lineTotal: 1260 }],
      subtotal: 1200,
      discount: 0,
      tax: 60,
      total: 1260,
      paidAmount: 1260,
      paymentMethod: 'UPI',
    }),
  });
  assert.equal(saleRes.status, 201);

  // 5. Verify snapshot reflects updated stock (20 - 3 = 17)
  const snapRes = await fetch(`${baseUrl}/api/dashboard/snapshot`, {
    headers: authHeaders,
  });
  assert.equal(snapRes.status, 200);
  const snapJson = await snapRes.json();
  const updatedProd = snapJson.data.products.find((p) => p.productId === productId);
  assert.equal(updatedProd.currentStock, 17);
});
