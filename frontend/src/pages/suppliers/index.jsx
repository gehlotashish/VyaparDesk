import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  IndianRupee,
  Plus,
  Search,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-react';
import Modal from '../../components/common/Modal';
import StatCard from '../../components/common/StatCard';
import { useToast } from '../../context/ToastContext';
import { getPurchases, getSuppliers } from '../../utils/storage';
import { formatCurrency, formatDate } from '../../utils/calculations';
import { extractApiError } from '../../services/api';
import { purchasesApi, suppliersApi, syncWorkspaceFromBackend } from '../../services/vyaparApi';

const EMPTY_SUPPLIER = {
  name: '',
  contact: '',
  email: '',
  gstin: '',
  address: '',
  paymentTerms: 'Net 15 Days',
};

const Suppliers = () => {
  const { success, error } = useToast();
  const [suppliers, setSuppliersState] = useState([]);
  const [purchases, setPurchasesState] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_SUPPLIER);
  const [viewSupplier, setViewSupplier] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    const load = () => {
      setSuppliersState(getSuppliers().filter(Boolean));
      setPurchasesState(getPurchases().filter(Boolean));
    };
    load();
    window.addEventListener('vyapardesk-data-updated', load);
    return () => window.removeEventListener('vyapardesk-data-updated', load);
  }, []);

  const enrichedSuppliers = useMemo(() => {
    return suppliers.map((s) => {
      const bills = purchases.filter(
        (p) => String(p.supplierId) === String(s.id) || p.supplierName === s.name
      );
      const totalPurchased = bills.reduce((sum, p) => sum + (Number(p.total) || 0), 0);
      const payable = bills.reduce((sum, p) => sum + (Number(p.remainingAmount) || 0), 0);
      return {
        ...s,
        billCount: bills.length,
        totalPurchased,
        payable,
        bills,
      };
    });
  }, [suppliers, purchases]);

  const stats = useMemo(() => {
    const totalPurchased = enrichedSuppliers.reduce((s, x) => s + x.totalPurchased, 0);
    const totalPayable = enrichedSuppliers.reduce((s, x) => s + x.payable, 0);
    const cleared = enrichedSuppliers.filter((x) => x.payable === 0).length;
    return {
      total: enrichedSuppliers.length,
      totalPurchased,
      totalPayable,
      cleared,
    };
  }, [enrichedSuppliers]);

  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedSuppliers.filter(
      (s) =>
        !q ||
        s.name?.toLowerCase().includes(q) ||
        s.contact?.toLowerCase().includes(q) ||
        s.gstin?.toLowerCase().includes(q)
    );
  }, [enrichedSuppliers, searchQuery]);

  const openAdd = () => {
    setEditingId(null);
    setFormData(EMPTY_SUPPLIER);
    setFormOpen(true);
  };

  const openEdit = (supplier) => {
    setEditingId(supplier.id);
    setFormData({
      name: supplier.name || '',
      contact: supplier.contact || '',
      email: supplier.email || '',
      gstin: supplier.gstin || '',
      address: supplier.address || '',
      paymentTerms: supplier.paymentTerms || 'Net 15 Days',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      error('Supplier name is required');
      return;
    }

    try {
      if (editingId !== null) {
        await suppliersApi.update(editingId, formData);
        success(`${formData.name} updated`);
      } else {
        await suppliersApi.create(formData);
        success(`${formData.name} added`);
      }
      await syncWorkspaceFromBackend();
      setFormOpen(false);
    } catch (err) {
      error(extractApiError(err, 'Failed to save supplier'));
    }
  };

  const handlePayBill = async (bill) => {
    try {
      await purchasesApi.recordPayment(bill.id);
      const snap = await syncWorkspaceFromBackend();
      success(`Payment cleared for #${bill.purchaseNumber}`);
      if (viewSupplier) {
        const refreshed = (snap.purchases || []).filter(
          (p) =>
            String(p.supplierId) === String(viewSupplier.id) ||
            p.supplierName === viewSupplier.name
        );
        setViewSupplier({
          ...viewSupplier,
          bills: refreshed,
          payable: refreshed.reduce((sum, p) => sum + (Number(p.remainingAmount) || 0), 0),
        });
      }
    } catch (err) {
      error(extractApiError(err, 'Failed to record supplier payment'));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await suppliersApi.remove(deleteTarget.id);
      await syncWorkspaceFromBackend();
      success(`${deleteTarget.name} deleted`);
      setDeleteTarget(null);
    } catch (err) {
      error(extractApiError(err, 'Failed to delete supplier'));
    }
  };

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Suppliers &amp; Vendors</h1>
          <p>Manage vendor profiles, payment terms, and payable balances</p>
        </div>
        <div className="vd-page-actions">
          <button type="button" className="vd-btn vd-btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Supplier
          </button>
        </div>
      </div>

      <div className="vd-stats-grid">
        <StatCard icon={Truck} label="Total Suppliers" value={stats.total} tone="navy" />
        <StatCard
          icon={IndianRupee}
          label="Total Purchased"
          value={formatCurrency(stats.totalPurchased)}
          tone="blue"
        />
        <StatCard
          icon={Wallet}
          label="Payable Balance"
          value={formatCurrency(stats.totalPayable)}
          tone="orange"
        />
        <StatCard icon={CheckCircle2} label="Cleared Accounts" value={stats.cleared} tone="green" />
      </div>

      <div className="vd-surface-card">
        <div className="vd-toolbar">
          <div className="vd-toolbar-left">
            <div className="vd-search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search suppliers by name, phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
          <span className="vd-badge vd-badge-neutral">{filteredSuppliers.length} suppliers</span>
        </div>

        <div className="vd-table-wrap">
          <table className="vd-table">
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Contact</th>
                <th>Payment Terms</th>
                <th className="num">Total Purchased</th>
                <th className="num">Payable</th>
                <th className="actions-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredSuppliers.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className="vd-cell-title">{s.name}</span>
                    <span className="vd-cell-sub">{s.address || '—'}</span>
                  </td>
                  <td>
                    <span>{s.contact || '—'}</span>
                    {s.email && <span className="vd-cell-sub">{s.email}</span>}
                  </td>
                  <td>
                    <span className="vd-badge vd-badge-info">{s.paymentTerms || 'Net 15 Days'}</span>
                  </td>
                  <td className="num">{formatCurrency(s.totalPurchased)}</td>
                  <td className="num">
                    <span
                      className={`vd-badge ${
                        s.payable > 0 ? 'vd-badge-warning' : 'vd-badge-success'
                      }`}
                    >
                      {formatCurrency(s.payable)}
                    </span>
                  </td>
                  <td className="actions-col">
                    <div className="vd-row-actions">
                      <button
                        type="button"
                        className="vd-icon-btn"
                        onClick={() => setViewSupplier(s)}
                        aria-label={`View ${s.name} payments`}
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        type="button"
                        className="vd-icon-btn"
                        onClick={() => openEdit(s)}
                        aria-label={`Edit ${s.name}`}
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        className="vd-icon-btn danger"
                        onClick={() => setDeleteTarget(s)}
                        aria-label={`Delete ${s.name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Supplier Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId !== null ? 'Edit Supplier' : 'Add New Supplier'}
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" form="supplier-form" className="vd-btn vd-btn-primary">
              {editingId !== null ? 'Save Supplier' : 'Add Supplier'}
            </button>
          </>
        }
      >
        <form id="supplier-form" className="vd-form-grid" onSubmit={handleSave}>
          <div className="vd-field">
            <label htmlFor="s-name">Supplier Name *</label>
            <input
              id="s-name"
              className="vd-input"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="s-contact">Phone / Contact</label>
            <input
              id="s-contact"
              className="vd-input"
              value={formData.contact}
              onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="s-email">Email</label>
            <input
              id="s-email"
              type="email"
              className="vd-input"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="s-terms">Payment Terms</label>
            <select
              id="s-terms"
              className="vd-select"
              value={formData.paymentTerms}
              onChange={(e) => setFormData({ ...formData, paymentTerms: e.target.value })}
            >
              <option value="Immediate / UPI">Immediate / UPI</option>
              <option value="Net 7 Days">Net 7 Days</option>
              <option value="Net 15 Days">Net 15 Days</option>
              <option value="Net 30 Days">Net 30 Days</option>
            </select>
          </div>
          <div className="vd-field">
            <label htmlFor="s-addr">Address</label>
            <input
              id="s-addr"
              className="vd-input"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Supplier Details & Payment Modal */}
      <Modal
        open={Boolean(viewSupplier)}
        onClose={() => setViewSupplier(null)}
        title={`${viewSupplier?.name || ''} — Payment Ledger`}
        size="lg"
        footer={
          <button
            type="button"
            className="vd-btn vd-btn-primary"
            onClick={() => setViewSupplier(null)}
          >
            Close
          </button>
        }
      >
        {viewSupplier && (
          <>
            <div className="vd-grid-2">
              <div className="vd-switch-row">
                <div className="vd-switch-copy">
                  <strong>Payment Terms</strong>
                  <span>{viewSupplier.paymentTerms || 'Net 15 Days'}</span>
                </div>
              </div>
              <div className="vd-switch-row">
                <div className="vd-switch-copy">
                  <strong>Pending Payable</strong>
                  <span>{viewSupplier.bills.length} purchase order(s)</span>
                </div>
                <strong style={{ color: viewSupplier.payable > 0 ? '#ea580c' : '#16a34a' }}>
                  {formatCurrency(viewSupplier.payable)}
                </strong>
              </div>
            </div>

            {viewSupplier.bills.length === 0 ? (
              <div className="vd-empty">
                <p>No purchase bills recorded for this supplier yet.</p>
              </div>
            ) : (
              <div className="vd-table-wrap">
                <table className="vd-table">
                  <thead>
                    <tr>
                      <th>Bill No.</th>
                      <th>Date</th>
                      <th className="num">Total</th>
                      <th className="num">Payable</th>
                      <th>Status</th>
                      <th className="actions-col">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewSupplier.bills.map((bill) => (
                      <tr key={bill.purchaseNumber}>
                        <td className="vd-cell-title">#{bill.purchaseNumber}</td>
                        <td>{formatDate(bill.date)}</td>
                        <td className="num">{formatCurrency(bill.total)}</td>
                        <td className="num">{formatCurrency(bill.remainingAmount || 0)}</td>
                        <td>
                          <span
                            className={`vd-badge ${
                              bill.status === 'Paid'
                                ? 'vd-badge-success'
                                : bill.status === 'Partial'
                                ? 'vd-badge-warning'
                                : 'vd-badge-danger'
                            }`}
                          >
                            {bill.status}
                          </span>
                        </td>
                        <td className="actions-col">
                          {(bill.remainingAmount || 0) > 0 && (
                            <button
                              type="button"
                              className="vd-btn vd-btn-primary vd-btn-sm"
                              onClick={() => handlePayBill(bill)}
                            >
                              Pay Bill
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Supplier"
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </button>
            <button type="button" className="vd-btn vd-btn-danger" onClick={confirmDelete}>
              Delete
            </button>
          </>
        }
      >
        <p style={{ color: '#475569' }}>
          Delete supplier <strong style={{ color: '#102447' }}>{deleteTarget?.name}</strong>?
        </p>
      </Modal>
    </div>
  );
};

export default Suppliers;
