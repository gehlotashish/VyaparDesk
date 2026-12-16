import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import app from '../src/app.js';

dotenv.config();

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/vyapardesk_crud_test';

const startServer = () =>
  new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });

const apiJson = async (url, { method = 'GET', token, body } = {}) => {
  const res = await fetch(url, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json();
  return { status: res.status, body: json };
};

test('Clean signup, Purchases, Inventory Adjust, Customers/Suppliers sync, Expenses & Settings', async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_key';
  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  const { server, baseUrl } = await startServer();

  try {
    // 1. Register new user -> verify clean workspace (0 sample products/sales)
    const reg = await apiJson(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      body: {
        fullName: 'CRUD Tester',
        businessName: 'Clean Store',
        mobile: '9876500001',
        email: 'crud@vyapardesk.in',
        password: 'Password@123',
      },
    });
    assert.equal(reg.status, 201);
    const token = reg.body.data.token;

    const initialSnap = await apiJson(`${baseUrl}/api/dashboard/snapshot`, { token });
    assert.equal(initialSnap.status, 200);
    assert.equal(initialSnap.body.data.products.length, 0);
    assert.equal(initialSnap.body.data.sales.length, 0);
    assert.equal(initialSnap.body.data.customers.length, 1); // Walk-in Customer only

    // 2. Create Product & Supplier
    const prodRes = await apiJson(`${baseUrl}/api/products`, {
      method: 'POST',
      token,
      body: {
        productName: 'Tata Tea Gold 500g',
        sku: 'TEA-500',
        category: 'Beverages',
        purchasePrice: 200,
        sellingPrice: 250,
        currentStock: 10,
        minimumStock: 5,
      },
    });
    assert.equal(prodRes.status, 201);
    const productId = prodRes.body.data.id;

    const supRes = await apiJson(`${baseUrl}/api/suppliers`, {
      method: 'POST',
      token,
      body: { name: 'Jaipur Wholesale', contact: '9876511111', paymentTerms: 'Net 15 Days' },
    });
    assert.equal(supRes.status, 201);
    const supplierId = supRes.body.data.id;

    // 3. Create Purchase (+5 stock) & record partial supplier payment
    const purRes = await apiJson(`${baseUrl}/api/purchases`, {
      method: 'POST',
      token,
      body: {
        supplierId,
        supplierName: 'Jaipur Wholesale',
        items: [{ productId, productName: 'Tata Tea Gold 500g', quantity: 5, purchasePrice: 200, total: 1000 }],
        subtotal: 1000,
        total: 1000,
      },
    });
    assert.equal(purRes.status, 201);
    const purchaseId = purRes.body.data.id;

    const purPay = await apiJson(`${baseUrl}/api/purchases/${purchaseId}/payment`, {
      method: 'PATCH',
      token,
      body: { amount: 400 },
    });
    assert.equal(purPay.status, 200);
    assert.equal(purPay.body.data.remainingAmount, 600);
    assert.equal(purPay.body.data.status, 'Partial');

    // 4. Adjust Inventory (+5 add, -2 reduce -> 10 + 5 + 5 - 2 = 18)
    const adjAdd = await apiJson(`${baseUrl}/api/inventory/adjust`, {
      method: 'POST',
      token,
      body: { productId, mode: 'add', quantity: 5, reason: 'Extra stock count' },
    });
    assert.equal(adjAdd.status, 200);
    assert.equal(adjAdd.body.data.product.currentStock, 20);

    const adjRed = await apiJson(`${baseUrl}/api/inventory/adjust`, {
      method: 'POST',
      token,
      body: { productId, mode: 'reduce', quantity: 2, reason: 'Damaged pack' },
    });
    assert.equal(adjRed.status, 200);
    assert.equal(adjRed.body.data.product.currentStock, 18);

    const movRes = await apiJson(`${baseUrl}/api/inventory/movements`, { token });
    assert.equal(movRes.status, 200);
    assert.ok(movRes.body.data.length >= 3);

    // 5. Create Customer -> Create Partial Sale -> Update Customer -> Verify Sale syncs!
    const custRes = await apiJson(`${baseUrl}/api/customers`, {
      method: 'POST',
      token,
      body: { name: 'Mohan Lal', phone: '9876522222' },
    });
    assert.equal(custRes.status, 201);
    const custId = custRes.body.data.id;

    const saleRes = await apiJson(`${baseUrl}/api/sales`, {
      method: 'POST',
      token,
      body: {
        invoiceNumber: 'INV-5001',
        customer: { id: custId, name: 'Mohan Lal', phone: '9876522222' },
        items: [{ productId, quantity: 2, lineTotal: 500 }],
        subtotal: 500,
        total: 500,
        paidAmount: 200,
        paymentMethod: 'UPI',
      },
    });
    assert.equal(saleRes.status, 201);
    assert.equal(saleRes.body.data.status, 'Partial');
    assert.equal(saleRes.body.data.remainingAmount, 300);

    const custUpd = await apiJson(`${baseUrl}/api/customers/${custId}`, {
      method: 'PUT',
      token,
      body: { name: 'Mohan Sharma', phone: '9876599999' },
    });
    assert.equal(custUpd.status, 200);

    const snapAfter = await apiJson(`${baseUrl}/api/dashboard/snapshot`, { token });
    assert.equal(snapAfter.body.data.sales[0].customer.name, 'Mohan Sharma');
    assert.equal(snapAfter.body.data.sales[0].customer.phone, '9876599999');

    // 6. Expenses CRUD & Settings upiId
    const expCreate = await apiJson(`${baseUrl}/api/expenses`, {
      method: 'POST',
      token,
      body: { description: 'Monthly Electricity Bill', category: 'Electricity', amount: 1200, notes: 'Shop bill' },
    });
    assert.equal(expCreate.status, 201);
    const expId = expCreate.body.data.id;

    const expDel = await apiJson(`${baseUrl}/api/expenses/${expId}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(expDel.status, 200);

    const setRes = await apiJson(`${baseUrl}/api/settings`, {
      method: 'PUT',
      token,
      body: { upiId: 'cleanstore@ybl' },
    });
    assert.equal(setRes.status, 200);
    assert.equal(setRes.body.data.upiId, 'cleanstore@ybl');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
