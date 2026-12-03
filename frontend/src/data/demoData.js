import {
  getCustomers,
  getExpenses,
  getProducts,
  getPurchases,
  getSales,
  getSettings,
  getSuppliers,
  setCustomers,
  setExpenses,
  setProducts,
  setPurchases,
  setSales,
  setSettings,
  setSuppliers,
} from '../utils/storage';

const STOCK_MOVEMENTS_KEY = 'vyapardesk_stock_movements';
const DEMO_INIT_KEY = 'vyapardesk_demo_initialized_v1';

const daysAgoIso = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
};

export const DEMO_PRODUCTS = [
  {
    productId: 101,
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
    status: 'Active',
  },
  {
    productId: 102,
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
    status: 'Active',
  },
  {
    productId: 103,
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
    status: 'Active',
  },
  {
    productId: 104,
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
    status: 'Active',
  },
  {
    productId: 105,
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
    status: 'Active',
  },
  {
    productId: 106,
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
    status: 'Active',
  },
  {
    productId: 107,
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
    status: 'Active',
  },
  {
    productId: 108,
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
    status: 'Active',
  },
];

export const DEMO_CUSTOMERS = [
  {
    id: 1,
    name: 'Walk-in Customer',
    phone: '',
    email: '',
    gstin: '',
    address: 'Counter Sale',
    state: 'Rajasthan',
  },
  {
    id: 2,
    name: 'Sharma Traders',
    phone: '9829011223',
    email: 'billing@sharmatraders.in',
    gstin: '08AABCS1429B1Z5',
    address: 'MI Road, Jaipur',
    state: 'Rajasthan',
  },
  {
    id: 3,
    name: 'Karan Retail',
    phone: '9829044556',
    email: 'karan.retail@gmail.com',
    gstin: '08AADCK8821H1Z2',
    address: 'Station Road, Kota',
    state: 'Rajasthan',
  },
  {
    id: 4,
    name: 'Anita Gupta',
    phone: '9910077889',
    email: 'anita.gupta@outlook.com',
    gstin: '',
    address: 'Vaishali Nagar, Jaipur',
    state: 'Rajasthan',
  },
  {
    id: 5,
    name: 'Arjun Enterprises',
    phone: '9711223344',
    email: 'accounts@arjunent.in',
    gstin: '07AAACA9120K1Z9',
    address: 'Karol Bagh, New Delhi',
    state: 'Delhi',
  },
];

export const DEMO_SUPPLIERS = [
  {
    id: 1,
    name: 'Hindustan Distributors',
    contact: '9811234567',
    email: 'orders@hindustandist.in',
    gstin: '08AABCH4412D1Z1',
    address: 'Vishwakarma Industrial Area, Jaipur',
    paymentTerms: 'Net 15 Days',
  },
  {
    id: 2,
    name: 'Mahalaxmi Wholesale',
    contact: '9828765432',
    email: 'sales@mahalaxmiwholesale.in',
    gstin: '08AAEFM7721J1Z8',
    address: 'Chandpole Mandi, Jaipur',
    paymentTerms: 'Net 30 Days',
  },
  {
    id: 3,
    name: 'Metro Cash & Carry',
    contact: '9950112233',
    email: 'support@metrosupply.in',
    gstin: '07AAACN3312M1Z4',
    address: 'Okhla Phase II, New Delhi',
    paymentTerms: 'Immediate / UPI',
  },
];

const buildDemoSales = () => [
  {
    invoiceNumber: 'INV-1025',
    customer: DEMO_CUSTOMERS[1],
    date: daysAgoIso(1),
    supplyType: 'intra',
    items: [
      { product: DEMO_PRODUCTS[0], quantity: 6, discount: 0, tax: 5, lineTotal: 1669.5 },
      { product: DEMO_PRODUCTS[3], quantity: 5, discount: 0, tax: 18, lineTotal: 708 },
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
    invoiceNumber: 'INV-1024',
    customer: DEMO_CUSTOMERS[2],
    date: daysAgoIso(3),
    supplyType: 'intra',
    items: [
      { product: DEMO_PRODUCTS[4], quantity: 8, discount: 5, tax: 18, lineTotal: 3945.92 },
      { product: DEMO_PRODUCTS[2], quantity: 10, discount: 0, tax: 5, lineTotal: 1627.5 },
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
    invoiceNumber: 'INV-1023',
    customer: DEMO_CUSTOMERS[3],
    date: daysAgoIso(6),
    supplyType: 'intra',
    items: [
      { product: DEMO_PRODUCTS[6], quantity: 4, discount: 0, tax: 12, lineTotal: 2464 },
      { product: DEMO_PRODUCTS[1], quantity: 12, discount: 0, tax: 0, lineTotal: 336 },
    ],
    subtotal: 2536,
    discount: 0,
    tax: 264,
    total: 2800,
    paidAmount: 2800,
    remainingAmount: 0,
    paymentMethod: 'Card',
    status: 'Paid',
  },
  {
    invoiceNumber: 'INV-1022',
    customer: DEMO_CUSTOMERS[4],
    date: daysAgoIso(11),
    supplyType: 'inter',
    items: [
      { product: DEMO_PRODUCTS[7], quantity: 6, discount: 5, tax: 18, lineTotal: 5313.54 },
      { product: DEMO_PRODUCTS[3], quantity: 12, discount: 0, tax: 18, lineTotal: 1699.2 },
    ],
    subtotal: 6180,
    discount: 237,
    tax: 1069.74,
    total: 7013,
    paidAmount: 0,
    remainingAmount: 7013,
    paymentMethod: 'Udhaar / Credit',
    status: 'Pending',
  },
  {
    invoiceNumber: 'INV-1021',
    customer: DEMO_CUSTOMERS[0],
    date: daysAgoIso(18),
    supplyType: 'intra',
    items: [
      { product: DEMO_PRODUCTS[0], quantity: 12, discount: 0, tax: 5, lineTotal: 3339 },
      { product: DEMO_PRODUCTS[2], quantity: 14, discount: 0, tax: 5, lineTotal: 2278.5 },
    ],
    subtotal: 5350,
    discount: 0,
    tax: 267.5,
    total: 5618,
    paidAmount: 5618,
    remainingAmount: 0,
    paymentMethod: 'Cash',
    status: 'Paid',
  },
  {
    invoiceNumber: 'INV-1020',
    customer: DEMO_CUSTOMERS[1],
    date: daysAgoIso(36),
    supplyType: 'intra',
    items: [
      { product: DEMO_PRODUCTS[4], quantity: 10, discount: 0, tax: 18, lineTotal: 5192 },
      { product: DEMO_PRODUCTS[6], quantity: 6, discount: 0, tax: 12, lineTotal: 3696 },
    ],
    subtotal: 7700,
    discount: 0,
    tax: 1188,
    total: 8888,
    paidAmount: 8888,
    remainingAmount: 0,
    paymentMethod: 'UPI',
    status: 'Paid',
  },
];

const buildDemoPurchases = () => [
  {
    purchaseNumber: 'PUR-4012',
    supplierId: DEMO_SUPPLIERS[0].id,
    supplierName: DEMO_SUPPLIERS[0].name,
    date: daysAgoIso(2),
    items: [
      {
        productId: 101,
        productName: 'Aashirvaad Atta 5kg',
        quantity: 20,
        purchasePrice: 215,
        discount: 0,
        tax: 5,
        total: 4515,
      },
      {
        productId: 103,
        productName: 'Fortune Sunflower Oil 1L',
        quantity: 20,
        purchasePrice: 128,
        discount: 0,
        tax: 5,
        total: 2688,
      },
    ],
    subtotal: 6860,
    discount: 0,
    tax: 343,
    total: 7203,
    paidAmount: 0,
    remainingAmount: 7203,
    status: 'Pending',
  },
  {
    purchaseNumber: 'PUR-4011',
    supplierId: DEMO_SUPPLIERS[1].id,
    supplierName: DEMO_SUPPLIERS[1].name,
    date: daysAgoIso(9),
    items: [
      {
        productId: 104,
        productName: 'Philips 9W LED Bulb',
        quantity: 30,
        purchasePrice: 78,
        discount: 0,
        tax: 18,
        total: 2761.2,
      },
    ],
    subtotal: 2340,
    discount: 0,
    tax: 421.2,
    total: 2761,
    paidAmount: 2761,
    remainingAmount: 0,
    status: 'Paid',
  },
];

const buildDemoExpenses = () => [
  {
    id: 501,
    date: daysAgoIso(4).split('T')[0],
    description: 'Shop Monthly Electricity Bill',
    category: 'Utilities',
    paymentMethod: 'UPI',
    referenceNumber: 'ELEC-NOV-26',
    amount: 1850,
    notes: 'JVVNL commercial meter',
  },
  {
    id: 502,
    date: daysAgoIso(12).split('T')[0],
    description: 'Local Tempo Delivery Charges',
    category: 'Travel',
    paymentMethod: 'Cash',
    referenceNumber: 'TRP-088',
    amount: 650,
    notes: 'Stock inward transport',
  },
  {
    id: 503,
    date: daysAgoIso(20).split('T')[0],
    description: 'Thermal Paper Rolls & Billing Ink',
    category: 'Office Supplies',
    paymentMethod: 'Cash',
    referenceNumber: 'SUP-119',
    amount: 480,
    notes: 'POS counter supplies',
  },
];

const buildDemoMovements = () => [
  {
    id: 901,
    date: daysAgoIso(1),
    productId: 101,
    productName: 'Aashirvaad Atta 5kg',
    type: 'OUT',
    quantity: 6,
    previousStock: 70,
    newStock: 64,
    reason: 'Sale #INV-1025',
  },
  {
    id: 902,
    date: daysAgoIso(2),
    productId: 101,
    productName: 'Aashirvaad Atta 5kg',
    type: 'IN',
    quantity: 20,
    previousStock: 50,
    newStock: 70,
    reason: 'Purchase #PUR-4012',
  },
  {
    id: 903,
    date: daysAgoIso(3),
    productId: 105,
    productName: 'Havells 4-Socket Extension',
    type: 'OUT',
    quantity: 8,
    previousStock: 30,
    newStock: 22,
    reason: 'Sale #INV-1024',
  },
  {
    id: 904,
    date: daysAgoIso(5),
    productId: 106,
    productName: 'Surf Excel Easy Wash 1kg',
    type: 'ADJUSTMENT',
    quantity: -4,
    previousStock: 4,
    newStock: 0,
    reason: 'Damaged packet write-off',
  },
];

export const DEFAULT_SETTINGS = {
  ownerName: 'Ashish Gehlot',
  businessName: 'Sharma General Store',
  phone: '+91 98290 12345',
  email: 'ashish@vyapardesk.in',
  address: 'Shop 14, Johari Bazaar, Jaipur',
  state: 'Rajasthan',
  gstin: '08AABCS1429B1Z5',
  pan: 'AABCS1429B',
  defaultTaxRate: 18,
  defaultSupplyType: 'intra',
  invoicePrefix: 'INV-',
  nextInvoiceNumber: 1026,
  invoiceFooter: 'Thank you for your business! Goods once sold will be exchanged within 7 days.',
  showGstBreakdown: true,
  lowStockAlerts: true,
  currencySymbol: '₹',
};

export const getStockMovements = () => {
  try {
    const raw = localStorage.getItem(STOCK_MOVEMENTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const setStockMovements = (movements) => {
  try {
    localStorage.setItem(STOCK_MOVEMENTS_KEY, JSON.stringify(movements));
    window.dispatchEvent(new Event('vyapardesk-data-updated'));
    return true;
  } catch {
    return false;
  }
};

export const recordStockMovement = ({
  productId,
  productName,
  type,
  quantity,
  previousStock,
  newStock,
  reason,
}) => {
  const existing = getStockMovements();
  const entry = {
    id: Date.now() + Math.floor(Math.random() * 1000),
    date: new Date().toISOString(),
    productId,
    productName,
    type,
    quantity,
    previousStock,
    newStock,
    reason,
  };
  setStockMovements([entry, ...existing]);
  return entry;
};

export const getAppSettings = () => {
  const stored = getSettings();
  return { ...DEFAULT_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };
};

export const saveAppSettings = (nextSettings) => {
  return setSettings({ ...DEFAULT_SETTINGS, ...nextSettings });
};

export const ensureDemoDataInitialized = () => {
  if (typeof window === 'undefined' || !window.localStorage) return;

  const alreadyInitialized = localStorage.getItem(DEMO_INIT_KEY);
  const existingProducts = getProducts();
  const existingSales = getSales();

  if (alreadyInitialized && (existingProducts.length > 0 || existingSales.length > 0)) {
    return;
  }

  if (existingProducts.length === 0) setProducts(DEMO_PRODUCTS);
  if (getCustomers().length === 0) setCustomers(DEMO_CUSTOMERS);
  if (getSuppliers().length === 0) setSuppliers(DEMO_SUPPLIERS);
  if (existingSales.length === 0) setSales(buildDemoSales());
  if (getPurchases().length === 0) setPurchases(buildDemoPurchases());
  if (getExpenses().length === 0) setExpenses(buildDemoExpenses());
  if (getStockMovements().length === 0) setStockMovements(buildDemoMovements());

  const currentSettings = getSettings();
  if (!currentSettings || Object.keys(currentSettings).length === 0) {
    setSettings(DEFAULT_SETTINGS);
  }

  localStorage.setItem(DEMO_INIT_KEY, 'true');
};

export const resetAllDemoData = () => {
  setProducts(DEMO_PRODUCTS);
  setCustomers(DEMO_CUSTOMERS);
  setSuppliers(DEMO_SUPPLIERS);
  setSales(buildDemoSales());
  setPurchases(buildDemoPurchases());
  setExpenses(buildDemoExpenses());
  setStockMovements(buildDemoMovements());
  setSettings(DEFAULT_SETTINGS);
  localStorage.setItem(DEMO_INIT_KEY, 'true');
};
