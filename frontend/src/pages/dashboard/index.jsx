import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  BarChart3,
  Bell,
  Box,
  Calendar,
  ChevronDown,
  Clock,
  FilePlus2,
  FileText,
  Hourglass,
  Package,
  PlusCircle,
  Receipt,
  ShoppingCart,
  TrendingUp,
  Truck,
  UserPlus,
  Zap,
} from 'lucide-react';
import {
  getProducts,
  getPurchases,
  getSales,
  getExpenses,
} from '../../utils/storage';
import {
  formatCurrency,
  formatDate,
  getTopSellingProducts,
} from '../../utils/calculations';
import { useAuth } from '../../context/AuthContext';
import { syncWorkspaceFromBackend } from '../../services/vyaparApi';
import './dashboard.css';

const TIMEFRAME_OPTIONS = [
  { key: '7D', label: 'Last 7 Days', days: 7 },
  { key: '30D', label: 'Last 30 Days', days: 30 },
  { key: '90D', label: 'Last 90 Days', days: 90 },
  { key: '180D', label: 'Last 180 Days', days: 180 },
  { key: '1Y', label: 'Last 1 Year', days: 365 },
];

const CATEGORY_COLORS = ['#2563eb', '#f97316', '#16a34a', '#8b5cf6', '#06b6d4', '#f59e0b'];
const TOP_BAR_COLORS = ['#2563eb', '#f97316', '#f59e0b'];

const parseValidDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const computePercentChange = (current, previous) => {
  if (!previous) {
    return current > 0 ? 100 : 0;
  }
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
};

const formatCompactINR = (value) => {
  const num = Number(value) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 100000) {
    const lakhs = abs / 100000;
    return `${sign}₹${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)}L`;
  }
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}₹${Number.isInteger(k) ? k : k.toFixed(0)}k`;
  }
  return `${sign}₹${Math.round(abs)}`;
};

const formatDaysAgo = (dateValue) => {
  const date = parseValidDate(dateValue);
  if (!date) return '';
  const diffMs = Date.now() - date.getTime();
  const days = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  if (days === 0) return 'Today';
  if (days === 1) return '1 day ago';
  return `${days} days ago`;
};

const MiniSparkline = ({ values, stroke, fillId, fillColor }) => {
  const safeValues = Array.isArray(values) && values.length >= 2 ? values : [0, 0, 0, 0, 0, 0];
  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const range = max - min || 1;
  const width = 160;
  const height = 42;

  const points = safeValues.map((val, idx) => {
    const x = (idx / (safeValues.length - 1)) * width;
    const normalized = max === min ? 0.25 : (val - min) / range;
    const y = height - 6 - normalized * (height - 14);
    return { x, y };
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg
      className="kpi-sparkline"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fillColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={fillColor} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${fillId})`} />
      <path
        className="kpi-sparkline-path"
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};

const AreaChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="vd-chart-tooltip">
      <div className="vd-tooltip-label">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="vd-tooltip-row">
          <span className="vd-tooltip-dot" style={{ backgroundColor: entry.color }} />
          <span className="vd-tooltip-name">{entry.name}:</span>
          <strong className="vd-tooltip-val">{formatCurrency(entry.value || 0)}</strong>
        </div>
      ))}
    </div>
  );
};

const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const firstName = user?.fullName?.trim().split(/\s+/)[0] || 'Ashish';

  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [products, setProducts] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [timeframe, setTimeframe] = useState('30D');
  const [dateMenuOpen, setDateMenuOpen] = useState(false);
  const dateFilterRef = useRef(null);

  useEffect(() => {
    if (!dateMenuOpen) return undefined;
    const handleOutsideClick = (event) => {
      if (dateFilterRef.current && !dateFilterRef.current.contains(event.target)) {
        setDateMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') setDateMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [dateMenuOpen]);

  useEffect(() => {
    const loadDashboardData = () => {
      const storedSales = getSales();
      const storedPurchases = getPurchases();
      const storedProducts = getProducts();
      const storedExpenses = getExpenses();

      setSales(Array.isArray(storedSales) ? storedSales.filter(Boolean) : []);
      setPurchases(Array.isArray(storedPurchases) ? storedPurchases.filter(Boolean) : []);
      setProducts(Array.isArray(storedProducts) ? storedProducts.filter(Boolean) : []);
      setExpenses(Array.isArray(storedExpenses) ? storedExpenses.filter(Boolean) : []);
    };

    loadDashboardData();
    syncWorkspaceFromBackend().catch(() => {});
    window.addEventListener('storage', loadDashboardData);
    window.addEventListener('vyapardesk-data-updated', loadDashboardData);
    return () => {
      window.removeEventListener('storage', loadDashboardData);
      window.removeEventListener('vyapardesk-data-updated', loadDashboardData);
    };
  }, []);

  const activeOption = useMemo(
    () => TIMEFRAME_OPTIONS.find((opt) => opt.key === timeframe) || TIMEFRAME_OPTIONS[1],
    [timeframe]
  );

  // Period filtering (current period vs equivalent previous period)
  const {
    periodSales,
    periodPurchases,
    periodExpenses,
    prevSales,
    prevPurchases,
    prevExpenses,
  } = useMemo(() => {
    const now = new Date();
    const endMs = now.getTime();
    const spanMs = activeOption.days * 24 * 60 * 60 * 1000;
    const startMs = endMs - spanMs;
    const prevStartMs = startMs - spanMs;

    const splitByWindow = (items) => {
      const current = [];
      const previous = [];
      items.forEach((item) => {
        const d = parseValidDate(item.date);
        if (!d) return;
        const t = d.getTime();
        if (t >= startMs && t <= endMs) {
          current.push(item);
        } else if (t >= prevStartMs && t < startMs) {
          previous.push(item);
        }
      });
      return [current, previous];
    };

    const [curS, prevS] = splitByWindow(sales);
    const [curP, prevP] = splitByWindow(purchases);
    const [curE, prevE] = splitByWindow(expenses);

    return {
      periodSales: curS,
      periodPurchases: curP,
      periodExpenses: curE,
      prevSales: prevS,
      prevPurchases: prevP,
      prevExpenses: prevE,
    };
  }, [sales, purchases, expenses, activeOption.days]);

  // KPI metrics
  const kpiMetrics = useMemo(() => {
    const totalSales = periodSales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const totalPurchases = periodPurchases.reduce((sum, p) => sum + (Number(p.total) || 0), 0);
    const totalExpenses = periodExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const totalProfit = totalSales - totalPurchases - totalExpenses;
    const totalBills = periodSales.length;

    const prevTotalSales = prevSales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const prevTotalPurchases = prevPurchases.reduce((sum, p) => sum + (Number(p.total) || 0), 0);
    const prevTotalExpenses = prevExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const prevTotalProfit = prevTotalSales - prevTotalPurchases - prevTotalExpenses;
    const prevTotalBills = prevSales.length;

    const lowStockList = products.filter(
      (p) => (Number(p.currentStock) || 0) > 0 && (Number(p.currentStock) || 0) <= (Number(p.minimumStock) || 0)
    );
    const outOfStockList = products.filter((p) => (Number(p.currentStock) || 0) <= 0);
    const healthyCount = Math.max(0, products.length - lowStockList.length - outOfStockList.length);

    return {
      totalSales,
      totalProfit,
      totalBills,
      salesChange: computePercentChange(totalSales, prevTotalSales),
      profitChange: computePercentChange(totalProfit, prevTotalProfit),
      billsChange: computePercentChange(totalBills, prevTotalBills),
      lowStockCount: lowStockList.length,
      outOfStockCount: outOfStockList.length,
      healthyCount,
      totalProducts: products.length,
      lowStockList,
      outOfStockList,
    };
  }, [periodSales, periodPurchases, periodExpenses, prevSales, prevPurchases, prevExpenses, products]);

  // Area Chart & Sparkline Series
  const chartSeries = useMemo(() => {
    const now = new Date();
    now.setHours(23, 59, 59, 999);

    if (timeframe === '1Y') {
      // 12 monthly buckets
      const buckets = [];
      for (let i = 11; i >= 0; i -= 1) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        buckets.push({
          key,
          label: d.toLocaleDateString('en-IN', { month: 'short' }),
          Sales: 0,
          Profit: 0,
          Bills: 0,
          purchaseSum: 0,
          expenseSum: 0,
        });
      }
      const bucketMap = Object.fromEntries(buckets.map((b) => [b.key, b]));

      periodSales.forEach((s) => {
        const d = parseValidDate(s.date);
        if (!d) return;
        const b = bucketMap[`${d.getFullYear()}-${d.getMonth()}`];
        if (b) {
          b.Sales += Number(s.total) || 0;
          b.Bills += 1;
        }
      });
      periodPurchases.forEach((p) => {
        const d = parseValidDate(p.date);
        if (!d) return;
        const b = bucketMap[`${d.getFullYear()}-${d.getMonth()}`];
        if (b) b.purchaseSum += Number(p.total) || 0;
      });
      periodExpenses.forEach((e) => {
        const d = parseValidDate(e.date);
        if (!d) return;
        const b = bucketMap[`${d.getFullYear()}-${d.getMonth()}`];
        if (b) b.expenseSum += Number(e.amount) || 0;
      });

      return buckets.map((b) => ({
        name: b.label,
        Sales: Math.round(b.Sales),
        Profit: Math.round(b.Sales - b.purchaseSum - b.expenseSum),
        Bills: b.Bills,
      }));
    }

    const totalDays = activeOption.days;
    const bucketCount = totalDays === 7 ? 7 : 15;
    const stepDays = totalDays / bucketCount;
    const endMs = now.getTime();
    const startMs = endMs - totalDays * 24 * 60 * 60 * 1000;

    const buckets = Array.from({ length: bucketCount }, (_, idx) => {
      const bucketEnd = new Date(startMs + (idx + 1) * stepDays * 24 * 60 * 60 * 1000);
      return {
        label: bucketEnd.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
        Sales: 0,
        purchaseSum: 0,
        expenseSum: 0,
        Bills: 0,
      };
    });

    const getIndex = (dateVal) => {
      const d = parseValidDate(dateVal);
      if (!d) return -1;
      const t = d.getTime();
      if (t < startMs || t > endMs) return -1;
      const idx = Math.floor((t - startMs) / (stepDays * 24 * 60 * 60 * 1000));
      return Math.min(bucketCount - 1, Math.max(0, idx));
    };

    periodSales.forEach((s) => {
      const idx = getIndex(s.date);
      if (idx >= 0) {
        buckets[idx].Sales += Number(s.total) || 0;
        buckets[idx].Bills += 1;
      }
    });
    periodPurchases.forEach((p) => {
      const idx = getIndex(p.date);
      if (idx >= 0) buckets[idx].purchaseSum += Number(p.total) || 0;
    });
    periodExpenses.forEach((e) => {
      const idx = getIndex(e.date);
      if (idx >= 0) buckets[idx].expenseSum += Number(e.amount) || 0;
    });

    return buckets.map((b) => ({
      name: b.label,
      Sales: Math.round(b.Sales),
      Profit: Math.round(b.Sales - b.purchaseSum - b.expenseSum),
      Bills: b.Bills,
    }));
  }, [timeframe, activeOption.days, periodSales, periodPurchases, periodExpenses]);

  const hasChartActivity = useMemo(
    () => chartSeries.some((pt) => pt.Sales !== 0 || pt.Profit !== 0),
    [chartSeries]
  );

  // Sales by Category Donut
  const categoryStats = useMemo(() => {
    const productById = new Map();
    products.forEach((p) => {
      if (p?.productId !== undefined) productById.set(p.productId, p);
    });

    const map = {};
    periodSales.forEach((sale) => {
      if (!Array.isArray(sale.items)) return;
      sale.items.forEach((item) => {
        const prod = item.product || productById.get(item.productId);
        const category = prod?.category || 'Others';
        const lineAmount =
          Number(item.lineTotal) ||
          (Number(item.quantity) || 0) * (Number(prod?.sellingPrice) || 0);
        if (lineAmount <= 0) return;
        map[category] = (map[category] || 0) + lineAmount;
      });
    });

    const entries = Object.entries(map)
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value);

    const total = entries.reduce((sum, e) => sum + e.value, 0);
    const enriched = entries.slice(0, 5).map((entry, idx) => ({
      ...entry,
      percent: total > 0 ? Math.round((entry.value / total) * 100) : 0,
      color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
    }));

    return { items: enriched, total };
  }, [periodSales, products]);

  // Inventory Overview Donut
  const inventoryOverview = useMemo(() => {
    const { healthyCount, lowStockCount, outOfStockCount, totalProducts } = kpiMetrics;
    const healthyPct =
      totalProducts > 0 ? Math.round((healthyCount / totalProducts) * 100) : 0;

    const segments =
      totalProducts > 0
        ? [
            { name: 'Healthy', value: healthyCount, color: '#16a34a' },
            { name: 'Low Stock', value: lowStockCount, color: '#f59e0b' },
            { name: 'Out of Stock', value: outOfStockCount, color: '#ef4444' },
          ].filter((s) => s.value > 0)
        : [{ name: 'Empty', value: 1, color: '#e2e8f0' }];

    return {
      segments,
      healthyPct,
      lowStockCount,
      outOfStockCount,
      totalProducts,
    };
  }, [kpiMetrics]);

  // Business Alerts Panel
  const businessAlerts = useMemo(() => {
    const alerts = [];

    kpiMetrics.outOfStockList.forEach((p) => {
      alerts.push({
        id: `oos-${p.productId}`,
        title: `Out of Stock: ${p.productName}`,
        subtitle: `0 ${p.unit || 'pcs'} remaining`,
        badge: 'Urgent',
        tone: 'danger',
        Icon: AlertTriangle,
        route: '/inventory',
      });
    });

    kpiMetrics.lowStockList.forEach((p) => {
      alerts.push({
        id: `low-${p.productId}`,
        title: `Low Stock: ${p.productName}`,
        subtitle: `Only ${p.currentStock} ${p.unit || 'pcs'} left`,
        badge: 'Urgent',
        tone: 'danger',
        Icon: AlertTriangle,
        route: '/inventory',
      });
    });

    sales
      .filter((s) => (Number(s.remainingAmount) || 0) > 0)
      .forEach((s, idx) => {
        const ago = formatDaysAgo(s.date);
        alerts.push({
          id: `rec-${s.invoiceNumber || idx}`,
          title: `Due Payment: ${s.customer?.name || 'Customer'}`,
          subtitle: `${formatCurrency(s.remainingAmount)}${ago ? ` (${ago})` : ''}`,
          badge: 'Pending',
          tone: 'warning',
          Icon: Clock,
          route: '/payments',
        });
      });

    purchases
      .filter((p) => (Number(p.remainingAmount) || 0) > 0)
      .forEach((p, idx) => {
        alerts.push({
          id: `pay-${p.purchaseNumber || idx}`,
          title: `Purchase Payment: ${p.supplierName || 'Supplier'}`,
          subtitle: formatCurrency(p.remainingAmount),
          badge: 'Pending Action',
          tone: 'amber',
          Icon: Hourglass,
          route: '/purchases',
        });
      });

    return alerts.slice(0, 4);
  }, [kpiMetrics.outOfStockList, kpiMetrics.lowStockList, sales, purchases]);

  // Recent Transactions (merged Sales + Purchases)
  const recentTransactions = useMemo(() => {
    const mappedSales = sales.map((s, idx) => {
      const rawStatus = s.status || 'Paid';
      const normalizedStatus = rawStatus === 'Completed' ? 'Paid' : rawStatus;
      return {
        id: `sale-${s.invoiceNumber || idx}`,
        dateObj: parseValidDate(s.date),
        dateLabel: s.date ? formatDate(s.date) : '—',
        invoice: s.invoiceNumber ? `#${s.invoiceNumber}` : `INV-${idx + 1}`,
        party: s.customer?.name || 'Walk-in Customer',
        type: 'Sale',
        amount: Number(s.total) || 0,
        status: normalizedStatus,
      };
    });

    const mappedPurchases = purchases.map((p, idx) => ({
      id: `pur-${p.purchaseNumber || idx}`,
      dateObj: parseValidDate(p.date),
      dateLabel: p.date ? formatDate(p.date) : '—',
      invoice: p.purchaseNumber ? `#${p.purchaseNumber}` : `PUR-${idx + 1}`,
      party: p.supplierName || 'Supplier',
      type: 'Purchase',
      amount: Number(p.total) || 0,
      status: p.status === 'Paid' ? 'Done' : p.status || 'Pending',
    }));

    return [...mappedSales, ...mappedPurchases]
      .sort((a, b) => (b.dateObj?.getTime() || 0) - (a.dateObj?.getTime() || 0))
      .slice(0, 4);
  }, [sales, purchases]);

  // Business Summary (This Month vs Last Month)
  const monthlySummary = useMemo(() => {
    const now = new Date();
    const curMonth = now.getMonth();
    const curYear = now.getFullYear();
    const prevDate = new Date(curYear, curMonth - 1, 1);
    const prevMonth = prevDate.getMonth();
    const prevYear = prevDate.getFullYear();

    let thisMonthTotal = 0;
    let lastMonthTotal = 0;
    const weeklySpark = [0, 0, 0, 0, 0];

    sales.forEach((s) => {
      const d = parseValidDate(s.date);
      if (!d) return;
      const amt = Number(s.total) || 0;
      if (d.getFullYear() === curYear && d.getMonth() === curMonth) {
        thisMonthTotal += amt;
        const weekIdx = Math.min(4, Math.floor((d.getDate() - 1) / 7));
        weeklySpark[weekIdx] += amt;
      } else if (d.getFullYear() === prevYear && d.getMonth() === prevMonth) {
        lastMonthTotal += amt;
      }
    });

    const growth = computePercentChange(thisMonthTotal, lastMonthTotal);

    return {
      lastMonthTotal,
      thisMonthTotal,
      growth,
      sparkValues: [lastMonthTotal * 0.65, ...weeklySpark],
    };
  }, [sales]);

  // Top Selling Products
  const topSellingProducts = useMemo(() => {
    const list = getTopSellingProducts(periodSales, 3);
    const maxQty = list.length > 0 ? Math.max(...list.map((p) => p.totalQuantity || 0), 1) : 1;
    return list.map((item, idx) => ({
      ...item,
      percent: Math.round(((item.totalQuantity || 0) / maxQty) * 100),
      color: TOP_BAR_COLORS[idx % TOP_BAR_COLORS.length],
    }));
  }, [periodSales]);

  const getStatusClass = (status) => {
    if (status === 'Paid' || status === 'Done' || status === 'Completed') return 'status-paid';
    if (status === 'Partial') return 'status-partial';
    return 'status-pending';
  };

  return (
    <div className="dashboard">
      {/* Welcome & Date Filter Row */}
      <header className="dashboard-header">
        <div className="dashboard-header-copy">
          <h1>
            Welcome back, {firstName} ji!{' '}
            <span className="wave-emoji" aria-hidden="true">
              👋
            </span>
          </h1>
          <p className="dashboard-subtitle">Here&apos;s your business overview for today</p>
        </div>

        <div className="date-filter-wrap" ref={dateFilterRef}>
          <button
            type="button"
            className="date-filter-btn"
            onClick={() => setDateMenuOpen((prev) => !prev)}
            aria-expanded={dateMenuOpen}
          >
            <Calendar size={15} aria-hidden="true" />
            <span>{activeOption.label}</span>
            <ChevronDown
              size={15}
              className={`date-chevron ${dateMenuOpen ? 'is-open' : ''}`}
              aria-hidden="true"
            />
          </button>

          {dateMenuOpen && (
            <div className="date-filter-menu" role="menu">
              {TIMEFRAME_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  role="menuitem"
                  className={`date-filter-option ${opt.key === timeframe ? 'active' : ''}`}
                  onClick={() => {
                    setTimeframe(opt.key);
                    setDateMenuOpen(false);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* 4 Colorful KPI Cards */}
      <section className="kpi-grid" aria-label="Key performance indicators">
        <div className="kpi-card kpi-blue">
          <div className="kpi-top">
            <div className="kpi-icon-box">
              <ShoppingCart size={20} strokeWidth={2.2} />
            </div>
            <div className="kpi-meta">
              <span className="kpi-label">Total Sales</span>
              <div className="kpi-val-line">
                <strong className="kpi-value">{formatCurrency(kpiMetrics.totalSales)}</strong>
                <span
                  className={`kpi-trend ${
                    kpiMetrics.salesChange >= 0 ? 'trend-up' : 'trend-down'
                  }`}
                >
                  {kpiMetrics.salesChange >= 0 ? '↑' : '↓'} {Math.abs(kpiMetrics.salesChange)}%
                </span>
              </div>
            </div>
          </div>
          <MiniSparkline
            values={chartSeries.map((c) => c.Sales)}
            stroke="#3b82f6"
            fillId="sparkBlue"
            fillColor="#3b82f6"
          />
        </div>

        <div className="kpi-card kpi-green">
          <div className="kpi-top">
            <div className="kpi-icon-box">
              <TrendingUp size={20} strokeWidth={2.2} />
            </div>
            <div className="kpi-meta">
              <span className="kpi-label">Total Profit</span>
              <div className="kpi-val-line">
                <strong className="kpi-value">{formatCurrency(kpiMetrics.totalProfit)}</strong>
                <span
                  className={`kpi-trend ${
                    kpiMetrics.profitChange >= 0 ? 'trend-up' : 'trend-down'
                  }`}
                >
                  {kpiMetrics.profitChange >= 0 ? '↑' : '↓'} {Math.abs(kpiMetrics.profitChange)}%
                </span>
              </div>
            </div>
          </div>
          <MiniSparkline
            values={chartSeries.map((c) => c.Profit)}
            stroke="#10b981"
            fillId="sparkGreen"
            fillColor="#10b981"
          />
        </div>

        <div className="kpi-card kpi-orange">
          <div className="kpi-top">
            <div className="kpi-icon-box">
              <FileText size={20} strokeWidth={2.2} />
            </div>
            <div className="kpi-meta">
              <span className="kpi-label">Total Bills</span>
              <div className="kpi-val-line">
                <strong className="kpi-value">
                  {kpiMetrics.totalBills.toLocaleString('en-IN')}
                </strong>
                <span
                  className={`kpi-trend ${
                    kpiMetrics.billsChange >= 0 ? 'trend-up' : 'trend-down'
                  }`}
                >
                  {kpiMetrics.billsChange >= 0 ? '↑' : '↓'} {Math.abs(kpiMetrics.billsChange)}%
                </span>
              </div>
            </div>
          </div>
          <MiniSparkline
            values={chartSeries.map((c) => c.Bills)}
            stroke="#f97316"
            fillId="sparkOrange"
            fillColor="#f97316"
          />
        </div>

        <div className="kpi-card kpi-purple">
          <div className="kpi-top">
            <div className="kpi-icon-box">
              <Package size={20} strokeWidth={2.2} />
            </div>
            <div className="kpi-meta">
              <span className="kpi-label">Low Stock Items</span>
              <div className="kpi-val-line">
                <strong className="kpi-value">{kpiMetrics.lowStockCount}</strong>
                <span className="kpi-stock-note">
                  {kpiMetrics.outOfStockCount} Out of Stock
                </span>
                <Link to="/inventory" className="kpi-details-link">
                  View Details →
                </Link>
              </div>
            </div>
          </div>
          <MiniSparkline
            values={[
              kpiMetrics.healthyCount,
              kpiMetrics.lowStockCount + 2,
              kpiMetrics.lowStockCount + 1,
              kpiMetrics.outOfStockCount + 1,
              kpiMetrics.lowStockCount,
            ]}
            stroke="#7c3aed"
            fillId="sparkPurple"
            fillColor="#8b5cf6"
          />
        </div>
      </section>

      {/* Row 2: Sales & Profit Overview + Business Alerts */}
      <section className="dashboard-mid-grid">
        <div className="vd-card overview-chart-card">
          <div className="vd-card-header">
            <div className="vd-card-title-group">
              <span className="vd-title-icon icon-navy">
                <BarChart3 size={16} />
              </span>
              <h2>Sales &amp; Profit Overview</h2>
            </div>

            <div className="timeframe-pills" role="group" aria-label="Chart timeframe">
              {TIMEFRAME_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className={`tf-pill ${timeframe === opt.key ? 'active' : ''}`}
                  onClick={() => setTimeframe(opt.key)}
                >
                  {opt.key}
                </button>
              ))}
            </div>
          </div>

          <div className="chart-legend-inline">
            <span className="legend-dot-item">
              <i style={{ backgroundColor: '#2563eb' }} /> Sales
            </span>
            <span className="legend-dot-item">
              <i style={{ backgroundColor: '#f97316' }} /> Profit
            </span>
          </div>

          <div className="overview-chart-box">
            <ResponsiveContainer width="100%" height={235}>
              <AreaChart data={chartSeries} margin={{ top: 10, right: 14, left: -4, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="profitAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tick={{ fill: '#64748b', fontSize: 11.5 }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatCompactINR}
                  tick={{ fill: '#64748b', fontSize: 11.5 }}
                  width={54}
                />
                <Tooltip content={<AreaChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="Sales"
                  stroke="#2563eb"
                  strokeWidth={2.3}
                  fill="url(#salesAreaGrad)"
                  dot={{ r: 3.5, fill: '#2563eb', stroke: '#ffffff', strokeWidth: 1.5 }}
                  activeDot={{ r: 5 }}
                />
                <Area
                  type="monotone"
                  dataKey="Profit"
                  stroke="#f97316"
                  strokeWidth={2.3}
                  fill="url(#profitAreaGrad)"
                  dot={{ r: 3.5, fill: '#f97316', stroke: '#ffffff', strokeWidth: 1.5 }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
            {!hasChartActivity && (
              <div className="chart-no-data-hint">
                No sales recorded in {activeOption.label.toLowerCase()}. Record a sale to populate this trend.
              </div>
            )}
          </div>
        </div>

        <div className="vd-card alerts-card">
          <div className="vd-card-header">
            <div className="vd-card-title-group">
              <span className="vd-title-icon icon-red">
                <Bell size={16} />
              </span>
              <h2>Business Alerts</h2>
            </div>
            <Link to="/inventory" className="vd-view-all">
              View All <ArrowRight size={13} />
            </Link>
          </div>

          <div className="alerts-list">
            {businessAlerts.length === 0 ? (
              <div className="empty-panel-state">
                <p>No urgent stock or payment alerts.</p>
                <span>Your inventory and dues look healthy!</span>
              </div>
            ) : (
              businessAlerts.map((alert) => {
                const AlertIcon = alert.Icon;
                return (
                  <button
                    key={alert.id}
                    type="button"
                    className="alert-row"
                    onClick={() => navigate(alert.route)}
                  >
                    <span className={`alert-icon-badge tone-${alert.tone}`}>
                      <AlertIcon size={15} />
                    </span>
                    <div className="alert-copy">
                      <strong>{alert.title}</strong>
                      <span>{alert.subtitle}</span>
                    </div>
                    <span className={`alert-pill pill-${alert.tone}`}>{alert.badge}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Row 3: Sales by Category + Recent Transactions + Inventory Overview */}
      <section className="dashboard-three-col">
        {/* Sales by Category Donut */}
        <div className="vd-card category-card">
          <div className="vd-card-header">
            <div className="vd-card-title-group">
              <span className="vd-title-icon icon-blue">
                <Box size={16} />
              </span>
              <h2>Sales by Category</h2>
            </div>
          </div>

          {categoryStats.items.length === 0 ? (
            <div className="empty-panel-state">
              <p>No category sales data</p>
              <span>Complete a sale in POS to see breakdown.</span>
            </div>
          ) : (
            <div className="donut-split-layout">
              <div className="donut-chart-wrap">
                <ResponsiveContainer width="100%" height={170}>
                  <PieChart>
                    <Pie
                      data={categoryStats.items}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={74}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {categoryStats.items.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => formatCurrency(val)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center-label">
                  <strong>{formatCurrency(categoryStats.total)}</strong>
                  <span>Total Sales</span>
                </div>
              </div>

              <ul className="donut-legend-list">
                {categoryStats.items.map((item) => (
                  <li key={item.name}>
                    <span className="legend-left">
                      <i style={{ backgroundColor: item.color }} />
                      <span className="legend-name">{item.name}</span>
                    </span>
                    <strong className="legend-pct">{item.percent}%</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Recent Transactions Table */}
        <div className="vd-card transactions-card">
          <div className="vd-card-header">
            <div className="vd-card-title-group">
              <span className="vd-title-icon icon-navy">
                <Receipt size={16} />
              </span>
              <h2>Recent Transactions</h2>
            </div>
            <Link to="/sales" className="vd-view-all">
              View All <ArrowRight size={13} />
            </Link>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="empty-panel-state">
              <p>No recent transactions</p>
              <Link to="/sales" className="empty-action-link">
                Create your first sale →
              </Link>
            </div>
          ) : (
            <div className="tx-table-wrap">
              <table className="tx-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Invoice No.</th>
                    <th>Party / Name</th>
                    <th>Type</th>
                    <th className="text-right">Amount</th>
                    <th className="text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="tx-date">{tx.dateLabel}</td>
                      <td className="tx-invoice">{tx.invoice}</td>
                      <td className="tx-party">{tx.party}</td>
                      <td className="tx-type">
                        {tx.type === 'Sale' ? (
                          <span className="type-badge type-sale">
                            <ShoppingCart size={13} /> Sale
                          </span>
                        ) : (
                          <span className="type-badge type-purchase">
                            <Truck size={13} /> Purchase
                          </span>
                        )}
                      </td>
                      <td className="text-right tx-amount">{formatCurrency(tx.amount)}</td>
                      <td className="text-right">
                        <span className={`tx-status ${getStatusClass(tx.status)}`}>
                          {tx.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Inventory Overview Donut */}
        <div className="vd-card inventory-card">
          <div className="vd-card-header">
            <div className="vd-card-title-group">
              <span className="vd-title-icon icon-navy">
                <Package size={16} />
              </span>
              <h2>Inventory Overview</h2>
            </div>
            <Link to="/inventory" className="vd-view-all">
              View All <ArrowRight size={13} />
            </Link>
          </div>

          <div className="donut-split-layout">
            <div className="donut-chart-wrap">
              <ResponsiveContainer width="100%" height={170}>
                <PieChart>
                  <Pie
                    data={inventoryOverview.segments}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={74}
                    paddingAngle={inventoryOverview.totalProducts > 0 ? 3 : 0}
                    stroke="none"
                  >
                    {inventoryOverview.segments.map((seg) => (
                      <Cell key={seg.name} fill={seg.color} />
                    ))}
                  </Pie>
                  {inventoryOverview.totalProducts > 0 && <Tooltip />}
                </PieChart>
              </ResponsiveContainer>
              <div className="donut-center-label">
                <strong>{inventoryOverview.healthyPct}%</strong>
                <span>Stock Healthy</span>
              </div>
            </div>

            <ul className="donut-legend-list">
              <li>
                <span className="legend-left">
                  <i style={{ backgroundColor: '#f59e0b' }} />
                  <span className="legend-name">Low Stock</span>
                </span>
                <strong className="legend-pct">{inventoryOverview.lowStockCount}</strong>
              </li>
              <li>
                <span className="legend-left">
                  <i style={{ backgroundColor: '#ef4444' }} />
                  <span className="legend-name">Out of Stock</span>
                </span>
                <strong className="legend-pct">{inventoryOverview.outOfStockCount}</strong>
              </li>
              <li>
                <span className="legend-left">
                  <i style={{ backgroundColor: '#2563eb' }} />
                  <span className="legend-name">Total Products</span>
                </span>
                <strong className="legend-pct">{inventoryOverview.totalProducts}</strong>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Row 4: Business Summary + Quick Actions + Top Selling Products */}
      <section className="dashboard-three-col dashboard-bottom-row">
        {/* Business Summary */}
        <div className="vd-card summary-panel">
          <div className="vd-card-header">
            <div className="vd-card-title-group">
              <span className="vd-title-icon icon-navy">
                <BarChart3 size={16} />
              </span>
              <h2>Business Summary</h2>
            </div>
            <span
              className={`summary-growth-pill ${
                monthlySummary.growth >= 0 ? 'pill-positive' : 'pill-negative'
              }`}
            >
              {monthlySummary.growth >= 0 ? `+${monthlySummary.growth}%` : `${monthlySummary.growth}%`}
              {monthlySummary.growth >= 0 ? (
                <ArrowUpRight size={13} />
              ) : (
                <ArrowDownRight size={13} />
              )}
            </span>
          </div>

          <div className="business-summary-body">
            <div className="summary-stat-col">
              <span className="summary-stat-caption">Last Month</span>
              <strong className="summary-stat-value">
                {formatCurrency(monthlySummary.lastMonthTotal)}
              </strong>
              <span className="summary-stat-sub">Previous Period</span>
            </div>

            <div className="summary-divider" />

            <div className="summary-stat-col">
              <span className="summary-stat-caption">This Month</span>
              <strong className="summary-stat-value">
                {formatCurrency(monthlySummary.thisMonthTotal)}
              </strong>
              <span className="summary-stat-sub">Growth</span>
            </div>

            <div className="summary-mini-chart">
              <MiniSparkline
                values={monthlySummary.sparkValues}
                stroke="#16a34a"
                fillId="summaryGrowthGrad"
                fillColor="#22c55e"
              />
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="vd-card quick-actions-panel">
          <div className="vd-card-header">
            <div className="vd-card-title-group">
              <span className="vd-title-icon icon-orange">
                <Zap size={16} />
              </span>
              <h2>Quick Actions</h2>
            </div>
          </div>

          <div className="quick-actions-row">
            <button
              type="button"
              className="quick-action-tile tile-blue"
              onClick={() => navigate('/products')}
            >
              <span className="qa-icon">
                <PlusCircle size={22} />
              </span>
              <span>Add Product</span>
            </button>

            <button
              type="button"
              className="quick-action-tile tile-teal"
              onClick={() => navigate('/sales')}
            >
              <span className="qa-icon">
                <FilePlus2 size={22} />
              </span>
              <span>Create Bill</span>
            </button>

            <button
              type="button"
              className="quick-action-tile tile-peach"
              onClick={() => navigate('/customers')}
            >
              <span className="qa-icon">
                <UserPlus size={22} />
              </span>
              <span>Add Customer</span>
            </button>

            <button
              type="button"
              className="quick-action-tile tile-amber"
              onClick={() => navigate('/reports')}
            >
              <span className="qa-icon">
                <BarChart3 size={22} />
              </span>
              <span>View Reports</span>
            </button>
          </div>
        </div>

        {/* Top Selling Products */}
        <div className="vd-card top-products-panel">
          <div className="vd-card-header">
            <div className="vd-card-title-group">
              <span className="vd-title-icon icon-navy">
                <ShoppingCart size={16} />
              </span>
              <h2>Top Selling Products</h2>
            </div>
          </div>

          {topSellingProducts.length === 0 ? (
            <div className="empty-panel-state">
              <p>No product sales yet</p>
              <span>Best sellers will appear here after sales.</span>
            </div>
          ) : (
            <div className="top-products-list">
              {topSellingProducts.map((prod, idx) => (
                <div key={prod.id || prod.name} className="top-product-item">
                  <div className="top-product-row">
                    <span className="top-product-name">
                      {idx + 1}. {prod.name}
                    </span>
                    <span className="top-product-qty">({prod.totalQuantity} sold)</span>
                  </div>
                  <div className="top-product-bar-track">
                    <div
                      className="top-product-bar-fill"
                      style={{
                        width: `${Math.max(8, prod.percent)}%`,
                        backgroundColor: prod.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default Dashboard;
