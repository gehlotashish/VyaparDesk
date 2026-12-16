import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Download,
  MessageCircle,
  Moon,
  Receipt,
  ShoppingCart,
  TrendingUp,
  Truck,
} from 'lucide-react';
import Modal from '../../components/common/Modal';
import StatCard from '../../components/common/StatCard';
import { getExpenses, getPurchases, getSales, getSettings } from '../../utils/storage';
import { filterByDateRange, formatCurrency, formatDate } from '../../utils/calculations';
import { downloadCsv } from '../../utils/csvExport';

const CHART_COLORS = ['#102447', '#ff8500', '#2563eb', '#16a34a', '#8b5cf6', '#f59e0b'];

const Reports = () => {
  const [sales, setSalesState] = useState([]);
  const [purchases, setPurchasesState] = useState([]);
  const [expenses, setExpensesState] = useState([]);
  const [dateRange, setDateRange] = useState('month');
  const [activeTab, setActiveTab] = useState('sales'); // sales, profit, purchases, expenses
  const [dayCloseOpen, setDayCloseOpen] = useState(false);

  const todaySummary = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const isToday = (d) => {
      if (!d) return false;
      try {
        return new Date(d).toISOString().slice(0, 10) === todayKey;
      } catch {
        return false;
      }
    };

    const todaySales = sales.filter((s) => isToday(s.date || s.createdAt));
    const todayExpenses = expenses.filter((e) => isToday(e.date || e.createdAt));

    let totalSales = 0;
    let cashCollected = 0;
    let upiCollected = 0;
    let cardCollected = 0;
    let udhaarDue = 0;

    todaySales.forEach((s) => {
      totalSales += Number(s.total) || 0;
      const paid = Number(s.paidAmount) || 0;
      udhaarDue += Number(s.remainingAmount) || 0;
      if (s.paymentMethod === 'Cash') cashCollected += paid;
      else if (s.paymentMethod === 'UPI') upiCollected += paid;
      else if (s.paymentMethod === 'Card') cardCollected += paid;
      else cashCollected += paid;
    });

    const expenseTotal = todayExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const netCashInDrawer = Math.round(cashCollected - expenseTotal);

    return {
      billCount: todaySales.length,
      totalSales: Math.round(totalSales),
      cashCollected: Math.round(cashCollected),
      upiCollected: Math.round(upiCollected),
      cardCollected: Math.round(cardCollected),
      udhaarDue: Math.round(udhaarDue),
      expenseTotal: Math.round(expenseTotal),
      netCashInDrawer,
    };
  }, [sales, expenses]);

  const handleShareDayCloseWhatsApp = () => {
    const storeName = getSettings()?.businessName || 'VyaparDesk Store';
    const text = [
      `*${storeName} — Aaj ka Hisaab (${formatDate(new Date())})*`,
      `--------------------------------`,
      `Bills Today: ${todaySummary.billCount}`,
      `*Total Sales:* ${formatCurrency(todaySummary.totalSales)}`,
      `• Cash: ${formatCurrency(todaySummary.cashCollected)}`,
      `• UPI: ${formatCurrency(todaySummary.upiCollected)}`,
      `• Card: ${formatCurrency(todaySummary.cardCollected)}`,
      `• New Udhaar Given: ${formatCurrency(todaySummary.udhaarDue)}`,
      `Expenses: -${formatCurrency(todaySummary.expenseTotal)}`,
      `--------------------------------`,
      `*Net Cash in Drawer:* ${formatCurrency(todaySummary.netCashInDrawer)}`,
    ].join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  useEffect(() => {
    const load = () => {
      setSalesState(getSales().filter(Boolean));
      setPurchasesState(getPurchases().filter(Boolean));
      setExpensesState(getExpenses().filter(Boolean));
    };
    load();
    window.addEventListener('vyapardesk-data-updated', load);
    return () => window.removeEventListener('vyapardesk-data-updated', load);
  }, []);

  const { rangedSales, rangedPurchases, rangedExpenses, totals } = useMemo(() => {
    const rs = filterByDateRange(sales, dateRange);
    const rp = filterByDateRange(purchases, dateRange);
    const re = filterByDateRange(expenses, dateRange);

    const salesTotal = rs.reduce((s, x) => s + (Number(x.total) || 0), 0);
    const purchaseTotal = rp.reduce((s, x) => s + (Number(x.total) || 0), 0);
    const expenseTotal = re.reduce((s, x) => s + (Number(x.amount) || 0), 0);
    const netProfit = salesTotal - purchaseTotal - expenseTotal;

    return {
      rangedSales: rs,
      rangedPurchases: rp,
      rangedExpenses: re,
      totals: { salesTotal, purchaseTotal, expenseTotal, netProfit },
    };
  }, [sales, purchases, expenses, dateRange]);

  const trendChartData = useMemo(() => {
    const map = {};
    const addToBucket = (dateStr, key, amount) => {
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (Number.isNaN(d.getTime())) return;
      const label = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      const sortKey = d.toISOString().split('T')[0];
      if (!map[sortKey]) {
        map[sortKey] = { sortKey, date: label, Sales: 0, Purchases: 0, Expenses: 0, Profit: 0 };
      }
      map[sortKey][key] += amount;
    };

    rangedSales.forEach((s) => addToBucket(s.date, 'Sales', Number(s.total) || 0));
    rangedPurchases.forEach((p) => addToBucket(p.date, 'Purchases', Number(p.total) || 0));
    rangedExpenses.forEach((e) => addToBucket(e.date, 'Expenses', Number(e.amount) || 0));

    return Object.values(map)
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map((row) => ({
        ...row,
        Sales: Math.round(row.Sales),
        Purchases: Math.round(row.Purchases),
        Expenses: Math.round(row.Expenses),
        Profit: Math.round(row.Sales - row.Purchases - row.Expenses),
      }));
  }, [rangedSales, rangedPurchases, rangedExpenses]);

  const expenseCategoryData = useMemo(() => {
    const map = {};
    rangedExpenses.forEach((e) => {
      const cat = e.category || 'Other';
      map[cat] = (map[cat] || 0) + (Number(e.amount) || 0);
    });
    return Object.entries(map).map(([name, value]) => ({ name, value: Math.round(value) }));
  }, [rangedExpenses]);

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Business Reports &amp; Analytics</h1>
          <p>Analyze sales velocity, net profit, procurement spend, and operating expenses</p>
        </div>
        <div className="vd-page-actions">
          <select
            className="vd-select"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            aria-label="Report date range"
          >
            <option value="week">Last 7 Days</option>
            <option value="month">Last 30 Days</option>
            <option value="quarter">Last 90 Days</option>
            <option value="year">Last 1 Year</option>
            <option value="all">All Time</option>
          </select>
          <button
            type="button"
            className="vd-btn vd-btn-outline"
            onClick={() => setDayCloseOpen(true)}
          >
            <Moon size={15} /> Day Close (Aaj ka Hisaab)
          </button>
          <button
            type="button"
            className="vd-btn vd-btn-primary"
            onClick={() => {
              downloadCsv(
                `VyaparDesk-Sales-Report-${dateRange}.csv`,
                ['Date', 'Invoice No', 'Customer', 'Payment', 'Total', 'Paid', 'Due', 'Status'],
                rangedSales.map((s) => [
                  formatDate(s.date),
                  s.invoiceNumber,
                  s.customer?.name || 'Customer',
                  s.paymentMethod,
                  Math.round(s.total || 0),
                  Math.round(s.paidAmount || 0),
                  Math.round(s.remainingAmount || 0),
                  s.status,
                ])
              );
            }}
          >
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      <div className="vd-stats-grid">
        <StatCard
          icon={ShoppingCart}
          label="Total Sales"
          value={formatCurrency(totals.salesTotal)}
          subtext={`${rangedSales.length} invoices`}
          tone="blue"
        />
        <StatCard
          icon={TrendingUp}
          label="Net Profit"
          value={formatCurrency(totals.netProfit)}
          subtext="Sales - Purchases - Expenses"
          tone="green"
        />
        <StatCard
          icon={Truck}
          label="Total Purchases"
          value={formatCurrency(totals.purchaseTotal)}
          subtext={`${rangedPurchases.length} bills`}
          tone="navy"
        />
        <StatCard
          icon={Receipt}
          label="Operating Expenses"
          value={formatCurrency(totals.expenseTotal)}
          subtext={`${rangedExpenses.length} entries`}
          tone="orange"
        />
      </div>

      <div className="vd-surface-card">
        <div className="vd-toolbar">
          <div className="vd-tabs">
            <button
              type="button"
              className={`vd-tab ${activeTab === 'sales' ? 'active-orange' : ''}`}
              onClick={() => setActiveTab('sales')}
            >
              Sales Analytics
            </button>
            <button
              type="button"
              className={`vd-tab ${activeTab === 'profit' ? 'active' : ''}`}
              onClick={() => setActiveTab('profit')}
            >
              Profit Analytics
            </button>
            <button
              type="button"
              className={`vd-tab ${activeTab === 'purchases' ? 'active' : ''}`}
              onClick={() => setActiveTab('purchases')}
            >
              Purchase Reports
            </button>
            <button
              type="button"
              className={`vd-tab ${activeTab === 'expenses' ? 'active' : ''}`}
              onClick={() => setActiveTab('expenses')}
            >
              Expense Reports
            </button>
          </div>
        </div>

        <div className="vd-grid-main-aside">
          <div>
            <div className="vd-card-head">
              <h2>
                <BarChart3 size={17} />
                {activeTab === 'sales' && 'Sales Revenue Trend'}
                {activeTab === 'profit' && 'Sales vs Net Profit Comparison'}
                {activeTab === 'purchases' && 'Procurement Trend'}
                {activeTab === 'expenses' && 'Expense Outflow by Date'}
              </h2>
            </div>

            {trendChartData.length === 0 ? (
              <div className="vd-empty">
                <p>No records found for the selected date range.</p>
              </div>
            ) : (
              <div style={{ width: '100%', height: 290 }}>
                <ResponsiveContainer width="100%" height="100%">
                  {activeTab === 'sales' || activeTab === 'profit' ? (
                    <AreaChart data={trendChartData}>
                      <defs>
                        <linearGradient id="repSales" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#102447" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#102447" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="repProfit" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#ff8500" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#ff8500" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
                      <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 12 }} />
                      <YAxis tick={{ fill: '#64748b', fontSize: 12 }} />
                      <Tooltip formatter={(v) => formatCurrency(v)} />
                      <Legend />
                      <Area
                        type="monotone"
                        dataKey="Sales"
                        stroke="#102447"
                        strokeWidth={2.3}
                        fill="url(#repSales)"
                      />
                      {activeTab === 'profit' && (
                        <Area
                          type="monotone"
                          dataKey="Profit"
                          stroke="#ff8500"
                          strokeWidth={2.3}
                          fill="url(#repProfit)"
                        />
                      )}
                    </AreaChart>
                  ) : (
                    <BarChart data={trendChartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
                      <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 12 }} />
                      <YAxis tick={{ fill: '#64748b', fontSize: 12 }} />
                      <Tooltip formatter={(v) => formatCurrency(v)} />
                      <Legend />
                      <Bar
                        dataKey={activeTab === 'purchases' ? 'Purchases' : 'Expenses'}
                        fill={activeTab === 'purchases' ? '#102447' : '#ff8500'}
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div
            style={{
              border: '1px solid #e5eaf2',
              borderRadius: 12,
              padding: 16,
              background: '#f8fafc',
            }}
          >
            <div className="vd-card-head">
              <h2>Expense Breakdown</h2>
            </div>
            {expenseCategoryData.length === 0 ? (
              <div className="vd-empty">
                <p>No expenses recorded in this period.</p>
              </div>
            ) : (
              <div style={{ width: '100%', height: 245 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseCategoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="45%"
                      innerRadius={45}
                      outerRadius={72}
                      paddingAngle={3}
                    >
                      {expenseCategoryData.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => formatCurrency(v)} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Detailed Breakdown Table */}
      <div className="vd-surface-card">
        <div className="vd-card-head">
          <h2>
            {activeTab === 'purchases'
              ? 'Purchase Bills Breakdown'
              : activeTab === 'expenses'
              ? 'Expense Entries Breakdown'
              : 'Sales Invoices Breakdown'}
          </h2>
        </div>

        <div className="vd-table-wrap">
          {activeTab === 'purchases' ? (
            <table className="vd-table">
              <thead>
                <tr>
                  <th>Bill No.</th>
                  <th>Date</th>
                  <th>Supplier</th>
                  <th className="num">Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rangedPurchases.map((p) => (
                  <tr key={p.purchaseNumber}>
                    <td className="vd-cell-title">#{p.purchaseNumber}</td>
                    <td>{formatDate(p.date)}</td>
                    <td>{p.supplierName}</td>
                    <td className="num">{formatCurrency(p.total)}</td>
                    <td>
                      <span
                        className={`vd-badge ${
                          p.status === 'Paid' ? 'vd-badge-success' : 'vd-badge-warning'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeTab === 'expenses' ? (
            <table className="vd-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Category</th>
                  <th>Payment</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {rangedExpenses.map((e) => (
                  <tr key={e.id}>
                    <td>{formatDate(e.date)}</td>
                    <td className="vd-cell-title">{e.description}</td>
                    <td>
                      <span className="vd-badge vd-badge-info">{e.category}</span>
                    </td>
                    <td>{e.paymentMethod}</td>
                    <td className="num">
                      <strong>{formatCurrency(e.amount)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="vd-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Method</th>
                  <th className="num">Tax</th>
                  <th className="num">Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rangedSales.map((s) => (
                  <tr key={s.invoiceNumber}>
                    <td className="vd-cell-title">#{s.invoiceNumber}</td>
                    <td>{formatDate(s.date)}</td>
                    <td>{s.customer?.name || 'Walk-in Customer'}</td>
                    <td>{s.paymentMethod}</td>
                    <td className="num">{formatCurrency(s.tax || 0)}</td>
                    <td className="num">
                      <strong>{formatCurrency(s.total)}</strong>
                    </td>
                    <td>
                      <span
                        className={`vd-badge ${
                          s.status === 'Paid' ? 'vd-badge-success' : 'vd-badge-warning'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Today's Closing Summary Modal */}
      <Modal
        open={dayCloseOpen}
        onClose={() => setDayCloseOpen(false)}
        title={`Today's Closing Summary — ${formatDate(new Date())}`}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="vd-btn"
              style={{ backgroundColor: '#16a34a', color: '#ffffff' }}
              onClick={handleShareDayCloseWhatsApp}
            >
              <MessageCircle size={15} /> Share on WhatsApp
            </button>
            <button
              type="button"
              className="vd-btn vd-btn-primary"
              onClick={() => setDayCloseOpen(false)}
            >
              Close
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="vd-switch-row">
            <div className="vd-switch-copy">
              <strong>Total Sales ({todaySummary.billCount} bills)</strong>
              <span>Cash + UPI + Card + Udhaar</span>
            </div>
            <strong style={{ color: '#102447', fontSize: 16 }}>
              {formatCurrency(todaySummary.totalSales)}
            </strong>
          </div>
          <div className="vd-switch-row">
            <div className="vd-switch-copy">
              <strong>Cash / UPI / Card Collected</strong>
              <span>
                Cash {formatCurrency(todaySummary.cashCollected)} • UPI{' '}
                {formatCurrency(todaySummary.upiCollected)} • Card{' '}
                {formatCurrency(todaySummary.cardCollected)}
              </span>
            </div>
            <strong>
              {formatCurrency(
                todaySummary.cashCollected + todaySummary.upiCollected + todaySummary.cardCollected
              )}
            </strong>
          </div>
          <div className="vd-switch-row">
            <div className="vd-switch-copy">
              <strong>New Udhaar (Credit Due)</strong>
              <span>Pending from today&apos;s bills</span>
            </div>
            <strong style={{ color: '#dc2626' }}>{formatCurrency(todaySummary.udhaarDue)}</strong>
          </div>
          <div className="vd-switch-row">
            <div className="vd-switch-copy">
              <strong>Today&apos;s Expenses</strong>
              <span>Cash paid out today</span>
            </div>
            <strong style={{ color: '#ea580c' }}>-{formatCurrency(todaySummary.expenseTotal)}</strong>
          </div>
          <div
            className="vd-switch-row"
            style={{ background: '#f5f7fc', borderColor: '#cbd5e1' }}
          >
            <div className="vd-switch-copy">
              <strong>Net Cash in Drawer</strong>
              <span>Cash Collected − Today&apos;s Expenses</span>
            </div>
            <strong style={{ color: '#16a34a', fontSize: 17 }}>
              {formatCurrency(todaySummary.netCashInDrawer)}
            </strong>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default Reports;
