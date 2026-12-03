import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import Settings from '../models/Settings.js';
import StockMovement from '../models/StockMovement.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

const formatSale = (doc) => ({
  ...doc,
  id: String(doc._id),
  customer: {
    id: doc.customerId ? String(doc.customerId) : '',
    name: doc.customerName || 'Walk-in Customer',
    phone: doc.customerPhone || '',
    gstin: doc.customerGstin || '',
    state: doc.customerState || 'Rajasthan',
  },
  items: (doc.items || []).map((item) => ({
    ...item,
    product: {
      productId: item.productId ? String(item.productId) : '',
      productName: item.productName,
      category: item.category || 'Others',
      sellingPrice: item.sellingPrice,
      taxRate: item.tax,
    },
  })),
});

export const listSales = asyncHandler(async (req, res) => {
  const sales = await Sale.find({ userId: req.user.sub })
    .sort({ date: -1, createdAt: -1 })
    .lean();
  return sendSuccess(res, sales.map(formatSale), 'Sales fetched');
});

export const createSale = asyncHandler(async (req, res) => {
  const {
    invoiceNumber,
    customer,
    supplyType = 'intra',
    items = [],
    subtotal,
    discount = 0,
    tax = 0,
    total,
    paidAmount,
    paymentMethod = 'UPI',
  } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('Sale must include at least one item.', 400);
  }

  const settings = await Settings.findOne({ userId: req.user.sub });
  const invNo =
    invoiceNumber ||
    `${settings?.invoicePrefix || 'INV-'}${settings?.nextInvoiceNumber || Date.now()}`;

  const normalizedItems = [];
  for (const item of items) {
    const pid = item.productId || item.product?.productId || item.product?._id;
    const qty = Number(item.quantity) || 0;
    if (!pid || qty <= 0) {
      throw new AppError('Each sale item requires a valid product and quantity.', 400);
    }

    const product = await Product.findOne({ _id: pid, userId: req.user.sub });
    if (!product) {
      throw new AppError('Referenced product not found.', 404);
    }
    if (product.currentStock < qty) {
      throw new AppError(`Insufficient stock for ${product.productName}.`, 400);
    }

    const prevStock = product.currentStock;
    product.currentStock = Math.max(0, prevStock - qty);
    await product.save();

    await StockMovement.create({
      userId: req.user.sub,
      productId: product._id,
      productName: product.productName,
      type: 'OUT',
      quantity: qty,
      previousStock: prevStock,
      newStock: product.currentStock,
      reason: `Sale #${invNo}`,
      date: new Date(),
    });

    normalizedItems.push({
      productId: product._id,
      productName: product.productName,
      category: product.category,
      sellingPrice: product.sellingPrice,
      quantity: qty,
      discount: Number(item.discount) || 0,
      tax: Number(item.tax ?? product.taxRate) || 0,
      lineTotal: Number(item.lineTotal) || product.sellingPrice * qty,
    });
  }

  const totalNum = Number(total) || 0;
  const paidNum = paidAmount === undefined ? totalNum : Math.min(totalNum, Math.max(0, Number(paidAmount) || 0));
  const remainingNum = Math.max(0, totalNum - paidNum);
  const status = remainingNum === 0 ? 'Paid' : paidNum > 0 ? 'Partial' : 'Pending';

  const sale = await Sale.create({
    userId: req.user.sub,
    invoiceNumber: invNo,
    customerId: customer?.id || customer?._id || undefined,
    customerName: customer?.name || 'Walk-in Customer',
    customerPhone: customer?.phone || '',
    customerGstin: customer?.gstin || '',
    customerState: customer?.state || 'Rajasthan',
    date: new Date(),
    supplyType,
    items: normalizedItems,
    subtotal: Number(subtotal) || 0,
    discount: Number(discount) || 0,
    tax: Number(tax) || 0,
    total: totalNum,
    paidAmount: paidNum,
    remainingAmount: remainingNum,
    paymentMethod,
    status,
  });

  if (settings) {
    settings.nextInvoiceNumber = (Number(settings.nextInvoiceNumber) || 1026) + 1;
    await settings.save();
  }

  return sendSuccess(res, formatSale(sale.toObject()), 'Sale completed', 201);
});

export const recordSalePayment = asyncHandler(async (req, res) => {
  const sale = await Sale.findOne({ _id: req.params.id, userId: req.user.sub });
  if (!sale) {
    throw new AppError('Sale invoice not found.', 404);
  }

  const amount = req.body?.amount === undefined ? sale.remainingAmount : Number(req.body.amount);
  if (Number.isNaN(amount) || amount <= 0) {
    throw new AppError('Valid payment amount is required.', 400);
  }

  sale.paidAmount = Math.min(sale.total, (Number(sale.paidAmount) || 0) + amount);
  sale.remainingAmount = Math.max(0, sale.total - sale.paidAmount);
  sale.status = sale.remainingAmount === 0 ? 'Paid' : 'Partial';
  await sale.save();

  return sendSuccess(res, formatSale(sale.toObject()), 'Payment recorded');
});
