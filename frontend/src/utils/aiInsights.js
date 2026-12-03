/**
 * VyaparDesk AI Smart Insights & Forecasting Engine
 * Pure client-side statistical & heuristic engine operating on live workspace data.
 * Zero external API keys required — 100% free and instant.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const toDateKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatShortDay = (date) =>
  date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const parseDate = (val) => {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
};

/**
 * Simple Ordinary Least Squares (OLS) linear regression on y[0..n-1]
 */
const linearRegression = (values) => {
  const n = values.length;
  if (n === 0) return { slope: 0, intercept: 0 };
  if (n === 1) return { slope: 0, intercept: values[0] };

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }

  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return { slope: 0, intercept: sumY / n };

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
};

/**
 * Build 14-day actual sales + 7-day AI forecast series
 */
export const computeSalesForecast = (sales = [], products = [], expenses = []) => {
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const historyDays = 14;
  const forecastDays = 7;

  // Map product purchasePrice for gross margin estimation
  const costByProductId = new Map();
  const costByName = new Map();
  products.forEach((p) => {
    if (!p) return;
    if (p.id) costByProductId.set(String(p.id), Number(p.purchasePrice) || 0);
    if (p.productName) costByName.set(p.productName.toLowerCase(), Number(p.purchasePrice) || 0);
  });

  const dailyMap = new Map();
  for (let i = historyDays - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * DAY_MS);
    dailyMap.set(toDateKey(d), { date: d, revenue: 0, cost: 0, count: 0 });
  }

  sales.forEach((sale) => {
    if (!sale) return;
    const d = parseDate(sale.date || sale.createdAt);
    if (!d) return;
    d.setHours(0, 0, 0, 0);
    const key = toDateKey(d);
    const bucket = dailyMap.get(key);
    if (!bucket) return;

    const total = Number(sale.total) || 0;
    bucket.revenue += total;
    bucket.count += 1;

    let saleCost = 0;
    (sale.items || []).forEach((item) => {
      const pid = item.product?.id || item.productId || item.product?._id;
      const pname = (item.product?.productName || item.productName || '').toLowerCase();
      const qty = Number(item.quantity) || 0;
      const unitCost =
        (pid && costByProductId.get(String(pid))) ||
        (pname && costByName.get(pname)) ||
        (Number(item.unitPrice) || 0) * 0.78;
      saleCost += unitCost * qty;
    });
    bucket.cost += saleCost;
  });

  const historyArr = Array.from(dailyMap.values());
  const revenues = historyArr.map((d) => d.revenue);
  const nonZeroDays = revenues.filter((r) => r > 0).length;

  const avgDailyRevenue =
    nonZeroDays > 0 ? revenues.reduce((a, b) => a + b, 0) / historyDays : 0;

  const totalHistRev = historyArr.reduce((a, b) => a + b.revenue, 0);
  const totalHistCost = historyArr.reduce((a, b) => a + b.cost, 0);
  const grossMarginRatio =
    totalHistRev > 0 ? Math.max(0.05, Math.min(0.65, (totalHistRev - totalHistCost) / totalHistRev)) : 0.2;

  const { slope, intercept } = linearRegression(revenues);

  // Dampen extreme slopes on sparse datasets so projections stay realistic
  const dampenedSlope = nonZeroDays >= 4 ? slope : slope * 0.35;

  const chartData = historyArr.map((d, idx) => ({
    label: formatShortDay(d.date),
    actual: Math.round(d.revenue),
    forecast: idx === historyArr.length - 1 ? Math.round(d.revenue) : null,
    isForecast: false,
  }));

  let projected7DayRevenue = 0;
  for (let i = 1; i <= forecastDays; i++) {
    const futureDate = new Date(now.getTime() + i * DAY_MS);
    const x = historyDays - 1 + i;
    const rawPred = intercept + dampenedSlope * x;
    // Blend regression with moving average for stability
    const blended = Math.max(0, rawPred * 0.6 + avgDailyRevenue * 0.4);
    const rounded = Math.round(blended);
    projected7DayRevenue += rounded;

    chartData.push({
      label: formatShortDay(futureDate),
      actual: null,
      forecast: rounded,
      isForecast: true,
    });
  }

  const recent7 = revenues.slice(-7).reduce((a, b) => a + b, 0);
  const prev7 = revenues.slice(0, 7).reduce((a, b) => a + b, 0);
  const trendPercent =
    prev7 > 0
      ? Math.round(((projected7DayRevenue - prev7) / prev7) * 100)
      : recent7 > 0
      ? Math.round(((projected7DayRevenue - recent7) / recent7) * 100)
      : 0;

  const recentExpenses = expenses
    .filter((e) => {
      const d = parseDate(e?.date || e?.createdAt);
      return d && now.getTime() - d.getTime() <= 30 * DAY_MS;
    })
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const weeklyExpenseEstimate = Math.round(recentExpenses / 4.28);
  const projected7DayProfit = Math.round(
    projected7DayRevenue * grossMarginRatio - weeklyExpenseEstimate
  );

  const confidence =
    nonZeroDays >= 8 ? 'High' : nonZeroDays >= 3 ? 'Medium' : 'Early Data';

  return {
    chartData,
    projected7DayRevenue,
    projected7DayProfit,
    recent7DayRevenue: Math.round(recent7),
    avgDailyRevenue: Math.round(avgDailyRevenue),
    grossMarginPercent: Math.round(grossMarginRatio * 100),
    trendPercent,
    confidence,
  };
};

/**
 * Predict stockout dates and generate smart reorder recommendations
 */
export const computeStockPredictions = (products = [], sales = [], suppliers = []) => {
  const now = Date.now();
  const windowDays = 30;
  const soldQtyByKey = new Map();

  sales.forEach((sale) => {
    if (!sale) return;
    const d = parseDate(sale.date || sale.createdAt);
    if (!d || now - d.getTime() > windowDays * DAY_MS) return;

    (sale.items || []).forEach((item) => {
      const pid = item.product?.id || item.productId || item.product?._id;
      const pname = (item.product?.productName || item.productName || '').toLowerCase();
      const qty = Number(item.quantity) || 0;
      if (pid) soldQtyByKey.set(String(pid), (soldQtyByKey.get(String(pid)) || 0) + qty);
      if (pname) soldQtyByKey.set(`name:${pname}`, (soldQtyByKey.get(`name:${pname}`) || 0) + qty);
    });
  });

  const defaultSupplier = suppliers[0] || null;

  const predictions = products
    .filter(Boolean)
    .map((p) => {
      const stock = Number(p.currentStock) || 0;
      const minStock = Number(p.minimumStock) || 5;
      const sold30 =
        soldQtyByKey.get(String(p.id || p._id)) ||
        soldQtyByKey.get(`name:${(p.productName || '').toLowerCase()}`) ||
        0;

      const dailyVelocity = sold30 / windowDays;
      const daysLeft =
        stock <= 0
          ? 0
          : dailyVelocity > 0
          ? Math.round(stock / dailyVelocity)
          : stock <= minStock
          ? 5
          : 999;

      let urgency = 'healthy';
      if (stock <= 0 || daysLeft <= 3 || stock <= Math.floor(minStock * 0.5)) {
        urgency = 'critical';
      } else if (daysLeft <= 7 || stock <= minStock) {
        urgency = 'warning';
      }

      const target14DayQty = Math.max(minStock * 2, Math.ceil(dailyVelocity * 14));
      const suggestedReorderQty = Math.max(5, target14DayQty - stock);
      const estimatedCost = Math.round(suggestedReorderQty * (Number(p.purchasePrice) || 0));

      return {
        id: p.id || p._id,
        productName: p.productName,
        category: p.category || 'General',
        currentStock: stock,
        minimumStock: minStock,
        unit: p.unit || 'pcs',
        sold30,
        dailyVelocity: Number(dailyVelocity.toFixed(2)),
        daysLeft,
        urgency,
        suggestedReorderQty,
        estimatedCost,
        supplier: defaultSupplier,
      };
    });

  const atRisk = predictions
    .filter((p) => p.urgency === 'critical' || p.urgency === 'warning')
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const deadStock = predictions
    .filter((p) => p.currentStock > 0 && p.sold30 === 0)
    .map((p) => {
      const prod = products.find((x) => (x.id || x._id) === p.id);
      const lockedCapital = Math.round(
        p.currentStock * (Number(prod?.purchasePrice) || 0)
      );
      return {
        ...p,
        lockedCapital,
        suggestion:
          lockedCapital > 2000
            ? 'Run a 10–15% combo offer with top-selling items'
            : 'Feature on counter display or bundle offer',
      };
    })
    .sort((a, b) => b.lockedCapital - a.lockedCapital);

  return { atRisk, deadStock, allPredictions: predictions };
};

/**
 * Score Udhaar (receivables) risk by customer
 */
export const computeUdhaarRisk = (sales = []) => {
  const now = Date.now();
  const byCustomer = new Map();

  sales.forEach((s) => {
    if (!s) return;
    const due = Number(s.remainingAmount) || 0;
    if (due <= 0) return;

    const name = s.customer?.name || 'Walk-in Customer';
    const phone = s.customer?.mobile || s.customer?.phone || '';
    const key = `${name}|${phone}`;
    const d = parseDate(s.date || s.createdAt);
    const ageDays = d ? Math.max(0, Math.floor((now - d.getTime()) / DAY_MS)) : 0;

    const existing = byCustomer.get(key) || {
      customerName: name,
      phone,
      totalDue: 0,
      billCount: 0,
      maxOverdueDays: 0,
      latestInvoice: s.invoiceNumber,
    };

    existing.totalDue += due;
    existing.billCount += 1;
    if (ageDays > existing.maxOverdueDays) {
      existing.maxOverdueDays = ageDays;
      existing.latestInvoice = s.invoiceNumber;
    }

    byCustomer.set(key, existing);
  });

  return Array.from(byCustomer.values())
    .map((c) => {
      let risk = 'low';
      if (c.totalDue >= 5000 || c.maxOverdueDays >= 15 || c.billCount >= 3) {
        risk = 'high';
      } else if (c.totalDue >= 1500 || c.maxOverdueDays >= 7) {
        risk = 'medium';
      }
      return { ...c, risk };
    })
    .sort((a, b) => b.totalDue - a.totalDue);
};

/**
 * Build prioritized AI Action Recommendations
 */
export const buildAiRecommendations = ({ forecast, stock, udhaarRisk }) => {
  const actions = [];

  const criticalCount = stock.atRisk.filter((p) => p.urgency === 'critical').length;
  if (criticalCount > 0) {
    actions.push({
      id: 'restock',
      priority: 'high',
      title: `Restock ${criticalCount} critical item${criticalCount > 1 ? 's' : ''} immediately`,
      detail: `${stock.atRisk[0].productName} has ${
        stock.atRisk[0].currentStock <= 0
          ? '0 stock left'
          : `only ~${stock.atRisk[0].daysLeft} days of stock left`
      }.`,
      ctaLabel: 'Reorder Below',
      targetSection: 'stock-alerts',
    });
  }

  if (udhaarRisk.length > 0) {
    const top = udhaarRisk[0];
    actions.push({
      id: 'udhaar',
      priority: top.risk === 'high' ? 'high' : 'medium',
      title: `Collect ₹${Math.round(top.totalDue).toLocaleString('en-IN')} from ${top.customerName}`,
      detail: `${top.billCount} pending bill${top.billCount > 1 ? 's' : ''} (${
        top.maxOverdueDays > 0 ? `${top.maxOverdueDays} days old` : 'recent'
      }). Send a WhatsApp nudge now.`,
      ctaLabel: 'View Udhaar Risk',
      targetSection: 'udhaar-risk',
    });
  }

  if (stock.deadStock.length > 0) {
    const locked = stock.deadStock.reduce((s, x) => s + x.lockedCapital, 0);
    actions.push({
      id: 'dead-stock',
      priority: 'medium',
      title: `Free up ₹${locked.toLocaleString('en-IN')} locked in slow-moving stock`,
      detail: `${stock.deadStock.length} product${
        stock.deadStock.length > 1 ? 's have' : ' has'
      } 0 sales in the last 30 days.`,
      ctaLabel: 'See Dead Stock',
      targetSection: 'dead-stock',
    });
  }

  if (forecast.trendPercent >= 0) {
    actions.push({
      id: 'growth',
      priority: 'positive',
      title: `Sales projected at ₹${forecast.projected7DayRevenue.toLocaleString('en-IN')} next 7 days`,
      detail: `Average gross margin is ~${forecast.grossMarginPercent}%. Keep top sellers stocked for the weekend rush.`,
      ctaLabel: 'Simulate Profit',
      targetSection: 'profit-simulator',
    });
  }

  return actions;
};
