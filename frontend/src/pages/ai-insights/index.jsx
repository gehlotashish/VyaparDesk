import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  MessageCircle,
  PackageX,
  RefreshCw,
  Send,
  ShieldAlert,
  Sliders,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  getExpenses,
  getProducts,
  getSales,
  getSettings,
  getSuppliers,
} from '../../utils/storage';
import { formatCurrency } from '../../utils/calculations';
import {
  buildAiRecommendations,
  computeSalesForecast,
  computeStockPredictions,
  computeUdhaarRisk,
} from '../../utils/aiInsights';
import { normalizeWhatsAppPhone, openWhatsAppReminder } from '../../utils/whatsapp';
import { aiApi, syncWorkspaceFromBackend } from '../../services/vyaparApi';
import { extractApiError } from '../../services/api';
import './ai-insights.css';

const SUGGESTED_QUESTIONS = [
  "Summarize this month's business performance.",
  'Which products need immediate restocking?',
  'Who has the highest outstanding payment?',
  'How can I improve my profit?',
];

const formatTimeLabel = (date) =>
  date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

const AIInsights = () => {
  const { success, error, info } = useToast();
  const [sales, setSales] = useState(() => getSales().filter(Boolean));
  const [products, setProducts] = useState(() => getProducts().filter(Boolean));
  const [suppliers, setSuppliers] = useState(() => getSuppliers().filter(Boolean));
  const [expenses, setExpenses] = useState(() => getExpenses().filter(Boolean));
  const [settings, setSettings] = useState(() => getSettings() || {});
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(() => formatTimeLabel(new Date()));

  // What-If Profit Simulator sliders
  const [marginBoost, setMarginBoost] = useState(2);
  const [volumeGrowth, setVolumeGrowth] = useState(10);
  const [expenseCut, setExpenseCut] = useState(5);

  // VyaparAI Copilot state
  const [aiStatus, setAiStatus] = useState({
    configured: false,
    model: 'gemini-3.8-flash',
    availableModels: [
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Latest)' },
      { id: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash' },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Fast)' },
      { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite' },
      { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite' },
      { id: 'gemini-flash-lite-latest', label: 'Gemini Flash-Lite Latest' },
    ],
  });
  const [selectedModel, setSelectedModel] = useState('gemini-3.8-flash');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [aiSource, setAiSource] = useState('');
  const [aiUsedModel, setAiUsedModel] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const loadData = () => {
    setSales(getSales().filter(Boolean));
    setProducts(getProducts().filter(Boolean));
    setSuppliers(getSuppliers().filter(Boolean));
    setExpenses(getExpenses().filter(Boolean));
    setSettings(getSettings() || {});
    setLastUpdated(formatTimeLabel(new Date()));
  };

  useEffect(() => {
    window.addEventListener('vyapardesk-data-updated', loadData);
    aiApi
      .getStatus()
      .then((res) => {
        if (res) {
          setAiStatus((prev) => ({
            ...prev,
            ...res,
            availableModels: res.availableModels?.length ? res.availableModels : prev.availableModels,
          }));
          if (res.model) setSelectedModel(res.model);
        }
      })
      .catch(() => {});
    return () => window.removeEventListener('vyapardesk-data-updated', loadData);
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await syncWorkspaceFromBackend();
      loadData();
      success('Insights refreshed with latest data');
    } catch {
      info('Using latest cached workspace data');
    } finally {
      setRefreshing(false);
    }
  };

  const forecast = useMemo(
    () => computeSalesForecast(sales, products, expenses),
    [sales, products, expenses]
  );

  const stock = useMemo(
    () => computeStockPredictions(products, sales, suppliers),
    [products, sales, suppliers]
  );

  const udhaarRisk = useMemo(() => computeUdhaarRisk(sales), [sales]);

  const recommendations = useMemo(
    () => buildAiRecommendations({ forecast, stock, udhaarRisk }),
    [forecast, stock, udhaarRisk]
  );

  const deadStockTotal = useMemo(
    () => stock.deadStock.reduce((s, x) => s + x.lockedCapital, 0),
    [stock.deadStock]
  );

  const criticalStockCount = useMemo(
    () => stock.atRisk.filter((p) => p.urgency === 'critical').length,
    [stock.atRisk]
  );

  const simulator = useMemo(() => {
    const baseMonthlyRev = forecast.avgDailyRevenue * 30;
    const baseMargin = forecast.grossMarginPercent / 100;
    const monthlyExpense = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

    const currentMonthlyProfit = Math.round(baseMonthlyRev * baseMargin - monthlyExpense);
    const simRev = baseMonthlyRev * (1 + volumeGrowth / 100);
    const simMargin = Math.min(0.8, Math.max(0.02, baseMargin + marginBoost / 100));
    const simExpense = monthlyExpense * (1 - expenseCut / 100);
    const projectedMonthlyProfit = Math.round(simRev * simMargin - simExpense);
    const delta = projectedMonthlyProfit - currentMonthlyProfit;

    return { currentMonthlyProfit, projectedMonthlyProfit, delta };
  }, [forecast, expenses, marginBoost, volumeGrowth, expenseCut]);

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleReorderWhatsApp = (item) => {
    const sup = item.supplier;
    const phone = sup?.mobile || sup?.phone || '';
    const normalized = normalizeWhatsAppPhone(phone);
    if (!normalized) {
      error('Please save a valid 10-digit supplier mobile number first.');
      return;
    }

    const storeName = settings.businessName || 'VyaparDesk Store';
    const text = [
      `*Purchase Reorder Request - ${storeName}*`,
      ``,
      `Namaste ${sup?.name || 'Supplier'} ji,`,
      `Please send the following stock:`,
      `• *Item:* ${item.productName}`,
      `• *Quantity:* ${item.suggestedReorderQty} ${item.unit}`,
      ``,
      `Thank you!`,
    ].join('\n');

    const url = `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) {
      error('Popup blocked! Allow popups in your browser.');
    }
  };

  const handleUdhaarReminder = (cust) => {
    const res = openWhatsAppReminder({
      phone: cust.phone,
      customerName: cust.customerName,
      dueAmount: cust.totalDue,
      invoiceNumber: cust.latestInvoice,
      settings,
    });
    if (!res.ok) error(res.reason);
  };

  const handleGenerateAiBrief = async () => {
    setAiLoading(true);
    try {
      const res = await aiApi.getBrief(selectedModel);
      setAiAnswer(res.answer || '');
      setAiSource(res.source || '');
      setAiUsedModel(res.model || selectedModel);
      setAiStatus((prev) => ({ ...prev, configured: Boolean(res.configured) }));
    } catch (err) {
      error(extractApiError(err, 'Failed to generate AI brief'));
    } finally {
      setAiLoading(false);
    }
  };

  const handleAskAi = async (e, presetQuestion) => {
    if (e) e.preventDefault();
    const q = (presetQuestion ?? aiQuestion).trim();
    if (!q) return;
    if (presetQuestion) setAiQuestion(presetQuestion);

    setAiLoading(true);
    try {
      const res = await aiApi.ask(q, selectedModel);
      setAiAnswer(res.answer || '');
      setAiSource(res.source || '');
      setAiUsedModel(res.model || selectedModel);
      setAiStatus((prev) => ({ ...prev, configured: Boolean(res.configured) }));
    } catch (err) {
      error(extractApiError(err, 'VyaparAI could not answer right now'));
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="vd-page bi-page">
      {/* 1. Compact Header */}
      <div className="bi-header">
        <div>
          <div className="bi-title-row">
            <h1 className="bi-title">AI Business Intelligence</h1>
            <span className="bi-live-pill">
              <span className="bi-live-dot" />
              Live
            </span>
          </div>
          <p className="bi-subtitle">
            Understand your business performance, predict demand, and make smarter decisions.
          </p>
        </div>

        <div className="bi-header-right">
          <span className="bi-timestamp">Updated {lastUpdated}</span>
          <button
            type="button"
            className="vd-btn vd-btn-outline vd-btn-sm"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            {refreshing ? 'Refreshing...' : 'Refresh Insights'}
          </button>
          <Link to="/reports" className="vd-btn vd-btn-primary vd-btn-sm">
            Detailed Reports
          </Link>
        </div>
      </div>

      {/* 2. Four Uniform KPI Cards */}
      <div className="bi-kpi-grid">
        <div className="bi-kpi-card">
          <div className="bi-kpi-top">
            <span className="bi-kpi-label">7-Day Revenue Forecast</span>
            <span className="bi-kpi-icon">
              <TrendingUp size={16} />
            </span>
          </div>
          <div className="bi-kpi-value">{formatCurrency(forecast.projected7DayRevenue)}</div>
          <div className={`bi-kpi-meta ${forecast.trendPercent > 0 ? 'accent' : ''}`}>
            <strong>
              {forecast.trendPercent >= 0 ? '+' : ''}
              {forecast.trendPercent}%
            </strong>{' '}
            vs previous 7 days
          </div>
        </div>

        <div className="bi-kpi-card">
          <div className="bi-kpi-top">
            <span className="bi-kpi-label">Estimated Net Profit</span>
            <span className="bi-kpi-icon">
              <Brain size={16} />
            </span>
          </div>
          <div className="bi-kpi-value">{formatCurrency(forecast.projected7DayProfit)}</div>
          <div className="bi-kpi-meta">
            <strong>{forecast.grossMarginPercent}%</strong> avg gross margin
          </div>
        </div>

        <div className="bi-kpi-card">
          <div className="bi-kpi-top">
            <span className="bi-kpi-label">Stockout Risk</span>
            <span className="bi-kpi-icon">
              <AlertTriangle size={16} />
            </span>
          </div>
          <div className="bi-kpi-value">{stock.atRisk.length}</div>
          <div className={`bi-kpi-meta ${criticalStockCount > 0 ? 'accent' : ''}`}>
            <strong>{criticalStockCount}</strong> critical,{' '}
            <strong>{Math.max(0, stock.atRisk.length - criticalStockCount)}</strong> warning
          </div>
        </div>

        <div className="bi-kpi-card">
          <div className="bi-kpi-top">
            <span className="bi-kpi-label">Capital Locked in Inventory</span>
            <span className="bi-kpi-icon">
              <PackageX size={16} />
            </span>
          </div>
          <div className="bi-kpi-value">{formatCurrency(deadStockTotal)}</div>
          <div className="bi-kpi-meta">
            <strong>{stock.deadStock.length}</strong> slow-moving SKU
            {stock.deadStock.length === 1 ? '' : 's'} (30d)
          </div>
        </div>
      </div>

      {/* 3. VyaparAI Business Copilot */}
      <div className="bi-card">
        <div className="bi-card-head">
          <div>
            <h2 className="bi-card-title">
              <Sparkles size={17} color="#FF8500" />
              VyaparAI Business Copilot
            </h2>
            <p className="bi-card-sub">
              Ask questions about your sales, inventory, profit, or pending payments
            </p>
          </div>

          <div className="bi-copilot-controls">
            <span className={`bi-status-tag ${aiStatus.configured ? 'online' : ''}`}>
              <span className="bi-status-dot" />
              {aiStatus.configured ? 'Online • Gemini AI' : 'Local Smart Mode'}
            </span>
            <select
              className="bi-model-select"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              disabled={aiLoading}
              aria-label="AI Model Selector"
            >
              {(aiStatus.availableModels || []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="vd-btn vd-btn-navy vd-btn-sm"
              onClick={handleGenerateAiBrief}
              disabled={aiLoading}
            >
              <Brain size={14} />
              {aiLoading ? 'Generating...' : 'Generate AI Brief'}
            </button>
          </div>
        </div>

        <form className="bi-copilot-form" onSubmit={(e) => handleAskAi(e)}>
          <input
            type="text"
            className="bi-copilot-input"
            placeholder="Ask anything about your business performance, stock, or Udhaar..."
            value={aiQuestion}
            onChange={(e) => setAiQuestion(e.target.value)}
            disabled={aiLoading}
          />
          <button
            type="submit"
            className="vd-btn vd-btn-primary"
            disabled={aiLoading || !aiQuestion.trim()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.72rem 1.2rem' }}
          >
            <Send size={15} />
            {aiLoading ? 'Sending...' : 'Send'}
          </button>
        </form>

        <div className="bi-chips">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              className="bi-chip"
              disabled={aiLoading}
              onClick={() => handleAskAi(null, q)}
            >
              {q}
            </button>
          ))}
        </div>

        {aiAnswer && (
          <div className="bi-answer-box">
            <div className="bi-answer-meta">
              {aiSource === 'gemini'
                ? `VyaparAI • ${aiUsedModel || selectedModel}`
                : 'VyaparAI • Local Smart Engine'}
            </div>
            {aiAnswer}
          </div>
        )}
      </div>

      {/* 4. Two-Column Analytics: Sales Forecast Chart + AI Action Plan */}
      <div className="bi-grid-analytics">
        <div className="bi-card">
          <div className="bi-card-head">
            <div>
              <h2 className="bi-card-title">Sales Forecast</h2>
              <p className="bi-card-sub">
                14-day actual sales vs 7-day AI forecast • Confidence:{' '}
                <strong>{forecast.confidence}</strong>
              </p>
            </div>
            <div className="bi-chart-legend">
              <span>
                <span className="bi-legend-dot" style={{ background: '#102447' }} />
                Actual
              </span>
              <span>
                <span className="bi-legend-dot" style={{ background: '#FF8500' }} />
                AI Forecast
              </span>
            </div>
          </div>

          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <AreaChart data={forecast.chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="biActualGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#102447" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#102447" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="biForecastGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF8500" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#FF8500" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatCurrency(value || 0),
                    name === 'actual' ? 'Actual Sales' : 'AI Forecast',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="actual"
                  stroke="#102447"
                  strokeWidth={2.4}
                  fill="url(#biActualGrad)"
                  connectNulls={false}
                />
                <Area
                  type="monotone"
                  dataKey="forecast"
                  stroke="#FF8500"
                  strokeWidth={2.4}
                  strokeDasharray="6 4"
                  fill="url(#biForecastGrad)"
                  connectNulls={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bi-card">
          <div className="bi-card-head">
            <div>
              <h2 className="bi-card-title">Recommended Actions</h2>
              <p className="bi-card-sub">Prioritized steps based on your live store data</p>
            </div>
          </div>

          {recommendations.length === 0 ? (
            <div className="vd-empty" style={{ padding: '2rem 1rem' }}>
              <div className="vd-empty-icon">
                <CheckCircle2 size={22} />
              </div>
              <h3>Business is running smoothly</h3>
              <p>Record more sales to unlock deeper recommendations.</p>
            </div>
          ) : (
            <div className="bi-action-list">
              {recommendations.map((rec) => (
                <div key={rec.id} className={`bi-action-item ${rec.priority}`}>
                  <div>
                    <p className="bi-action-title">{rec.title}</p>
                    <p className="bi-action-detail">{rec.detail}</p>
                  </div>
                  <button
                    type="button"
                    className="vd-btn vd-btn-outline vd-btn-sm"
                    style={{ whiteSpace: 'nowrap' }}
                    onClick={() => scrollToSection(rec.targetSection)}
                  >
                    {rec.ctaLabel}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 5. What-If Profit Simulator + Udhaar Risk */}
      <div className="bi-grid-equal">
        <div id="profit-simulator" className="bi-card">
          <div className="bi-card-head">
            <div>
              <h2 className="bi-card-title">
                <Sliders size={16} color="#102447" />
                Profit Scenario Simulator
              </h2>
              <p className="bi-card-sub">
                Adjust margin, volume, and expense levers to project monthly net profit
              </p>
            </div>
          </div>

          <div className="bi-sim-box">
            <div className="bi-slider-row">
              <div className="bi-slider-label">
                <span>Margin / Price Improvement</span>
                <strong>+{marginBoost}%</strong>
              </div>
              <input
                type="range"
                min="0"
                max="15"
                value={marginBoost}
                onChange={(e) => setMarginBoost(Number(e.target.value))}
                className="bi-slider-input"
              />
            </div>

            <div className="bi-slider-row">
              <div className="bi-slider-label">
                <span>Sales Volume Growth</span>
                <strong>+{volumeGrowth}%</strong>
              </div>
              <input
                type="range"
                min="0"
                max="50"
                step="5"
                value={volumeGrowth}
                onChange={(e) => setVolumeGrowth(Number(e.target.value))}
                className="bi-slider-input"
              />
            </div>

            <div className="bi-slider-row">
              <div className="bi-slider-label">
                <span>Operating Expense Reduction</span>
                <strong>-{expenseCut}%</strong>
              </div>
              <input
                type="range"
                min="0"
                max="25"
                step="1"
                value={expenseCut}
                onChange={(e) => setExpenseCut(Number(e.target.value))}
                className="bi-slider-input"
              />
            </div>

            <div className="bi-sim-result">
              <div>
                <p className="bi-sim-result-label">
                  Projected Monthly Net Profit (vs {formatCurrency(simulator.currentMonthlyProfit)})
                </p>
                <p className="bi-sim-result-value">
                  {formatCurrency(simulator.projectedMonthlyProfit)}
                </p>
              </div>
              <span className="bi-sim-delta">
                {simulator.delta >= 0 ? '+' : ''}
                {formatCurrency(simulator.delta)} / mo
              </span>
            </div>
          </div>
        </div>

        <div id="udhaar-risk" className="bi-card">
          <div className="bi-card-head">
            <div>
              <h2 className="bi-card-title">
                <ShieldAlert size={16} color="#102447" />
                Customer Udhaar Risk
              </h2>
              <p className="bi-card-sub">
                Overdue accounts prioritized for WhatsApp payment follow-up
              </p>
            </div>
            <Link to="/payments" className="vd-btn vd-btn-outline vd-btn-sm">
              Open Udhaar
            </Link>
          </div>

          {udhaarRisk.length === 0 ? (
            <div className="vd-empty" style={{ padding: '2rem 1rem' }}>
              <div className="vd-empty-icon">
                <CheckCircle2 size={22} />
              </div>
              <h3>Zero Udhaar Risk</h3>
              <p>All customer payments are collected.</p>
            </div>
          ) : (
            <div className="vd-table-wrap">
              <table className="vd-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th className="num">Due</th>
                    <th>Risk</th>
                    <th className="actions-col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {udhaarRisk.slice(0, 5).map((c) => (
                    <tr key={`${c.customerName}-${c.phone}`}>
                      <td>
                        <div className="vd-cell-title">{c.customerName}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          {c.billCount} bill{c.billCount > 1 ? 's' : ''} • {c.maxOverdueDays}d old
                        </div>
                      </td>
                      <td className="num">
                        <strong style={{ color: '#102447' }}>{formatCurrency(c.totalDue)}</strong>
                      </td>
                      <td>
                        <span className={`bi-pill ${c.risk}`}>{c.risk.toUpperCase()}</span>
                      </td>
                      <td className="actions-col">
                        <button
                          type="button"
                          className="vd-btn vd-btn-outline vd-btn-sm"
                          onClick={() => handleUdhaarReminder(c)}
                        >
                          <MessageCircle size={13} />
                          Remind
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 6. Stockout Predictions */}
      <div id="stock-alerts" className="bi-card">
        <div className="bi-card-head">
          <div>
            <h2 className="bi-card-title">Stockout Predictions &amp; Reorder</h2>
            <p className="bi-card-sub">
              Based on 30-day sales velocity with a 14-day safety stock buffer
            </p>
          </div>
          <Link to="/inventory" className="vd-btn vd-btn-outline vd-btn-sm">
            Manage Inventory
          </Link>
        </div>

        {stock.atRisk.length === 0 ? (
          <div className="vd-empty" style={{ padding: '1.75rem 1rem' }}>
            <div className="vd-empty-icon">
              <CheckCircle2 size={22} />
            </div>
            <h3>All Inventory Levels Healthy</h3>
            <p>No products are predicted to stock out within the next 7 days.</p>
          </div>
        ) : (
          <div className="vd-table-wrap">
            <table className="vd-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num">Stock</th>
                  <th className="num">Velocity / Day</th>
                  <th>Est. Days Left</th>
                  <th className="num">Suggested Order</th>
                  <th className="actions-col">Reorder</th>
                </tr>
              </thead>
              <tbody>
                {stock.atRisk.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="vd-cell-title">{item.productName}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{item.category}</div>
                    </td>
                    <td className="num">
                      {item.currentStock} {item.unit}
                    </td>
                    <td className="num">{item.dailyVelocity} / day</td>
                    <td>
                      <span
                        className={`bi-pill ${item.urgency === 'critical' ? 'high' : 'medium'}`}
                      >
                        {item.currentStock <= 0 ? 'OUT OF STOCK' : `~${item.daysLeft} days`}
                      </span>
                    </td>
                    <td className="num">
                      <strong>
                        +{item.suggestedReorderQty} {item.unit}
                      </strong>{' '}
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        ({formatCurrency(item.estimatedCost)})
                      </span>
                    </td>
                    <td className="actions-col">
                      <button
                        type="button"
                        className="vd-btn vd-btn-outline vd-btn-sm"
                        onClick={() => handleReorderWhatsApp(item)}
                      >
                        <MessageCircle size={13} />
                        Order on WhatsApp
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 7. Dead Stock Capital Recovery */}
      <div id="dead-stock" className="bi-card">
        <div className="bi-card-head">
          <div>
            <h2 className="bi-card-title">Dead Stock &amp; Capital Recovery</h2>
            <p className="bi-card-sub">Products with 0 units sold in the last 30 days</p>
          </div>
        </div>

        {stock.deadStock.length === 0 ? (
          <div className="vd-empty" style={{ padding: '1.75rem 1rem' }}>
            <div className="vd-empty-icon">
              <CheckCircle2 size={22} />
            </div>
            <h3>No Dead Stock Found</h3>
            <p>Every stocked item has active movement.</p>
          </div>
        ) : (
          <div className="vd-table-wrap">
            <table className="vd-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num">Unsold Qty</th>
                  <th className="num">Locked Capital</th>
                  <th>Recommendation</th>
                </tr>
              </thead>
              <tbody>
                {stock.deadStock.slice(0, 6).map((item) => (
                  <tr key={item.id}>
                    <td className="vd-cell-title">{item.productName}</td>
                    <td className="num">
                      {item.currentStock} {item.unit}
                    </td>
                    <td className="num">
                      <strong style={{ color: '#102447' }}>
                        {formatCurrency(item.lockedCapital)}
                      </strong>
                    </td>
                    <td style={{ fontSize: '0.84rem', color: '#475569' }}>{item.suggestion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AIInsights;
