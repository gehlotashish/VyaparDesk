import Product from '../models/Product.js';
import StockMovement from '../models/StockMovement.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const listMovements = asyncHandler(async (req, res) => {
  const items = await StockMovement.find({ userId: req.user.sub })
    .sort({ date: -1, createdAt: -1 })
    .lean();
  return sendSuccess(
    res,
    items.map((m) => ({ ...m, id: String(m._id) })),
    'Stock movements fetched'
  );
});

export const adjustStock = asyncHandler(async (req, res) => {
  const { productId, mode = 'add', quantity, reason } = req.body || {};
  const qty = Number(quantity);

  if (!productId || Number.isNaN(qty) || qty < 0) {
    throw new AppError('Valid productId and non-negative quantity are required.', 400);
  }

  const product = await Product.findOne({ _id: productId, userId: req.user.sub });
  if (!product) {
    throw new AppError('Product not found.', 404);
  }

  const prevStock = Number(product.currentStock) || 0;
  let nextStock = prevStock;
  let type = 'ADJUSTMENT';
  let delta = qty;

  if (mode === 'add') {
    nextStock = prevStock + qty;
    type = 'IN';
  } else if (mode === 'reduce') {
    nextStock = Math.max(0, prevStock - qty);
    type = 'OUT';
    delta = -(prevStock - nextStock);
  } else if (mode === 'set') {
    nextStock = Math.max(0, qty);
    delta = nextStock - prevStock;
  } else {
    throw new AppError('Invalid adjustment mode.', 400);
  }

  product.currentStock = nextStock;
  await product.save();

  const movement = await StockMovement.create({
    userId: req.user.sub,
    productId: product._id,
    productName: product.productName,
    type,
    quantity: delta,
    previousStock: prevStock,
    newStock: nextStock,
    reason: reason?.trim() || 'Manual adjustment',
    date: new Date(),
  });

  return sendSuccess(
    res,
    {
      product: { ...product.toObject(), id: String(product._id), productId: String(product._id) },
      movement: { ...movement.toObject(), id: String(movement._id) },
    },
    'Stock adjusted successfully'
  );
});
