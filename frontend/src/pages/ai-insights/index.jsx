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

const AIInsights = () => {
  const { success, error, info } = useToast();
  const [sales, setSales] = useState(() => getSales().filter(Boolean));
  const [products, setProducts] = useState(() => getProducts().filter(Boolean));
  const [suppliers, setSuppliers] = useState(() => getSuppliers().filter(Boolean));
  const [expenses, setExpenses] = useState(() => getExpenses().filter(Boolean));
  const [settings, setSettings] = useState(() => getSettings() || {});
  const [refreshing, setRefreshing] = useState(false);

  // What-If Profit Simulator sliders
  const [marginBoost, setMarginBoost] = useState(2);
  const [volumeGrowth, setVolumeGrowth] = useState(10);
  const [expenseCut, setExpenseCut] = useState(5);

  // VyaparAI Gemini Copilot state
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
      success('AI Insights refreshed with latest data');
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

  // Monthly What-If Simulator math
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
      error('Supplier ka valid 10-digit mobile number save karein pehle.');
      return;
    }

    const storeName = settings.businessName || 'VyaparDesk Store';
    const text = [
      `*Purchase Reorder Request - ${storeName}*`,
      ``,
      `Namaste ${sup?.name || 'Supplier'} ji,`,
      `Kripya neeche diya gaya stock bhej dein:`,
      `• *Item:* ${item.productName}`,
      `• *Quantity:* ${item.suggestedReorderQty} ${item.unit}`,
      ``,
      `Dhanyavaad!`,
    ].join('\n');

    const url = `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) {
      error('Popup blocked! Browser mein popup allow karein.');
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
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <h1>AI Smart Insights &amp; Forecasting</h1>
            <span className="ai-badge-pill">
              <Sparkles size={13} />
              VyaparAI Engine • Live
            </span>
          </div>
          <p>
            7-day demand forecasting, stockout predictions, Udhaar risk scoring &amp; profit
            simulation
          </p>
        </div>

        <div className="vd-page-actions" style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            className="vd-btn vd-btn-outline vd-btn-sm"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            {refreshing ? 'Syncing...' : 'Refresh AI'}
          </button>
          <Link to="/reports" className="vd-btn vd-btn-primary vd-btn-sm">
            Detailed Reports
          </Link>
        </div>
      </div>

      {/* Top AI KPI Cards */}
      <div className="vd-stats-grid">
        <StatCard
          icon={TrendingUp}
          label={`Next 7-Day Forecast (${forecast.trendPercent >= 0 ? '+' : ''}${forecast.trendPercent}%)`}
          value={formatCurrency(forecast.projected7DayRevenue)}
          tone="navy"
        />
        <StatCard
          icon={Brain}
          label={`Est. 7-Day Net Profit (${forecast.grossMarginPercent}% margin)`}
          value={formatCurrency(forecast.projected7DayProfit)}
          tone="green"
        />
        <StatCard
          icon={AlertTriangle}
          label="Stockout Alerts (Critical / Warn)"
          value={stock.atRisk.length}
          tone="orange"
        />
        <StatCard
          icon={PackageX}
          label="Capital Locked in Dead Stock"
          value={formatCurrency(deadStockTotal)}
          tone="blue"
        />
      </div>

      {/* VyaparAI (Google Gemini) Live Copilot */}
      <div className="ai-copilot-card">
        <div className="ai-copilot-top">
          <div>
            <h2 className="ai-copilot-title">
              <Sparkles size={19} color="#FF8500" />
              Ask VyaparAI — Business Copilot
            </h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#cbd5e1' }}>
              Apne shop ke live MongoDB data ke baare mein Hinglish ya English mein kuch bhi poochein
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <span className={`ai-status-chip ${aiStatus.configured ? 'live' : ''}`}>
              {aiStatus.configured
                ? '🟢 Gemini AI Connected'
                : '🟡 Smart Fallback Mode (Add GEMINI_API_KEY in backend/.env)'}
            </span>
            <select
              className="ai-model-select"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              disabled={aiLoading}
              aria-label="Select Gemini Model"
              title="High demand ho toh yahan se model switch karein"
            >
              {(aiStatus.availableModels || []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="vd-btn vd-btn-primary vd-btn-sm"
              onClick={handleGenerateAiBrief}
              disabled={aiLoading}
            >
              <Brain size={14} />
              {aiLoading ? 'Thinking...' : 'Generate AI Brief'}
            </button>
          </div>
        </div>

        <form className="ai-copilot-form" onSubmit={(e) => handleAskAi(e)}>
          <input
            type="text"
            className="ai-copilot-input"
            placeholder="e.g. Aaj profit badhane ke liye kya karoon? ya Sabse zyada udhaar kiska hai?"
            value={aiQuestion}
            onChange={(e) => setAiQuestion(e.target.value)}
            disabled={aiLoading}
          />
          <button
            type="submit"
            className="vd-btn vd-btn-primary"
            disabled={aiLoading || !aiQuestion.trim()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Send size={15} />
            {aiLoading ? 'Asking...' : 'Ask AI'}
          </button>
        </form>

        <div className="ai-quick-chips">
          {[
            'Is mahine ka business summary do',
            'Kaunsa saman turant order karna chahiye?',
            'Sabse zyada udhaar kiska baaki hai?',
            'Profit badhane ke 3 tips do',
          ].map((q) => (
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
            <div style={{ fontSize: '0.73rem', color: '#ffb86c', marginBottom: '0.35rem', fontWeight: 600 }}>
              {aiSource === 'gemini'
                ? `✨ Answered by Google Gemini (${aiUsedModel || selectedModel})`
                : '⚡ Answered by VyaparAI Local Engine'}
            </div>
            {aiAnswer}
          </div>
        )}
      </div>

      {/* Row 1: Forecast Chart + AI Action Plan */}
      <div className="ai-grid-2">
        <div className="vd-surface-card" style={{ padding: '1.25rem' }}>
          <div className="ai-card-header">
            <div>
              <h2 className="ai-card-title">
                <TrendingUp size={18} color="#FF8500" />
                14-Day Actual vs 7-Day AI Sales Forecast
              </h2>
              <p className="ai-card-subtitle">
                Linear regression + moving-average blend • Confidence:{' '}
                <strong>{forecast.confidence}</strong>
              </p>
            </div>
            <div className="ai-chart-legend">
              <span>
                <span className="ai-legend-dot" style={{ background: '#102447' }} />
                Actual
              </span>
              <span>
                <span className="ai-legend-dot" style={{ background: '#FF8500' }} />
                AI Forecast
              </span>
            </div>
          </div>

          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <AreaChart data={forecast.chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#102447" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#102447" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF8500" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#FF8500" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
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
                  strokeWidth={2.5}
                  fill="url(#actualGrad)"
                  connectNulls={false}
                />
                <Area
                  type="monotone"
                  dataKey="forecast"
                  stroke="#FF8500"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  fill="url(#forecastGrad)"
                  connectNulls={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="vd-surface-card" style={{ padding: '1.25rem' }}>
          <div className="ai-card-header">
            <div>
              <h2 className="ai-card-title">
                <Sparkles size={18} color="#FF8500" />
                AI Action Plan (&ldquo;Aaj Kya Karein?&rdquo;)
              </h2>
              <p className="ai-card-subtitle">Prioritized steps to boost profit &amp; prevent loss</p>
            </div>
          </div>

          {recommendations.length === 0 ? (
            <div className="vd-empty" style={{ padding: '2rem 1rem' }}>
              <div className="vd-empty-icon">
                <CheckCircle2 size={22} />
              </div>
              <h3>Business is running smoothly!</h3>
              <p>Record more sales to unlock deeper AI recommendations.</p>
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

      {/* Row 2: Interactive What-If Profit Simulator + Udhaar Risk */}
      <div className="ai-grid-equal">
        <div id="profit-simulator" className="vd-surface-card" style={{ padding: '1.25rem' }}>
          <div className="ai-card-header">
            <div>
              <h2 className="ai-card-title">
                <Sliders size={18} color="#FF8500" />
                Interactive &ldquo;What-If&rdquo; Profit Simulator
              </h2>
              <p className="ai-card-subtitle">
                Sliders move karke dekhein monthly net profit pe kya asar padega
              </p>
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
                <span>Operating Expense Optimization</span>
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
              <span className="ai-sim-delta">
                {simulator.delta >= 0 ? '+' : ''}
                {formatCurrency(simulator.delta)} / mo
              </span>
            </div>
          </div>
        </div>

        <div id="udhaar-risk" className="vd-surface-card" style={{ padding: '1.25rem' }}>
          <div className="ai-card-header">
            <div>
              <h2 className="ai-card-title">
                <ShieldAlert size={18} color="#dc2626" />
                Customer Udhaar Risk Scoring
              </h2>
              <p className="ai-card-subtitle">
                High-risk overdue accounts prioritized for WhatsApp collection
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
              <h3>Zero Udhaar Risk!</h3>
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
                        <strong style={{ color: '#dc2626' }}>{formatCurrency(c.totalDue)}</strong>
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
                          className="vd-btn vd-btn-sm"
                          onClick={() => handleUdhaarReminder(c)}
                          style={{
                            background: '#25D366',
                            color: '#fff',
                            border: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                          }}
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

      {/* Row 3: AI Stockout Predictions */}
      <div id="stock-alerts" className="vd-surface-card" style={{ padding: '1.25rem', marginBottom: '1.25rem' }}>
        <div className="ai-card-header">
          <div>
            <h2 className="ai-card-title">
              <AlertTriangle size={18} color="#FF8500" />
              AI Stockout Predictions &amp; 1-Click Supplier Reorder
            </h2>
            <p className="ai-card-subtitle">
              Calculated from 30-day sales velocity • Target 14-day safety buffer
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
            <h3>All Inventory Levels Healthy!</h3>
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
                  <th className="actions-col">1-Click Reorder</th>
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
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        ({formatCurrency(item.estimatedCost)})
                      </span>
                    </td>
                    <td className="actions-col">
                      <button
                        type="button"
                        className="vd-btn vd-btn-sm"
                        onClick={() => handleReorderWhatsApp(item)}
                        style={{
                          background: '#25D366',
                          color: '#fff',
                          border: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                        }}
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

      {/* Row 4: Dead Stock Capital Recovery */}
      <div id="dead-stock" className="vd-surface-card" style={{ padding: '1.25rem' }}>
        <div className="ai-card-header">
          <div>
            <h2 className="ai-card-title">
              <PackageX size={18} color="#102447" />
              Dead Stock &amp; Slow-Mover Capital Recovery
            </h2>
            <p className="ai-card-subtitle">
              Products with 0 units sold in the last 30 days
            </p>
          </div>
        </div>

        {stock.deadStock.length === 0 ? (
          <div className="vd-empty" style={{ padding: '1.75rem 1rem' }}>
            <div className="vd-empty-icon">
              <CheckCircle2 size={22} />
            </div>
            <h3>No Dead Stock Found!</h3>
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
                  <th>AI Recommendation</th>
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
                      <strong style={{ color: '#ea580c' }}>
                        {formatCurrency(item.lockedCapital)}
                      </strong>
                    </td>
                    <td style={{ fontSize: '0.84rem', color: '#334155' }}>{item.suggestion}</td>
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
