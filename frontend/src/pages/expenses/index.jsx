import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Edit3,
  IndianRupee,
  Layers,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import Modal from '../../components/common/Modal';
import StatCard from '../../components/common/StatCard';
import { useToast } from '../../context/ToastContext';
import { getExpenses } from '../../utils/storage';
import { formatCurrency, formatDate } from '../../utils/calculations';
import { extractApiError } from '../../services/api';
import { expensesApi, syncWorkspaceFromBackend } from '../../services/vyaparApi';

const EXPENSE_CATEGORIES = [
  'Utilities',
  'Rent',
  'Office Supplies',
  'Travel',
  'Employee Salaries',
  'Maintenance',
  'Marketing',
  'Other',
];

const EMPTY_EXPENSE = {
  date: new Date().toISOString().split('T')[0],
  description: '',
  category: 'Utilities',
  paymentMethod: 'UPI',
  referenceNumber: '',
  amount: '',
  notes: '',
};

const Expenses = () => {
  const { success, error } = useToast();
  const [expenses, setExpensesState] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_EXPENSE);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    const load = () => {
      setExpensesState(getExpenses().filter(Boolean));
    };
    load();
    window.addEventListener('vyapardesk-data-updated', load);
    return () => window.removeEventListener('vyapardesk-data-updated', load);
  }, []);

  const stats = useMemo(() => {
    const total = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const now = new Date();
    const thisMonth = expenses
      .filter((e) => {
        const d = new Date(e.date);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      })
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const uniqueCats = new Set(expenses.map((e) => e.category).filter(Boolean)).size;
    return { count: expenses.length, total, thisMonth, uniqueCats };
  }, [expenses]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((e) => {
      const matchesCat = categoryFilter === 'All' || e.category === categoryFilter;
      const matchesQ =
        !q ||
        e.description?.toLowerCase().includes(q) ||
        e.referenceNumber?.toLowerCase().includes(q) ||
        e.category?.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [expenses, searchQuery, categoryFilter]);

  const openAdd = () => {
    setEditingId(null);
    setFormData(EMPTY_EXPENSE);
    setFormOpen(true);
  };

  const openEdit = (exp) => {
    setEditingId(exp.id);
    setFormData({
      date: exp.date ? String(exp.date).split('T')[0] : EMPTY_EXPENSE.date,
      description: exp.description || '',
      category: exp.category || 'Utilities',
      paymentMethod: exp.paymentMethod || 'UPI',
      referenceNumber: exp.referenceNumber || '',
      amount: String(exp.amount || ''),
      notes: exp.notes || '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const amount = Number(formData.amount);
    if (!formData.description.trim() || Number.isNaN(amount) || amount <= 0) {
      error('Description and valid amount are required');
      return;
    }

    try {
      if (editingId !== null) {
        await expensesApi.update(editingId, { ...formData, amount });
        success('Expense updated');
      } else {
        await expensesApi.create({ ...formData, amount });
        success('Expense recorded');
      }
      await syncWorkspaceFromBackend();
      setFormOpen(false);
    } catch (err) {
      error(extractApiError(err, 'Failed to save expense'));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await expensesApi.remove(deleteTarget.id);
      await syncWorkspaceFromBackend();
      success('Expense removed');
      setDeleteTarget(null);
    } catch (err) {
      error(extractApiError(err, 'Failed to delete expense'));
    }
  };

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Expenses Tracker</h1>
          <p>Log daily shop overheads, rent, utilities, and miscellaneous operating costs</p>
        </div>
        <div className="vd-page-actions">
          <button type="button" className="vd-btn vd-btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Expense
          </button>
        </div>
      </div>

      <div className="vd-stats-grid">
        <StatCard icon={Receipt} label="Total Entries" value={stats.count} tone="navy" />
        <StatCard
          icon={IndianRupee}
          label="Total Expenses"
          value={formatCurrency(stats.total)}
          tone="orange"
        />
        <StatCard
          icon={Calendar}
          label="This Month"
          value={formatCurrency(stats.thisMonth)}
          tone="blue"
        />
        <StatCard icon={Layers} label="Categories Used" value={stats.uniqueCats} tone="green" />
      </div>

      <div className="vd-surface-card">
        <div className="vd-toolbar">
          <div className="vd-toolbar-left">
            <div className="vd-search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search expenses..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="vd-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="All">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <span className="vd-badge vd-badge-neutral">{filtered.length} entries</span>
        </div>

        <div className="vd-table-wrap">
          <table className="vd-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Payment</th>
                <th>Reference</th>
                <th className="num">Amount</th>
                <th className="actions-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((exp) => (
                <tr key={exp.id}>
                  <td>{formatDate(exp.date)}</td>
                  <td>
                    <span className="vd-cell-title">{exp.description}</span>
                    {exp.notes && <span className="vd-cell-sub">{exp.notes}</span>}
                  </td>
                  <td>
                    <span className="vd-badge vd-badge-info">{exp.category}</span>
                  </td>
                  <td>{exp.paymentMethod}</td>
                  <td>{exp.referenceNumber || '—'}</td>
                  <td className="num">
                    <strong>{formatCurrency(exp.amount)}</strong>
                  </td>
                  <td className="actions-col">
                    <div className="vd-row-actions">
                      <button
                        type="button"
                        className="vd-icon-btn"
                        onClick={() => openEdit(exp)}
                        aria-label="Edit expense"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        className="vd-icon-btn danger"
                        onClick={() => setDeleteTarget(exp)}
                        aria-label="Delete expense"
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

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId !== null ? 'Edit Expense' : 'Record New Expense'}
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" form="expense-form" className="vd-btn vd-btn-primary">
              {editingId !== null ? 'Save Changes' : 'Add Expense'}
            </button>
          </>
        }
      >
        <form id="expense-form" className="vd-form-grid" onSubmit={handleSave}>
          <div className="vd-field">
            <label htmlFor="e-desc">Description *</label>
            <input
              id="e-desc"
              className="vd-input"
              required
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="e-amt">Amount (₹) *</label>
            <input
              id="e-amt"
              type="number"
              min="1"
              step="0.01"
              required
              className="vd-input"
              value={formData.amount}
              onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="e-cat">Category</label>
            <select
              id="e-cat"
              className="vd-select"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="vd-field">
            <label htmlFor="e-date">Date</label>
            <input
              id="e-date"
              type="date"
              className="vd-input"
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="e-pay">Payment Method</label>
            <select
              id="e-pay"
              className="vd-select"
              value={formData.paymentMethod}
              onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
            >
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Card">Card</option>
            </select>
          </div>
          <div className="vd-field">
            <label htmlFor="e-ref">Reference No.</label>
            <input
              id="e-ref"
              className="vd-input"
              value={formData.referenceNumber}
              onChange={(e) => setFormData({ ...formData, referenceNumber: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Expense"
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
          Delete expense <strong style={{ color: '#102447' }}>{deleteTarget?.description}</strong>?
        </p>
      </Modal>
    </div>
  );
};

export default Expenses;
