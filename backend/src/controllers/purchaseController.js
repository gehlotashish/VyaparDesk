import Product from '../models/Product.js';
import Purchase from '../models/Purchase.js';
import StockMovement from '../models/StockMovement.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

const mapPurchase = (doc) => ({
  ...doc,
  id: String(doc._id),
});

export const listPurchases = asyncHandler(async (req, res) => {
  const purchases = await Purchase.find({ userId: req.user.sub })
    .sort({ date: -1, createdAt: -1 })
    .lean();
  return sendSuccess(res, purchases.map(mapPurchase), 'Purchases fetched');
});

export const createPurchase = asyncHandler(async (req, res) => {
  const {
    purchaseNumber,
    supplierId,
    supplierName,
    date,
    items = [],
    subtotal = 0,
    discount = 0,
    tax = 0,
    total = 0,
  } = req.body || {};

  if (!supplierName || !Array.isArray(items) || items.length === 0) {
    throw new AppError('Supplier and at least one purchase item are required.', 400);
  }

  const purNo = purchaseNumber || `PUR-${Math.floor(4013 + Math.random() * 50000)}`;
  const validItems = items
    .map((item) => ({
      pid: item.productId ? String(item.productId) : '',
      qty: Number(item.quantity) || 0,
    }))
    .filter((item) => item.pid && item.qty > 0);

  const uniqueIds = [...new Set(validItems.map((i) => i.pid))];
  const products = uniqueIds.length
    ? await Product.find({ _id: { $in: uniqueIds }, userId: req.user.sub }).lean()
    : [];

  const productById = new Map(products.map((p) => [String(p._id), { ...p }]));
  const stockDeltaById = new Map();
  const movementDocs = [];
  const now = new Date();

  for (const { pid, qty } of validItems) {
    const product = productById.get(pid);
    if (!product) continue;

    const prevStock = Number(product.currentStock) || 0;
    const nextStock = prevStock + qty;
    product.currentStock = nextStock;
    stockDeltaById.set(pid, (stockDeltaById.get(pid) || 0) + qty);

    movementDocs.push({
      userId: req.user.sub,
      productId: product._id,
      productName: product.productName,
      type: 'IN',
      quantity: qty,
      previousStock: prevStock,
      newStock: nextStock,
      reason: `Purchase #${purNo}`,
      date: now,
    });
  }

  const bulkOps = Array.from(stockDeltaById.entries()).map(([pid, delta]) => ({
    updateOne: {
      filter: { _id: pid, userId: req.user.sub },
      update: { $inc: { currentStock: delta } },
    },
  }));

  const totalNum = Number(total) || 0;
  const writes = [
    Purchase.create({
      userId: req.user.sub,
      purchaseNumber: purNo,
      supplierId: supplierId || undefined,
      supplierName,
      date: date ? new Date(date) : now,
      items,
      subtotal: Number(subtotal) || 0,
      discount: Number(discount) || 0,
      tax: Number(tax) || 0,
      total: totalNum,
      paidAmount: 0,
      remainingAmount: totalNum,
      status: 'Pending',
    }),
  ];

  if (bulkOps.length) writes.push(Product.bulkWrite(bulkOps));
  if (movementDocs.length) writes.push(StockMovement.insertMany(movementDocs));

  const [created] = await Promise.all(writes);

  return sendSuccess(res, mapPurchase(created.toObject()), 'Purchase recorded', 201);
});

export const recordPurchasePayment = asyncHandler(async (req, res) => {
  const purchase = await Purchase.findOne({ _id: req.params.id, userId: req.user.sub });
  if (!purchase) {
    throw new AppError('Purchase bill not found.', 404);
  }

  const amount =
    req.body?.amount === undefined ? purchase.remainingAmount : Number(req.body.amount);
  if (Number.isNaN(amount) || amount <= 0) {
    throw new AppError('Valid payment amount is required.', 400);
  }

  purchase.paidAmount = Math.min(purchase.total, (Number(purchase.paidAmount) || 0) + amount);
  purchase.remainingAmount = Math.max(0, purchase.total - purchase.paidAmount);
  purchase.status = purchase.remainingAmount === 0 ? 'Paid' : 'Partial';
  await purchase.save();

  return sendSuccess(res, mapPurchase(purchase.toObject()), 'Purchase payment recorded');
});
