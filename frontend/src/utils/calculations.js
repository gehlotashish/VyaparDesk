/**
 * Shared calculation utilities for VyaparDesk
 * Centralizes financial calculations to ensure consistency across pages
 */

/**
 * Format currency as INR
 * @param {number} amount - Amount to format
 * @param {object} options - Intl.NumberFormat options
 * @returns {string} Formatted currency string
 */
export const formatCurrency = (amount, options = {}) => {
  const defaults = {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  };
  return new Intl.NumberFormat('en-IN', { ...defaults, ...options }).format(amount);
};

/**
 * Calculate line total for a single item
 * @param {object} params - Calculation parameters
 * @param {number} params.quantity - Item quantity
 * @param {number} params.price - Unit price (sellingPrice or purchasePrice)
 * @param {number} params.discount - Discount percentage
 * @param {number} params.tax - Tax percentage
 * @returns {object} { itemTotal, discountAmount, taxAmount, lineTotal }
 */
export const calculateLineTotal = ({ quantity, price, discount = 0, tax = 0 }) => {
  const itemTotal = quantity * price;
  const discountAmount = itemTotal * (discount / 100);
  const taxableAmount = itemTotal - discountAmount;
  const taxAmount = taxableAmount * (tax / 100);
  const lineTotal = taxableAmount + taxAmount;

  return {
    itemTotal,
    discountAmount,
    taxAmount,
    lineTotal,
  };
};

/**
 * Calculate cart totals from array of cart items
 * @param {Array} cart - Array of cart items
 * @param {object} options - Configuration options
 * @param {string} options.priceKey - Property name for price ('sellingPrice' or 'purchasePrice')
 * @param {string} options.taxKey - Property name for tax rate ('taxRate' or 'tax')
 * @returns {object} { subtotal, totalDiscount, totalTax, total }
 */
export const calculateCartTotals = (cart, options = {}) => {
  const { priceKey = 'sellingPrice', taxKey = 'taxRate' } = options;

  const totals = cart.reduce(
    (acc, item) => {
      // Handle both product object (sales) and flat item (purchases)
      const product = item.product || item;
      const price = product?.[priceKey] || 0;
      const tax = product?.[taxKey] || item?.tax || 0;
      const discount = item?.discount || 0;
      const quantity = item?.quantity || 0;

      const { itemTotal, discountAmount, taxAmount } = calculateLineTotal({
        quantity,
        price,
        discount,
        tax,
      });

      return {
        subtotal: acc.subtotal + itemTotal,
        totalDiscount: acc.totalDiscount + discountAmount,
        totalTax: acc.totalTax + taxAmount,
        total: acc.total + itemTotal - discountAmount + taxAmount,
      };
    },
    { subtotal: 0, totalDiscount: 0, totalTax: 0, total: 0 }
  );

  return totals;
};

/**
 * Calculate sale totals from cart (uses sellingPrice/taxRate)
 * @param {Array} cart - Cart items with product objects
 * @returns {object} { subtotal, totalDiscount, totalTax, total }
 */
export const calculateSaleTotals = (cart) => {
  return calculateCartTotals(cart, { priceKey: 'sellingPrice', taxKey: 'taxRate' });
};

/**
 * Calculate purchase totals from cart (uses purchasePrice/tax)
 * @param {Array} cart - Cart items with flat structure
 * @returns {object} { subtotal, totalDiscount, totalTax, total }
 */
export const calculatePurchaseTotals = (cart) => {
  return calculateCartTotals(cart, { priceKey: 'purchasePrice', taxKey: 'tax' });
};

/**
 * Create sale items array with calculated line totals
 * @param {Array} cart - Cart items
 * @returns {Array} Sale items with computed fields
 */
export const createSaleItems = (cart) => {
  return cart.map((item) => {
    const product = item.product || item;
    const sellingPrice = product?.sellingPrice || 0;
    const taxRate = product?.taxRate || 0;
    const quantity = item.quantity || 0;
    const discount = item.discount || 0;

    const { lineTotal } = calculateLineTotal({
      quantity,
      price: sellingPrice,
      discount,
      tax: taxRate,
    });

    return {
      product: product,
      quantity,
      discount,
      tax: taxRate,
      lineTotal,
    };
  });
};

/**
 * Create purchase items array with calculated line totals
 * @param {Array} cart - Cart items
 * @returns {Array} Purchase items with computed fields
 */
export const createPurchaseItems = (cart) => {
  return cart.map((item) => {
    const purchasePrice = item.purchasePrice || 0;
    const quantity = item.quantity || 0;
    const discount = item.discount || 0;
    const tax = item.tax || 0;

    const { lineTotal } = calculateLineTotal({
      quantity,
      price: purchasePrice,
      discount,
      tax,
    });

    return {
      productId: item.productId,
      productName: item.productName,
      quantity,
      purchasePrice,
      discount,
      tax,
      total: lineTotal,
    };
  });
};

/**
 * Update product stock after sale/purchase
 * @param {Array} currentProducts - Current products from storage
 * @param {Array} cart - Cart items
 * @param {string} operation - 'sale' (decrement) or 'purchase' (increment)
 * @returns {Array} Updated products array
 */
export const updateProductStock = (currentProducts, cart, operation = 'sale') => {
  if (!Array.isArray(currentProducts)) return [];

  return currentProducts.map((product) => {
    if (!product || product === null) return product;

    // Find matching cart item
    const cartItem = cart.find(
      (item) => (item.product?.productId || item.productId) === product.productId
    );

    if (!cartItem) return product;

    const quantity = cartItem.quantity || 0;
    const currentStock = product.currentStock || 0;

    let newStock;
    if (operation === 'sale') {
      newStock = Math.max(0, currentStock - quantity);
    } else if (operation === 'purchase') {
      newStock = currentStock + quantity;
    } else {
      return product;
    }

    return {
      ...product,
      currentStock: newStock,
    };
  });
};

/**
 * Calculate date range filter
 * @param {Array} items - Array of items with date property
 * @param {string} dateRange - 'week', 'month', 'quarter', 'year', 'all'
 * @returns {Array} Filtered items
 */
export const filterByDateRange = (items, dateRange) => {
  if (!items?.length || dateRange === 'all') return items;

  const now = new Date();
  let startDate = null;

  switch (dateRange) {
    case 'week':
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case 'month':
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    case 'quarter':
      startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      break;
    case 'year':
      startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      break;
    default:
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }

  return items.filter((item) => {
    const itemDate = new Date(item.date);
    return itemDate >= startDate;
  });
};

/**
 * Get today's date string for comparison (YYYY-MM-DD)
 * @returns {string} Today's date string
 */
export const getTodayDateString = () => {
  return new Date().toISOString().split('T')[0];
};

/**
 * Calculate profit margin percentage
 * @param {number} sellingPrice - Selling price
 * @param {number} purchasePrice - Purchase price
 * @returns {number} Profit margin percentage
 */
export const calculateProfitMargin = (sellingPrice, purchasePrice) => {
  if (!purchasePrice || purchasePrice <= 0) return 0;
  return ((sellingPrice - purchasePrice) / purchasePrice) * 100;
};

/**
 * Format date for display
 * @param {string|Date} dateString - Date to format
 * @param {object} options - toLocaleDateString options
 * @returns {string} Formatted date
 */
export const formatDate = (dateString, options = {}) => {
  const defaults = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  };
  return new Date(dateString).toLocaleDateString(undefined, { ...defaults, ...options });
};

/**
 * Calculate inventory value
 * @param {Array} products - Products array
 * @returns {number} Total inventory value
 */
export const calculateInventoryValue = (products) => {
  if (!Array.isArray(products)) return 0;

  return products
    .filter((p) => p && p !== null && p !== undefined)
    .reduce((sum, product) => {
      return sum + (product.currentStock || 0) * (product.sellingPrice || 0);
    }, 0);
};

/**
 * Calculate outstanding receivables
 * @param {Array} sales - Sales array
 * @returns {number} Total outstanding
 */
export const calculateOutstandingReceivables = (sales) => {
  if (!Array.isArray(sales)) return 0;

  return sales
    .filter((sale) => sale.customer && (sale.remainingAmount || 0) > 0)
    .reduce((sum, sale) => sum + (sale.remainingAmount || 0), 0);
};

/**
 * Calculate outstanding payables
 * @param {Array} purchases - Purchases array
 * @returns {number} Total outstanding
 */
export const calculateOutstandingPayables = (purchases) => {
  if (!Array.isArray(purchases)) return 0;

  return purchases
    .filter((purchase) => (purchase.remainingAmount || 0) > 0)
    .reduce((sum, purchase) => sum + (purchase.remainingAmount || 0), 0);
};

/**
 * Get low stock items
 * @param {Array} products - Products array
 * @returns {Array} Low stock items
 */
export const getLowStockItems = (products) => {
  if (!Array.isArray(products)) return [];

  return products
    .filter(
      (product) =>
        product &&
        product !== null &&
        product !== undefined &&
        (product.currentStock || 0) <= (product.minimumStock || 0) &&
        (product.currentStock || 0) > 0
    )
    .map((product) => ({
      product: product.productName,
      currentStock: product.currentStock,
      minStock: product.minimumStock,
    }));
};

/**
 * Get top selling products by sales value
 * @param {Array} sales - Sales array
 * @param {number} limit - Number of top products to return
 * @returns {Array} Top selling products
 */
export const getTopSellingProducts = (sales, limit = 5) => {
  if (!Array.isArray(sales)) return [];

  const productSalesMap = {};

  sales.forEach((sale) => {
    if (!sale.items || !Array.isArray(sale.items)) return;

    sale.items.forEach((item) => {
      const product = item.product || item;
      if (!product) return;

      const productId = product.productId;
      const productName = product.productName;
      const quantity = item.quantity || 0;
      const unitPrice = product.sellingPrice || 0;
      const lineTotal = item.lineTotal || quantity * unitPrice;

      if (!productSalesMap[productId]) {
        productSalesMap[productId] = {
          id: productId,
          name: productName,
          totalQuantity: 0,
          totalValue: 0,
        };
      }

      productSalesMap[productId].totalQuantity += quantity;
      productSalesMap[productId].totalValue += lineTotal;
    });
  });

  return Object.values(productSalesMap)
    .sort((a, b) => b.totalValue - a.totalValue)
    .slice(0, limit);
};