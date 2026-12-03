import bcrypt from 'bcryptjs';
import Customer from '../models/Customer.js';
import Expense from '../models/Expense.js';
import Product from '../models/Product.js';
import Purchase from '../models/Purchase.js';
import Sale from '../models/Sale.js';
import Settings from '../models/Settings.js';
import StockMovement from '../models/StockMovement.js';
import Supplier from '../models/Supplier.js';
import User from '../models/User.js';

const daysAgo = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
};

export const ensureUserDefaults = async (user) => {
  const existingSettings = await Settings.findOne({ userId: user._id });
  if (!existingSettings) {
    await Settings.create({
      userId: user._id,
      ownerName: user.fullName,
      businessName: user.businessName,
      phone: user.mobile,
      email: user.email,
      address: user.address || '',
      state: user.state || 'Rajasthan',
      gstin: user.gstRegistered ? user.gstin || '' : '',
      pan: user.pan || '',
    });
  }

  const walkIn = await Customer.findOne({ userId: user._id, isDefaultWalkIn: true });
  if (!walkIn) {
    await Customer.create({
      userId: user._id,
      name: 'Walk-in Customer',
      phone: '',
      address: 'Counter Sale',
      state: user.state || 'Rajasthan',
      isDefaultWalkIn: true,
    });
  }
};

export const seedSampleBusinessData = async (userId, { reset = false } = {}) => {
  if (reset) {
    await Promise.all([
      Product.deleteMany({ userId }),
      Customer.deleteMany({ userId }),
      Supplier.deleteMany({ userId }),
      Sale.deleteMany({ userId }),
      Purchase.deleteMany({ userId }),
      Expense.deleteMany({ userId }),
      StockMovement.deleteMany({ userId }),
    ]);
  }

  const existingCount = await Product.countDocuments({ userId });
  if (existingCount > 0 && !reset) {
    return { seeded: false };
  }

  const products = await Product.insertMany([
    {
      userId,
      productName: 'Aashirvaad Atta 5kg',
      sku: 'GR-AT-001',
      barcode: '8901725121012',
      category: 'Grocery',
      brand: 'Aashirvaad',
      unit: 'bag',
      purchasePrice: 215,
      sellingPrice: 265,
      taxRate: 5,
      openingStock: 80,
      currentStock: 64,
      minimumStock: 15,
    },
    {
      userId,
      productName: 'Tata Salt 1kg',
      sku: 'GR-TS-002',
      barcode: '8904043901015',
      category: 'Grocery',
      brand: 'Tata',
      unit: 'pcs',
      purchasePrice: 21,
      sellingPrice: 28,
      taxRate: 0,
      openingStock: 120,
      currentStock: 5,
      minimumStock: 20,
    },
    {
      userId,
      productName: 'Fortune Sunflower Oil 1L',
      sku: 'GR-FO-003',
      barcode: '8906007281034',
      category: 'Grocery',
      brand: 'Fortune',
      unit: 'ltr',
      purchasePrice: 128,
      sellingPrice: 155,
      taxRate: 5,
      openingStock: 75,
      currentStock: 42,
      minimumStock: 15,
    },
    {
      userId,
      productName: 'Philips 9W LED Bulb',
      sku: 'EL-PH-004',
      barcode: '8718696481234',
      category: 'Electronics',
      brand: 'Philips',
      unit: 'pcs',
      purchasePrice: 78,
      sellingPrice: 120,
      taxRate: 18,
      openingStock: 90,
      currentStock: 56,
      minimumStock: 15,
    },
    {
      userId,
      productName: 'Havells 4-Socket Extension',
      sku: 'EL-HV-005',
      barcode: '8901762140055',
      category: 'Electronics',
      brand: 'Havells',
      unit: 'pcs',
      purchasePrice: 310,
      sellingPrice: 440,
      taxRate: 18,
      openingStock: 40,
      currentStock: 22,
      minimumStock: 8,
    },
    {
      userId,
      productName: 'Surf Excel Easy Wash 1kg',
      sku: 'HM-SE-006',
      barcode: '8901030711060',
      category: 'Home Care',
      brand: 'Surf Excel',
      unit: 'pcs',
      purchasePrice: 105,
      sellingPrice: 138,
      taxRate: 18,
      openingStock: 60,
      currentStock: 0,
      minimumStock: 12,
    },
    {
      userId,
      productName: 'Cotton Polo T-Shirt (L)',
      sku: 'FA-CT-007',
      barcode: '8909911220077',
      category: 'Fashion',
      brand: 'Allen',
      unit: 'pcs',
      purchasePrice: 340,
      sellingPrice: 550,
      taxRate: 12,
      openingStock: 35,
      currentStock: 28,
      minimumStock: 6,
    },
    {
      userId,
      productName: 'Milton Thermosteel Flask 1L',
      sku: 'OT-ML-008',
      barcode: '8902061200088',
      category: 'Others',
      brand: 'Milton',
      unit: 'pcs',
      purchasePrice: 540,
      sellingPrice: 790,
      taxRate: 18,
      openingStock: 25,
      currentStock: 9,
      minimumStock: 10,
    },
  ]);

  const existingWalkIn = await Customer.findOne({ userId, isDefaultWalkIn: true });
  const customersToInsert = [
    ...(existingWalkIn
      ? []
      : [
          {
            userId,
            name: 'Walk-in Customer',
            phone: '',
            address: 'Counter Sale',
            state: 'Rajasthan',
            isDefaultWalkIn: true,
          },
        ]),
    {
      userId,
      name: 'Sharma Traders',
      phone: '9829011223',
      email: 'billing@sharmatraders.in',
      gstin: '08AABCS1429B1Z5',
      address: 'MI Road, Jaipur',
      state: 'Rajasthan',
    },
    {
      userId,
      name: 'Karan Retail',
      phone: '9829044556',
      email: 'karan.retail@gmail.com',
      gstin: '08AADCK8821H1Z2',
      address: 'Station Road, Kota',
      state: 'Rajasthan',
    },
    {
      userId,
      name: 'Anita Gupta',
      phone: '9910077889',
      email: 'anita.gupta@outlook.com',
      address: 'Vaishali Nagar, Jaipur',
      state: 'Rajasthan',
    },
    {
      userId,
      name: 'Arjun Enterprises',
      phone: '9711223344',
      email: 'accounts@arjunent.in',
      gstin: '07AAACA9120K1Z9',
      address: 'Karol Bagh, New Delhi',
      state: 'Delhi',
    },
  ];
  const insertedCustomers = await Customer.insertMany(customersToInsert);
  const customers = existingWalkIn ? [existingWalkIn, ...insertedCustomers] : insertedCustomers;

  const suppliers = await Supplier.insertMany([
    {
      userId,
      name: 'Hindustan Distributors',
      contact: '9811234567',
      email: 'orders@hindustandist.in',
      gstin: '08AABCH4412D1Z1',
      address: 'Vishwakarma Industrial Area, Jaipur',
      paymentTerms: 'Net 15 Days',
    },
    {
      userId,
      name: 'Mahalaxmi Wholesale',
      contact: '9828765432',
      email: 'sales@mahalaxmiwholesale.in',
      gstin: '08AAEFM7721J1Z8',
      address: 'Chandpole Mandi, Jaipur',
      paymentTerms: 'Net 30 Days',
    },
  ]);

  await Sale.insertMany([
    {
      userId,
      invoiceNumber: 'INV-1025',
      customerId: customers[1]._id,
      customerName: customers[1].name,
      customerPhone: customers[1].phone,
      customerGstin: customers[1].gstin,
      customerState: customers[1].state,
      date: daysAgo(1),
      supplyType: 'intra',
      items: [
        {
          productId: products[0]._id,
          productName: products[0].productName,
          category: products[0].category,
          sellingPrice: products[0].sellingPrice,
          quantity: 6,
          discount: 0,
          tax: 5,
          lineTotal: 1669.5,
        },
        {
          productId: products[3]._id,
          productName: products[3].productName,
          category: products[3].category,
          sellingPrice: products[3].sellingPrice,
          quantity: 5,
          discount: 0,
          tax: 18,
          lineTotal: 708,
        },
      ],
      subtotal: 2190,
      discount: 0,
      tax: 187.5,
      total: 2378,
      paidAmount: 2378,
      remainingAmount: 0,
      paymentMethod: 'UPI',
      status: 'Paid',
    },
    {
      userId,
      invoiceNumber: 'INV-1024',
      customerId: customers[2]._id,
      customerName: customers[2].name,
      customerPhone: customers[2].phone,
      customerGstin: customers[2].gstin,
      customerState: customers[2].state,
      date: daysAgo(3),
      supplyType: 'intra',
      items: [
        {
          productId: products[4]._id,
          productName: products[4].productName,
          category: products[4].category,
          sellingPrice: products[4].sellingPrice,
          quantity: 8,
          discount: 5,
          tax: 18,
          lineTotal: 3945.92,
        },
        {
          productId: products[2]._id,
          productName: products[2].productName,
          category: products[2].category,
          sellingPrice: products[2].sellingPrice,
          quantity: 10,
          discount: 0,
          tax: 5,
          lineTotal: 1627.5,
        },
      ],
      subtotal: 5070,
      discount: 176,
      tax: 679.42,
      total: 5573,
      paidAmount: 2500,
      remainingAmount: 3073,
      paymentMethod: 'Udhaar / Credit',
      status: 'Partial',
    },
    {
      userId,
      invoiceNumber: 'INV-1023',
      customerId: customers[4]._id,
      customerName: customers[4].name,
      customerPhone: customers[4].phone,
      customerGstin: customers[4].gstin,
      customerState: customers[4].state,
      date: daysAgo(9),
      supplyType: 'inter',
      items: [
        {
          productId: products[7]._id,
          productName: products[7].productName,
          category: products[7].category,
          sellingPrice: products[7].sellingPrice,
          quantity: 6,
          discount: 5,
          tax: 18,
          lineTotal: 5313.54,
        },
      ],
      subtotal: 4740,
      discount: 237,
      tax: 810.54,
      total: 5314,
      paidAmount: 0,
      remainingAmount: 5314,
      paymentMethod: 'Udhaar / Credit',
      status: 'Pending',
    },
  ]);

  await Purchase.insertMany([
    {
      userId,
      purchaseNumber: 'PUR-4012',
      supplierId: suppliers[0]._id,
      supplierName: suppliers[0].name,
      date: daysAgo(2),
      items: [
        {
          productId: products[0]._id,
          productName: products[0].productName,
          quantity: 20,
          purchasePrice: 215,
          discount: 0,
          tax: 5,
          total: 4515,
        },
      ],
      subtotal: 4300,
      discount: 0,
      tax: 215,
      total: 4515,
      paidAmount: 0,
      remainingAmount: 4515,
      status: 'Pending',
    },
  ]);

  await Expense.insertMany([
    {
      userId,
      date: daysAgo(4),
      description: 'Shop Monthly Electricity Bill',
      category: 'Utilities',
      paymentMethod: 'UPI',
      referenceNumber: 'ELEC-NOV-26',
      amount: 1850,
      notes: 'Commercial meter',
    },
    {
      userId,
      date: daysAgo(12),
      description: 'Local Tempo Delivery Charges',
      category: 'Travel',
      paymentMethod: 'Cash',
      referenceNumber: 'TRP-088',
      amount: 650,
      notes: 'Stock inward transport',
    },
  ]);

  await StockMovement.insertMany([
    {
      userId,
      productId: products[0]._id,
      productName: products[0].productName,
      type: 'OUT',
      quantity: 6,
      previousStock: 70,
      newStock: 64,
      reason: 'Sale #INV-1025',
      date: daysAgo(1),
    },
    {
      userId,
      productId: products[0]._id,
      productName: products[0].productName,
      type: 'IN',
      quantity: 20,
      previousStock: 50,
      newStock: 70,
      reason: 'Purchase #PUR-4012',
      date: daysAgo(2),
    },
  ]);

  return { seeded: true };
};

export const ensureDemoAccountSeeded = async () => {
  const email = 'ashish@vyapardesk.in';
  let demoUser = await User.findOne({ email });

  if (!demoUser) {
    const passwordHash = await bcrypt.hash('Vyapar@123', 10);
    demoUser = await User.create({
      fullName: 'Ashish Gehlot',
      businessName: 'Sharma General Store',
      mobile: '9829012345',
      email,
      passwordHash,
      onboardingCompleted: true,
      businessType: 'Retail Store',
      businessCategory: 'Grocery & FMCG',
      address: 'Shop 14, Johari Bazaar, Jaipur',
      state: 'Rajasthan',
      city: 'Jaipur',
      pincode: '302003',
      gstRegistered: true,
      gstin: '08AABCS1429B1Z5',
      pan: 'AABCS1429B',
    });
  }

  await ensureUserDefaults(demoUser);
  await seedSampleBusinessData(demoUser._id);
  return demoUser;
};
