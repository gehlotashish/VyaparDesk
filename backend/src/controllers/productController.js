import Product from '../models/Product.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

const mapProduct = (doc) => ({
  ...doc,
  id: String(doc._id),
  productId: String(doc._id),
});

export const listProducts = asyncHandler(async (req, res) => {
  const items = await Product.find({ userId: req.user.sub })
    .sort({ createdAt: -1 })
    .lean();
  return sendSuccess(res, items.map(mapProduct), 'Products fetched');
});

export const createProduct = asyncHandler(async (req, res) => {
  const body = { ...req.body, userId: req.user.sub };
  if (body.openingStock === undefined) {
    body.openingStock = Number(body.currentStock) || 0;
  }
  const created = await Product.create(body);
  return sendSuccess(res, mapProduct(created.toObject()), 'Product created', 201);
});

export const updateProduct = asyncHandler(async (req, res) => {
  const body = { ...req.body };
  delete body.userId;
  delete body._id;
  delete body.productId;

  const updated = await Product.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.sub },
    { $set: body },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError('Product not found.', 404);
  }
  return sendSuccess(res, mapProduct(updated), 'Product updated');
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const deleted = await Product.findOneAndDelete({
    _id: req.params.id,
    userId: req.user.sub,
  });
  if (!deleted) {
    throw new AppError('Product not found.', 404);
  }
  return sendSuccess(res, { productId: String(deleted._id) }, 'Product deleted');
});
