import Customer from '../models/Customer.js';
import Expense from '../models/Expense.js';
import Product from '../models/Product.js';
import Purchase from '../models/Purchase.js';
import Sale from '../models/Sale.js';
import Settings from '../models/Settings.js';
import StockMovement from '../models/StockMovement.js';
import Supplier from '../models/Supplier.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const getWorkspaceSnapshot = asyncHandler(async (req, res) => {
  const userId = req.user.sub;

  const [products, customers, suppliers, sales, purchases, expenses, movements, settings] =
    await Promise.all([
      Product.find({ userId }).sort({ createdAt: -1 }).lean(),
      Customer.find({ userId }).sort({ isDefaultWalkIn: -1, createdAt: -1 }).lean(),
      Supplier.find({ userId }).sort({ createdAt: -1 }).lean(),
      Sale.find({ userId }).sort({ date: -1, createdAt: -1 }).lean(),
      Purchase.find({ userId }).sort({ date: -1, createdAt: -1 }).lean(),
      Expense.find({ userId }).sort({ date: -1, createdAt: -1 }).lean(),
      StockMovement.find({ userId }).sort({ date: -1, createdAt: -1 }).lean(),
      Settings.findOne({ userId }).lean(),
    ]);

  const customerById = new Map(customers.map((c) => [String(c._id), c]));

  return sendSuccess(
    res,
    {
      products: products.map((p) => ({ ...p, id: String(p._id), productId: String(p._id) })),
      customers: customers.map((c) => ({ ...c, id: String(c._id) })),
      suppliers: suppliers.map((s) => ({ ...s, id: String(s._id) })),
      sales: sales.map((s) => {
        const liveCustomer = s.customerId ? customerById.get(String(s.customerId)) : null;
        return {
          ...s,
          id: String(s._id),
          customerName: liveCustomer?.name || s.customerName || 'Walk-in Customer',
          customerPhone: liveCustomer?.phone ?? s.customerPhone ?? '',
          customer: {
            id: s.customerId ? String(s.customerId) : '',
            name: liveCustomer?.name || s.customerName || 'Walk-in Customer',
            phone: liveCustomer?.phone ?? s.customerPhone ?? '',
            gstin: liveCustomer?.gstin ?? s.customerGstin ?? '',
            state: liveCustomer?.state || s.customerState || 'Rajasthan',
          },
        items: (s.items || []).map((item) => ({
          ...item,
          product: {
            productId: item.productId ? String(item.productId) : '',
            productName: item.productName,
            category: item.category || 'Others',
            sellingPrice: item.sellingPrice,
            taxRate: item.tax,
          },
        })),
      };
      }),
      purchases: purchases.map((p) => ({ ...p, id: String(p._id) })),
      expenses: expenses.map((e) => ({ ...e, id: String(e._id) })),
      movements: movements.map((m) => ({ ...m, id: String(m._id) })),
      settings: settings || {},
    },
    'Workspace snapshot fetched'
  );
});
