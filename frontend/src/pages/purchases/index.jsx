import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  IndianRupee,
  Plus,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import Modal from '../../components/common/Modal';
import StatCard from '../../components/common/StatCard';
import { useToast } from '../../context/ToastContext';
import {
  getProducts,
  getPurchases,
  getSuppliers,
} from '../../utils/storage';
import { formatCurrency, formatDate } from '../../utils/calculations';
import { extractApiError } from '../../services/api';
import { purchasesApi, syncWorkspaceFromBackend } from '../../services/vyaparApi';

const Purchases = () => {
  const { success, error } = useToast();
  const [purchases, setPurchasesState] = useState([]);
  const [suppliers, setSuppliersState] = useState([]);
  const [products, setProductsState] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  const [newOpen, setNewOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedProdId, setSelectedProdId] = useState('');
  const [itemQty, setItemQty] = useState('10');
  const [itemPrice, setItemPrice] = useState('');
  const [cart, setCart] = useState([]);

  const [payModalBill, setPayModalBill] = useState(null);
  const [payAmount, setPayAmount] = useState('');

  useEffect(() => {
    const load = () => {
      const pList = getPurchases().filter(Boolean);
      const sList = getSuppliers().filter(Boolean);
      const prodList = getProducts().filter(Boolean);
      setPurchasesState(pList);
      setSuppliersState(sList);
      setProductsState(prodList);
      if (sList.length > 0) setSupplierId((prev) => prev || String(sList[0].id));
      if (prodList.length > 0) {
        setSelectedProdId((prev) => prev || String(prodList[0].productId));
        setItemPrice((prev) => prev || String(prodList[0].purchasePrice || 0));
      }
    };
    load();
    window.addEventListener('vyapardesk-data-updated', load);
    return () => window.removeEventListener('vyapardesk-data-updated', load);
  }, []);

  const stats = useMemo(() => {
    const total = purchases.reduce((s, p) => s + (Number(p.total) || 0), 0);
    const pending = purchases.reduce((s, p) => s + (Number(p.remainingAmount) || 0), 0);
    const paidCount = purchases.filter((p) => p.status === 'Paid').length;
    return { count: purchases.length, total, pending, paidCount };
  }, [purchases]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchases.filter(
      (p) =>
        !q ||
        p.purchaseNumber?.toLowerCase().includes(q) ||
        p.supplierName?.toLowerCase().includes(q)
    );
  }, [purchases, searchQuery]);

  const cartTotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.total, 0);
  }, [cart]);

  const handleProductChange = (prodId) => {
    setSelectedProdId(prodId);
    const prod = products.find((p) => String(p.productId) === String(prodId));
    if (prod) setItemPrice(String(prod.purchasePrice || 0));
  };

  const addItemToPurchase = () => {
    const prod = products.find((p) => String(p.productId) === String(selectedProdId));
    const qty = Number(itemQty);
    const price = Number(itemPrice);
    if (!prod || Number.isNaN(qty) || qty <= 0 || Number.isNaN(price) || price < 0) {
      error('Select a product with valid quantity and price');
      return;
    }
    const lineSub = qty * price;
    const total = Math.round(lineSub);

    setCart((prev) => [
      ...prev,
      {
        productId: prod.productId,
        productName: prod.productName,
        quantity: qty,
        purchasePrice: price,
        discount: 0,
        tax: 0,
        total,
      },
    ]);
  };

  const handleCreatePurchase = async (e) => {
    e.preventDefault();
    if (cart.length === 0) {
      error('Add at least one item to the purchase bill');
      return;
    }
    const supplier = suppliers.find((s) => String(s.id) === String(supplierId)) || suppliers[0];
    if (!supplier) {
      error('Please select a supplier');
      return;
    }

    const subtotal = cart.reduce((s, i) => s + i.quantity * i.purchasePrice, 0);
    const total = Math.round(subtotal);

    try {
      const created = await purchasesApi.create({
        supplierId: supplier.id,
        supplierName: supplier.name,
        date: purchaseDate,
        items: cart,
        subtotal,
        discount: 0,
        tax: 0,
        total,
      });
      await syncWorkspaceFromBackend();
      setCart([]);
      setNewOpen(false);
      success(`Purchase #${created.purchaseNumber} created & stock updated`);
    } catch (err) {
      error(extractApiError(err, 'Failed to create purchase bill'));
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!payModalBill) return;
    const amt = Number(payAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      error('Enter a valid payment amount');
      return;
    }
    try {
      await purchasesApi.recordPayment(payModalBill.id, amt);
      await syncWorkspaceFromBackend();
      setPayModalBill(null);
      setPayAmount('');
      success('Supplier payment recorded');
    } catch (err) {
      error(extractApiError(err, 'Failed to record payment'));
    }
  };

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Purchases &amp; Stock Inward</h1>
          <p>Record supplier purchase bills, manage payables, and auto-increment inventory</p>
        </div>
        <div className="vd-page-actions">
          <Link to="/transactions" className="vd-btn vd-btn-outline">
            View All Transactions
          </Link>
          <button
            type="button"
            className="vd-btn vd-btn-primary"
            onClick={() => setNewOpen(true)}
          >
            <Plus size={16} /> New Purchase Bill
          </button>
        </div>
      </div>

      <div className="vd-stats-grid">
        <StatCard icon={Truck} label="Purchase Bills" value={stats.count} tone="navy" />
        <StatCard
          icon={IndianRupee}
          label="Total Spend"
          value={formatCurrency(stats.total)}
          tone="blue"
        />
        <StatCard
          icon={Clock}
          label="Pending Payables"
          value={formatCurrency(stats.pending)}
          tone="orange"
        />
        <StatCard icon={CheckCircle2} label="Paid Bills" value={stats.paidCount} tone="green" />
      </div>

      <div className="vd-surface-card">
        <div className="vd-toolbar">
          <div className="vd-toolbar-left">
            <div className="vd-search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search by bill number or supplier..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
          <span className="vd-badge vd-badge-neutral">{filtered.length} bills</span>
        </div>

        <div className="vd-table-wrap">
          <table className="vd-table">
            <thead>
              <tr>
                <th>Bill No.</th>
                <th>Date</th>
                <th>Supplier</th>
                <th className="num">Items</th>
                <th className="num">Total</th>
                <th className="num">Balance</th>
                <th>Status</th>
                <th className="actions-col">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.purchaseNumber}>
                  <td className="vd-cell-title">#{p.purchaseNumber}</td>
                  <td>{formatDate(p.date)}</td>
                  <td>{p.supplierName}</td>
                  <td className="num">{p.items?.length || 0}</td>
                  <td className="num">
                    <strong>{formatCurrency(p.total)}</strong>
                  </td>
                  <td className="num">{formatCurrency(p.remainingAmount || 0)}</td>
                  <td>
                    <span
                      className={`vd-badge ${
                        p.status === 'Paid'
                          ? 'vd-badge-success'
                          : p.status === 'Partial'
                          ? 'vd-badge-warning'
                          : 'vd-badge-danger'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="actions-col">
                    {(p.remainingAmount || 0) > 0 && (
                      <button
                        type="button"
                        className="vd-btn vd-btn-primary vd-btn-sm"
                        onClick={() => {
                          setPayModalBill(p);
                          setPayAmount(String(p.remainingAmount));
                        }}
                      >
                        Record Payment
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Purchase Modal */}
      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="Create Purchase Bill"
        size="lg"
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setNewOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" form="purchase-form" className="vd-btn vd-btn-primary">
              Save Purchase ({formatCurrency(cartTotal)})
            </button>
          </>
        }
      >
        <form id="purchase-form" onSubmit={handleCreatePurchase} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="vd-form-grid">
            <div className="vd-field">
              <label htmlFor="pur-sup">Supplier</label>
              <select
                id="pur-sup"
                className="vd-select"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="vd-field">
              <label htmlFor="pur-date">Purchase Date</label>
              <input
                id="pur-date"
                type="date"
                className="vd-input"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
              />
            </div>
          </div>

          <div className="vd-form-grid">
            <div className="vd-field">
              <label htmlFor="pur-prod">Product</label>
              <select
                id="pur-prod"
                className="vd-select"
                value={selectedProdId}
                onChange={(e) => handleProductChange(e.target.value)}
              >
                {products.map((p) => (
                  <option key={p.productId} value={p.productId}>
                    {p.productName} ({p.sku})
                  </option>
                ))}
              </select>
            </div>
            <div className="vd-field">
              <label>Qty &amp; Unit Cost (₹)</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="number"
                  min="1"
                  className="vd-input"
                  style={{ width: 88 }}
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                  placeholder="Qty"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="vd-input"
                  style={{ flex: 1 }}
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  placeholder="Cost"
                />
                <button
                  type="button"
                  className="vd-btn vd-btn-navy vd-btn-sm"
                  onClick={addItemToPurchase}
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          {cart.length > 0 && (
            <div className="vd-table-wrap">
              <table className="vd-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Qty</th>
                    <th className="num">Cost</th>
                    <th className="num">Total</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {cart.map((item, idx) => (
                    <tr key={idx}>
                      <td>{item.productName}</td>
                      <td className="num">{item.quantity}</td>
                      <td className="num">{formatCurrency(item.purchasePrice)}</td>
                      <td className="num">{formatCurrency(item.total)}</td>
                      <td className="actions-col">
                        <button
                          type="button"
                          className="vd-icon-btn danger"
                          onClick={() => setCart(cart.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </form>
      </Modal>

      {/* Pay Bill Modal */}
      <Modal
        open={Boolean(payModalBill)}
        onClose={() => setPayModalBill(null)}
        title={`Pay Bill #${payModalBill?.purchaseNumber || ''}`}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setPayModalBill(null)}
            >
              Cancel
            </button>
            <button type="submit" form="pay-bill-form" className="vd-btn vd-btn-primary">
              Confirm Payment
            </button>
          </>
        }
      >
        <form id="pay-bill-form" className="vd-form-grid" onSubmit={handleRecordPayment}>
          <div className="vd-field full">
            <label>Amount to Pay (Remaining: {formatCurrency(payModalBill?.remainingAmount || 0)})</label>
            <input
              type="number"
              min="1"
              max={payModalBill?.remainingAmount || 0}
              required
              className="vd-input"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Purchases;
