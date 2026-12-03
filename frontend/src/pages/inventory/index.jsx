import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  Package,
  Search,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import Modal from '../../components/common/Modal';
import StatCard from '../../components/common/StatCard';
import { useToast } from '../../context/ToastContext';
import { getProducts } from '../../utils/storage';
import { formatDate } from '../../utils/calculations';
import { getStockMovements } from '../../data/demoData';
import { extractApiError } from '../../services/api';
import { inventoryApi, syncWorkspaceFromBackend } from '../../services/vyaparApi';

const Inventory = () => {
  const { success, error } = useToast();
  const [products, setProductsState] = useState([]);
  const [movements, setMovementsState] = useState([]);
  const [activeTab, setActiveTab] = useState('stock');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustMode, setAdjustMode] = useState('add');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustReason, setAdjustReason] = useState('Physical stock count correction');

  useEffect(() => {
    const load = () => {
      const prods = getProducts();
      setProductsState(Array.isArray(prods) ? prods.filter(Boolean) : []);
      setMovementsState(getStockMovements());
    };
    load();
    window.addEventListener('vyapardesk-data-updated', load);
    return () => window.removeEventListener('vyapardesk-data-updated', load);
  }, []);

  const overview = useMemo(() => {
    let totalUnits = 0;
    let healthy = 0;
    let low = 0;
    let out = 0;

    products.forEach((p) => {
      const stock = Number(p.currentStock) || 0;
      const min = Number(p.minimumStock) || 0;
      totalUnits += stock;
      if (stock <= 0) out += 1;
      else if (stock <= min) low += 1;
      else healthy += 1;
    });

    return { totalUnits, healthy, low, out };
  }, [products]);

  const filteredStock = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const stock = Number(p.currentStock) || 0;
      const min = Number(p.minimumStock) || 0;
      const matchesQ =
        !q ||
        p.productName?.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.category?.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Healthy' && stock > min) ||
        (statusFilter === 'Low' && stock > 0 && stock <= min) ||
        (statusFilter === 'Out' && stock <= 0);
      return matchesQ && matchesStatus;
    });
  }, [products, searchQuery, statusFilter]);

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movements.filter(
      (m) =>
        !q ||
        m.productName?.toLowerCase().includes(q) ||
        m.reason?.toLowerCase().includes(q)
    );
  }, [movements, searchQuery]);

  const openAdjustModal = (product) => {
    setAdjustTarget(product);
    setAdjustMode('add');
    setAdjustQty('');
    setAdjustReason('Restock / Manual adjustment');
  };

  const handleApplyAdjustment = async (e) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const qty = Number(adjustQty);
    if (Number.isNaN(qty) || qty < 0 || (adjustMode !== 'set' && qty === 0)) {
      error('Enter a valid adjustment quantity');
      return;
    }

    try {
      const res = await inventoryApi.adjust({
        productId: adjustTarget.productId,
        mode: adjustMode,
        quantity: qty,
        reason: adjustReason.trim() || 'Manual adjustment',
      });
      await syncWorkspaceFromBackend();
      success(
        `Stock updated for ${adjustTarget.productName} (${res.product.currentStock} ${
          adjustTarget.unit || 'pcs'
        })`
      );
      setAdjustTarget(null);
    } catch (err) {
      error(extractApiError(err, 'Failed to adjust stock'));
    }
  };

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Inventory Management</h1>
          <p>Monitor live stock health, low-stock alerts, movements, and manual adjustments</p>
        </div>
        <div className="vd-page-actions">
          <div className="vd-tabs">
            <button
              type="button"
              className={`vd-tab ${activeTab === 'stock' ? 'active' : ''}`}
              onClick={() => setActiveTab('stock')}
            >
              <Package size={15} /> Stock Overview
            </button>
            <button
              type="button"
              className={`vd-tab ${activeTab === 'movements' ? 'active' : ''}`}
              onClick={() => setActiveTab('movements')}
            >
              <ArrowDownUp size={15} /> Stock Movements ({movements.length})
            </button>
          </div>
        </div>
      </div>

      <div className="vd-stats-grid">
        <StatCard icon={Package} label="Total Stock Units" value={overview.totalUnits} tone="navy" />
        <StatCard icon={CheckCircle2} label="Healthy Stock SKUs" value={overview.healthy} tone="green" />
        <StatCard icon={AlertTriangle} label="Low Stock Items" value={overview.low} tone="orange" />
        <StatCard icon={XCircle} label="Out of Stock" value={overview.out} tone="red" />
      </div>

      <div className="vd-surface-card">
        <div className="vd-toolbar">
          <div className="vd-toolbar-left">
            <div className="vd-search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder={
                  activeTab === 'stock'
                    ? 'Search stock by product, SKU, category...'
                    : 'Search movements by product or reason...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {activeTab === 'stock' && (
              <select
                className="vd-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Statuses</option>
                <option value="Healthy">Healthy</option>
                <option value="Low">Low Stock</option>
                <option value="Out">Out of Stock</option>
              </select>
            )}
          </div>
        </div>

        {activeTab === 'stock' ? (
          <div className="vd-table-wrap">
            <table className="vd-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th>Category</th>
                  <th className="num">Available</th>
                  <th className="num">Min Threshold</th>
                  <th>Stock Health</th>
                  <th className="actions-col">Adjust</th>
                </tr>
              </thead>
              <tbody>
                {filteredStock.map((p) => {
                  const stock = Number(p.currentStock) || 0;
                  const min = Number(p.minimumStock) || 0;
                  const badge =
                    stock <= 0
                      ? { text: 'Out of Stock', cls: 'vd-badge-danger' }
                      : stock <= min
                      ? { text: 'Low Stock', cls: 'vd-badge-warning' }
                      : { text: 'Healthy', cls: 'vd-badge-success' };

                  return (
                    <tr key={p.productId}>
                      <td>
                        <span className="vd-cell-title">{p.productName}</span>
                        <span className="vd-cell-sub">{p.brand || 'Standard'}</span>
                      </td>
                      <td>{p.sku}</td>
                      <td>{p.category}</td>
                      <td className="num">
                        <strong>
                          {stock} {p.unit || 'pcs'}
                        </strong>
                      </td>
                      <td className="num">
                        {min} {p.unit || 'pcs'}
                      </td>
                      <td>
                        <span className={`vd-badge ${badge.cls}`}>{badge.text}</span>
                      </td>
                      <td className="actions-col">
                        <button
                          type="button"
                          className="vd-btn vd-btn-outline vd-btn-sm"
                          onClick={() => openAdjustModal(p)}
                        >
                          <SlidersHorizontal size={13} /> Adjust Stock
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : filteredMovements.length === 0 ? (
          <div className="vd-empty">
            <div className="vd-empty-icon">
              <ArrowDownUp size={22} />
            </div>
            <h3>No stock movements recorded</h3>
            <p>Sales, purchases, and manual adjustments will be logged here automatically.</p>
          </div>
        ) : (
          <div className="vd-table-wrap">
            <table className="vd-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Type</th>
                  <th className="num">Qty Change</th>
                  <th className="num">Previous → New</th>
                  <th>Reason / Reference</th>
                </tr>
              </thead>
              <tbody>
                {filteredMovements.map((m) => (
                  <tr key={m.id}>
                    <td>{formatDate(m.date)}</td>
                    <td className="vd-cell-title">{m.productName}</td>
                    <td>
                      <span
                        className={`vd-badge ${
                          m.type === 'IN'
                            ? 'vd-badge-success'
                            : m.type === 'OUT'
                            ? 'vd-badge-orange'
                            : 'vd-badge-info'
                        }`}
                      >
                        {m.type}
                      </span>
                    </td>
                    <td className="num">
                      <strong>{m.quantity > 0 && m.type === 'IN' ? `+${m.quantity}` : m.quantity}</strong>
                    </td>
                    <td className="num">
                      {m.previousStock} → <strong>{m.newStock}</strong>
                    </td>
                    <td>{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Stock Adjustment Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock — ${adjustTarget?.productName || ''}`}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setAdjustTarget(null)}
            >
              Cancel
            </button>
            <button type="submit" form="stock-adjust-form" className="vd-btn vd-btn-primary">
              Update Stock
            </button>
          </>
        }
      >
        {adjustTarget && (
          <form id="stock-adjust-form" className="vd-form-grid" onSubmit={handleApplyAdjustment}>
            <div className="vd-field full">
              <label>Current Available Stock</label>
              <div className="vd-switch-row" style={{ padding: '10px 12px' }}>
                <strong>{adjustTarget.productName}</strong>
                <span className="vd-badge vd-badge-info">
                  {adjustTarget.currentStock} {adjustTarget.unit || 'pcs'}
                </span>
              </div>
            </div>

            <div className="vd-field">
              <label htmlFor="adj-mode">Adjustment Type</label>
              <select
                id="adj-mode"
                className="vd-select"
                value={adjustMode}
                onChange={(e) => setAdjustMode(e.target.value)}
              >
                <option value="add">Add Stock (+)</option>
                <option value="reduce">Reduce Stock (-)</option>
                <option value="set">Set Exact Stock (=)</option>
              </select>
            </div>

            <div className="vd-field">
              <label htmlFor="adj-qty">Quantity *</label>
              <input
                id="adj-qty"
                type="number"
                min="0"
                required
                className="vd-input"
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                placeholder="Enter quantity"
              />
            </div>

            <div className="vd-field full">
              <label htmlFor="adj-reason">Reason / Note</label>
              <input
                id="adj-reason"
                className="vd-input"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="e.g., Damaged stock, Audit correction"
              />
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default Inventory;
