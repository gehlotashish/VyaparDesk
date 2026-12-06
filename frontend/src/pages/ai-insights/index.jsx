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
import StatCard from '../../components/common/StatCard';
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
      { id: 'gemini-3.8-flash', label: 'VyaparAI Pro (Latest)' },
      { id: 'gemini-3.7-flash', label: 'VyaparAI Turbo' },
      { id: 'gemini-3.5-flash-lite', label: 'VyaparAI Fast' },
      { id: 'gemini-3.1-flash-lite', label: 'VyaparAI Lite' },
      { id: 'gemini-2.5-flash-lite', label: 'VyaparAI Lite Classic' },
      { id: 'gemini-flash-lite-latest', label: 'VyaparAI Auto-Lite' },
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
    <div className="vd-page">
      {/* 1. Native VyaparDesk Page Header */}
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1>AI Business Intelligence</h1>
            <span className="vd-badge vd-badge-info">Live</span>
          </div>
          <p>
            Understand your business performance, predict demand, and make smarter decisions.
          </p>
        </div>

        <div className="vd-page-actions">
          <span style={{ fontSize: 12.5, color: '#64748b' }}>Updated {lastUpdated}</span>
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

      {/* 2. Native VyaparDesk StatCards */}
      <div className="vd-stats-grid">
        <StatCard
          icon={TrendingUp}
          label="7-Day Revenue Forecast"
          value={formatCurrency(forecast.projected7DayRevenue)}
          subtext={`${forecast.trendPercent >= 0 ? '+' : ''}${forecast.trendPercent}% vs previous 7 days`}
          tone="navy"
        />
        <StatCard
          icon={Brain}
          label="Estimated Net Profit"
          value={formatCurrency(forecast.projected7DayProfit)}
          subtext={`${forecast.grossMarginPercent}% avg gross margin`}
          tone="green"
        />
        <StatCard
          icon={AlertTriangle}
          label="Stockout Risk"
          value={stock.atRisk.length}
          subtext={`${criticalStockCount} critical, ${Math.max(0, stock.atRisk.length - criticalStockCount)} warning`}
          tone="orange"
        />
        <StatCard
          icon={PackageX}
          label="Capital Locked in Inventory"
          value={formatCurrency(deadStockTotal)}
          subtext={`${stock.deadStock.length} slow-moving SKU${stock.deadStock.length === 1 ? '' : 's'} (30d)`}
          tone="blue"
        />
      </div>

      {/* 3. VyaparAI Business Copilot */}
      <div className="vd-surface-card">
        <div className="vd-card-head">
          <div>
            <h2>
              <Sparkles size={17} color="#ff8500" style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
              VyaparAI Business Copilot
            </h2>
            <p>Ask questions about your sales, inventory, profit, or pending payments</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className={`vd-badge ${aiStatus.configured ? 'vd-badge-success' : 'vd-badge-info'}`}>
              {aiStatus.configured ? 'Online • VyaparAI Cloud' : 'VyaparAI Local Mode'}
            </span>
            <select
              className="vd-select"
              style={{ width: 'auto', padding: '6px 10px', fontSize: 12.5 }}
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

        <form className="ai-copilot-form" onSubmit={(e) => handleAskAi(e)}>
          <input
            type="text"
            className="vd-input"
            style={{ flex: 1 }}
            placeholder="Ask anything about your business performance, stock, or Udhaar..."
            value={aiQuestion}
            onChange={(e) => setAiQuestion(e.target.value)}
            disabled={aiLoading}
          />
          <button
            type="submit"
            className="vd-btn vd-btn-primary"
            disabled={aiLoading || !aiQuestion.trim()}
          >
            <Send size={15} />
            {aiLoading ? 'Sending...' : 'Send'}
          </button>
        </form>

        <div className="ai-copilot-chips">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              className="ai-chip-btn"
              disabled={aiLoading}
              onClick={() => handleAskAi(null, q)}
            >
              {q}
            </button>
          ))}
        </div>

        {aiAnswer && (
          <div className="ai-answer-box">
            <div className="ai-answer-meta">
              {aiSource === 'gemini'
                ? `${
                    (aiStatus.availableModels || []).find(
                      (m) => m.id === (aiUsedModel || selectedModel)
                    )?.label || 'VyaparAI Cloud'
                  }`
                : 'VyaparAI • Local Smart Engine'}
            </div>
            {aiAnswer}
          </div>
        )}
      </div>

      {/* 4. Two-Column Analytics: Sales Forecast Chart + Recommended Actions */}
      <div className="ai-analytics-grid">
        <div className="vd-surface-card">
          <div className="vd-card-head">
            <div>
              <h2>Sales Forecast</h2>
              <p>
                14-day actual sales vs 7-day AI forecast • Confidence:{' '}
                <strong>{forecast.confidence}</strong>
              </p>
            </div>
            <div className="ai-chart-legend">
              <span>
                <span className="ai-legend-dot" style={{ background: '#102447' }} />
                Actual
              </span>
              <span>
                <span className="ai-legend-dot" style={{ background: '#ff8500' }} />
                AI Forecast
              </span>
            </div>
          </div>

          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <AreaChart data={forecast.chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="vdActualGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#102447" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#102447" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="vdForecastGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ff8500" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#ff8500" stopOpacity={0} />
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
                  fill="url(#vdActualGrad)"
                  connectNulls={false}
                />
                <Area
                  type="monotone"
                  dataKey="forecast"
                  stroke="#ff8500"
                  strokeWidth={2.4}
                  strokeDasharray="6 4"
                  fill="url(#vdForecastGrad)"
                  connectNulls={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="vd-surface-card">
          <div className="vd-card-head">
            <div>
              <h2>Recommended Actions</h2>
              <p>Prioritized steps based on your live store data</p>
            </div>
          </div>

          {recommendations.length === 0 ? (
            <div className="vd-empty">
              <div className="vd-empty-icon">
                <CheckCircle2 size={22} />
              </div>
              <h3>Business is running smoothly</h3>
              <p>Record more sales to unlock deeper recommendations.</p>
            </div>
          ) : (
            <div className="ai-action-list">
              {recommendations.map((rec) => (
                <div key={rec.id} className={`ai-action-item ${rec.priority}`}>
                  <div>
                    <p className="ai-action-title">{rec.title}</p>
                    <p className="ai-action-detail">{rec.detail}</p>
                  </div>
                  <button
                    type="button"
                    className="vd-btn vd-btn-outline vd-btn-sm"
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

      {/* 5. Profit Scenario Simulator + Customer Udhaar Risk */}
      <div className="vd-grid-2">
        <div id="profit-simulator" className="vd-surface-card">
          <div className="vd-card-head">
            <div>
              <h2>
                <Sliders size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                Profit Scenario Simulator
              </h2>
              <p>Adjust margin, volume, and expense levers to project monthly net profit</p>
            </div>
          </div>

          <div className="ai-sim-box">
            <div className="ai-slider-row">
              <div className="ai-slider-label">
                <span>Margin / Price Improvement</span>
                <strong>+{marginBoost}%</strong>
              </div>
              <input
                type="range"
                min="0"
                max="15"
                value={marginBoost}
                onChange={(e) => setMarginBoost(Number(e.target.value))}
                className="ai-slider-input"
              />
            </div>

            <div className="ai-slider-row">
              <div className="ai-slider-label">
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
                className="ai-slider-input"
              />
            </div>

            <div className="ai-slider-row">
              <div className="ai-slider-label">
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
                className="ai-slider-input"
              />
            </div>

            <div className="ai-sim-result">
              <div>
                <p className="ai-sim-result-label">
                  Projected Monthly Net Profit (vs {formatCurrency(simulator.currentMonthlyProfit)})
                </p>
                <p className="ai-sim-result-value">
                  {formatCurrency(simulator.projectedMonthlyProfit)}
                </p>
              </div>
              <span className="vd-badge vd-badge-warning">
                {simulator.delta >= 0 ? '+' : ''}
                {formatCurrency(simulator.delta)} / mo
              </span>
            </div>
          </div>
        </div>

        <div id="udhaar-risk" className="vd-surface-card">
          <div className="vd-card-head">
            <div>
              <h2>
                <ShieldAlert size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                Customer Udhaar Risk
              </h2>
              <p>Overdue accounts prioritized for WhatsApp payment follow-up</p>
            </div>
            <Link to="/payments" className="vd-btn vd-btn-outline vd-btn-sm">
              Open Udhaar
            </Link>
          </div>

          {udhaarRisk.length === 0 ? (
            <div className="vd-empty">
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
                        <span className="vd-cell-sub">
                          {c.billCount} bill{c.billCount > 1 ? 's' : ''} • {c.maxOverdueDays}d old
                        </span>
                      </td>
                      <td className="num">
                        <strong>{formatCurrency(c.totalDue)}</strong>
                      </td>
                      <td>
                        <span
                          className={`vd-badge ${
                            c.risk === 'high'
                              ? 'vd-badge-danger'
                              : c.risk === 'medium'
                              ? 'vd-badge-warning'
                              : 'vd-badge-success'
                          }`}
                        >
                          {c.risk.toUpperCase()}
                        </span>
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
      <div id="stock-alerts" className="vd-surface-card">
        <div className="vd-card-head">
          <div>
            <h2>Stockout Predictions &amp; Reorder</h2>
            <p>Based on 30-day sales velocity with a 14-day safety stock buffer</p>
          </div>
          <Link to="/inventory" className="vd-btn vd-btn-outline vd-btn-sm">
            Manage Inventory
          </Link>
        </div>

        {stock.atRisk.length === 0 ? (
          <div className="vd-empty">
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
                      <span className="vd-cell-sub">{item.category}</span>
                    </td>
                    <td className="num">
                      {item.currentStock} {item.unit}
                    </td>
                    <td className="num">{item.dailyVelocity} / day</td>
                    <td>
                      <span
                        className={`vd-badge ${
                          item.urgency === 'critical' ? 'vd-badge-danger' : 'vd-badge-warning'
                        }`}
                      >
                        {item.currentStock <= 0 ? 'OUT OF STOCK' : `~${item.daysLeft} days`}
                      </span>
                    </td>
                    <td className="num">
                      <strong>
                        +{item.suggestedReorderQty} {item.unit}
                      </strong>{' '}
                      <span style={{ fontSize: 12, color: '#64748b' }}>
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
      <div id="dead-stock" className="vd-surface-card">
        <div className="vd-card-head">
          <div>
            <h2>Dead Stock &amp; Capital Recovery</h2>
            <p>Products with 0 units sold in the last 30 days</p>
          </div>
        </div>

        {stock.deadStock.length === 0 ? (
          <div className="vd-empty">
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
                      <strong>{formatCurrency(item.lockedCapital)}</strong>
                    </td>
                    <td style={{ color: '#475569' }}>{item.suggestion}</td>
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
